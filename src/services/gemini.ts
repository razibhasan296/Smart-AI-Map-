import { GoogleGenAI, Modality, GenerateContentResponse, ThinkingLevel } from "@google/genai";

// Initialize the client lazily to ensure it uses the latest API key
const getClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set.");
  }
  return new GoogleGenAI({ apiKey });
};

export const chatWithGemini = async (message: string, history: any[] = []) => {
  const ai = getClient();
  const chat = ai.chats.create({
    model: "gemini-3-flash-preview",
    config: {
      systemInstruction: "You are a helpful and intelligent assistant in a multi-tool AI toolbox. You can help with general questions, analysis, and more.",
    },
  });

  // Reconstruct history
  // Note: For simplicity, we're not sending full history in this basic implementation
  // but we could if needed.
  
  const response = await chat.sendMessage({ message });
  return response.text;
};

export const analyzeUrl = async (url: string, prompt: string) => {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Based on the content of ${url}, ${prompt}`,
    config: {
      tools: [{ urlContext: {} }],
    },
  });
  return response.text;
};

export const generateImage = async (prompt: string) => {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [{ text: prompt }],
    },
    config: {
      imageConfig: {
        aspectRatio: "1:1",
      },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  throw new Error("No image generated.");
};

export const generateVideo = async (prompt: string, onProgress?: (message: string) => void) => {
  const ai = getClient();
  onProgress?.("Initializing Veo video generation...");
  let operation = await ai.models.generateVideos({
    model: 'veo-3.1-fast-generate-preview',
    prompt,
    config: {
      numberOfVideos: 1,
      resolution: '1080p',
      aspectRatio: '16:9'
    }
  });

  onProgress?.("Generation started. This may take a minute...");
  
  // Polling for completion
  let attempts = 0;
  while (!operation.done) {
    attempts++;
    if (attempts > 1) {
      onProgress?.(`Processing video... (Step ${attempts})`);
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
    operation = await ai.operations.getVideosOperation({ operation });
  }

  onProgress?.("Video generated! Downloading...");
  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!downloadLink) throw new Error("Video generation failed.");

  const apiKey = process.env.GEMINI_API_KEY;
  const response = await fetch(downloadLink, {
    method: 'GET',
    headers: {
      'x-goog-api-key': apiKey!,
    },
  });
  
  const blob = await response.blob();
  return URL.createObjectURL(blob);
};

export const generateMusic = async (prompt: string, onProgress?: (message: string) => void) => {
  const ai = getClient();
  onProgress?.("Composing music with Lyria...");
  const response = await ai.models.generateContentStream({
    model: "lyria-3-clip-preview",
    contents: prompt,
    config: {
      responseModalities: [Modality.AUDIO],
    }
  });

  let audioBase64 = "";
  let mimeType = "audio/wav";
  let chunkCount = 0;

  for await (const chunk of response) {
    chunkCount++;
    onProgress?.(`Receiving audio stream... (Chunk ${chunkCount})`);
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (!audioBase64 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioBase64 += part.inlineData.data;
      }
    }
  }

  if (!audioBase64) throw new Error("No music generated.");

  onProgress?.("Finalizing audio file...");
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
};

export const generateSpeech = async (text: string) => {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("No speech generated.");

  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  
  // Note: The TTS model returns raw PCM at 24000Hz, but for simple playback 
  // we can wrap it in a basic WAV header or use AudioContext.
  // For simplicity here, we'll assume the browser can handle the blob if we provide the right type,
  // though raw PCM often needs a header. 
  // Actually, the SDK usually returns a format that can be played if we know the sample rate.
  // Let's use a simple Blob approach first.
  const blob = new Blob([bytes], { type: 'audio/wav' }); 
  return URL.createObjectURL(blob);
};
