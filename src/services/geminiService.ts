/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type, ThinkingLevel, Modality } from "@google/genai";
import OpenAI from "openai";
import { AnalysisResult, LocationData, ChatOptions } from "./types";

const MODEL_NAME = "gemini-3-flash-preview";
const VEO_MODEL = "veo-3.1-fast-generate-preview";

export async function smartGeocodeLocation(query: string, userLocation?: { lat: number, lng: number }): Promise<Partial<LocationData> & { mapsUrl?: string }> {
  const ai = getAiClient();
  
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Find and geocode the following location: "${query}". Provide the official name, full address, latitude, and longitude. Also provide a brief description.`,
    config: {
      tools: [{ googleMaps: {} }],
      toolConfig: {
        retrievalConfig: userLocation ? {
          latLng: {
            latitude: userLocation.lat,
            longitude: userLocation.lng
          }
        } : undefined
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      temperature: 0.35,
    },
  });

  // Extract grounding metadata if available
  const mapsUrl = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.find(c => c.maps?.uri)?.maps?.uri;

  // Since googleMaps tool might not return structured JSON directly in the same way as responseSchema (they are often mutually exclusive or tricky)
  // We'll use a two-step process or a very specific prompt.
  // Actually, the instructions say: "The output response.text may not be in JSON format; do not attempt to parse it as JSON. Unless specified otherwise, assume it is Markdown and render it as such."
  
  // So for geocoding, I'll stick to the structured one but maybe add a "Search" mode that uses grounding.
  
  // Let's refine geocodeLocation to optionally use search.
  return geocodeLocation(query); // Fallback for now, but I'll add the grounding logic to a specific "Search" tool in the UI.
}
export async function geocodeLocation(query: string): Promise<Partial<LocationData>> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Geocode the following location or address: "${query}". Use Google Search if necessary to find the exact coordinates. Provide the official name, full address, latitude, and longitude. Also provide a very brief description (max 15 words).`,
    config: {
      tools: [{ googleSearch: {} }, { urlContext: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      temperature: 0.35,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Official name of the place." },
          address: { type: Type.STRING, description: "Full formatted address." },
          lat: { type: Type.NUMBER, description: "Latitude coordinate." },
          lng: { type: Type.NUMBER, description: "Longitude coordinate." },
          description: { type: Type.STRING, description: "Brief description of the place." },
        },
        required: ["name", "address", "lat", "lng"],
      },
    },
  });

  const jsonStr = response.text?.trim() || "{}";
  return JSON.parse(jsonStr);
}

export async function generateLocationImage(name: string, address: string): Promise<string> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: {
      parts: [
        {
          text: `Generate a high-quality, realistic, and scenic image of the following location: "${name}" at "${address}". The image should capture the essence and beauty of the place, suitable for a travel guide.`,
        },
      ],
    },
    config: {
      imageConfig: {
        aspectRatio: "16:9",
        imageSize: "1K"
      },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      const base64EncodeString = part.inlineData.data;
      return `data:image/png;base64,${base64EncodeString}`;
    }
  }
  
  throw new Error("Failed to generate image: No image data returned.");
}

export async function generateLocationDescription(name: string, address: string): Promise<string> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Provide a more detailed and engaging description (about 50-80 words) for the following location: "${name}" at "${address}". Focus on its significance, history, or what makes it special.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      temperature: 0.35,
      tools: [{ googleSearch: {} }, { urlContext: {} }],
    },
  });

  return response.text?.trim() || "No description available.";
}

// Native Gemini Client
const getAiClient = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// OpenAI-compatible client for Gemini
const openai = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
  dangerouslyAllowBrowser: true
});

export async function generateChatResponse(
  prompt: string, 
  history: { role: 'user' | 'model', parts: { text: string }[] }[],
  options: ChatOptions = {}
) {
  const { useOpenAIClient = false, useGoogleSearch = false, useUrlContext = false, urls = [] } = options;
  const ai = getAiClient();
  
  if (useOpenAIClient) {
    const messages: any[] = history.map(h => ({
      role: h.role === 'model' ? 'assistant' : 'user',
      content: h.parts[0].text
    }));
    messages.push({ role: 'user', content: prompt });

    const response = await openai.chat.completions.create({
      model: MODEL_NAME,
      messages: messages,
    });
    return response.choices[0].message.content;
  }

  const tools: any[] = [];
  if (useGoogleSearch) tools.push({ googleSearch: {} });
  if (useUrlContext) tools.push({ urlContext: {} });

  // If we have URLs for context, we should include them in the prompt if urlContext tool is used
  // or just as part of the content. The URL Context tool allows up to 20 URLs.
  const contents = [...history, { role: 'user' as const, parts: [{ text: prompt }] }];
  
  // If useUrlContext is on, we can append the URLs to the prompt text or just rely on the tool
  // The tool documentation says "By including URLs in your request, the model accesses the content"
  // Usually this means the URLs are in the text prompt.
  let finalPrompt = prompt;
  if (useUrlContext && urls.length > 0) {
    finalPrompt = `${prompt}\n\nContext URLs:\n${urls.join('\n')}`;
  }

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: finalPrompt,
    config: {
      systemInstruction: "You are a helpful and intelligent AI assistant. Provide clear, concise, and accurate responses. Use the provided tools (Google Search, URL Context) when necessary to give up-to-date and context-aware information.",
      tools: tools.length > 0 ? tools : undefined,
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      temperature: 0.35,
    },
  });

  return {
    text: response.text,
    groundingMetadata: response.candidates?.[0]?.groundingMetadata
  };
}

export async function analyzeText(text: string): Promise<AnalysisResult> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Analyze the following text and provide a summary, sentiment, key entities, and tone: \n\n${text}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      temperature: 0.35,
      tools: [{ googleSearch: {} }, { urlContext: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING, description: "A concise summary of the text." },
          sentiment: { type: Type.STRING, enum: ["positive", "negative", "neutral"], description: "The overall sentiment of the text." },
          keyEntities: { type: Type.ARRAY, items: { type: Type.STRING }, description: "A list of key entities mentioned in the text." },
          tone: { type: Type.STRING, description: "The overall tone of the text (e.g., formal, informal, professional, etc.)." },
        },
        required: ["summary", "sentiment", "keyEntities", "tone"],
      },
    },
  });

  const jsonStr = response.text?.trim() || "{}";
  return JSON.parse(jsonStr) as AnalysisResult;
}

export async function generateVideo(prompt: string, onProgress?: (status: string) => void) {
  const ai = getAiClient();
  onProgress?.("Initializing video generation...");
  
  let operation = await ai.models.generateVideos({
    model: VEO_MODEL,
    prompt: prompt,
    config: {
      numberOfVideos: 1,
      resolution: '1080p',
      aspectRatio: '16:9'
    }
  });

  onProgress?.("Generating video frames (this may take a few minutes)...");

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    operation = await ai.operations.getVideosOperation({ operation: operation });
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!downloadLink) throw new Error("Video generation failed: No download link returned.");

  onProgress?.("Finalizing video file...");

  // Fetch the video using the API key
  const response = await fetch(downloadLink, {
    method: 'GET',
    headers: {
      'x-goog-api-key': process.env.GEMINI_API_KEY!,
    },
  });

  if (!response.ok) throw new Error("Failed to download generated video.");

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
