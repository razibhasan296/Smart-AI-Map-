/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  Sparkles, 
  MessageSquare, 
  Search, 
  History, 
  Heart,
  Settings, 
  ChevronRight, 
  Loader2, 
  Trash2,
  BarChart3,
  FileText,
  CheckCircle2,
  AlertCircle,
  Info,
  Code2,
  Zap,
  Video,
  MapPin,
  Download,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Key,
  Ruler
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { cn } from './lib/utils';
import { Message, AnalysisResult, ToolType, StoredAnalysis, VideoResult, LocationData } from './services/types';
import { generateChatResponse, analyzeText, generateVideo, geocodeLocation, generateLocationImage, generateLocationDescription } from './services/geminiService';
import { VideoPlayer } from './components/VideoPlayer';
import { Map } from './components/Map';
import { X } from 'lucide-react';

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolType>('chat');
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [pastAnalyses, setPastAnalyses] = useState<StoredAnalysis[]>([]);
  const [analysisInput, setAnalysisInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [useOpenAIClient, setUseOpenAIClient] = useState(false);
  const [useGoogleSearch, setUseGoogleSearch] = useState(false);
  const [useUrlContext, setUseUrlContext] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [showDevInfo, setShowDevInfo] = useState(false);
  
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [analysisSearchQuery, setAnalysisSearchQuery] = useState('');
  
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoResult, setVideoResult] = useState<string | null>(null);
  const [videoHistory, setVideoHistory] = useState<VideoResult[]>([]);
  const [videoProgress, setVideoProgress] = useState<string>('');
  const [hasApiKey, setHasApiKey] = useState<boolean>(false);
  
  const [mapLocations, setMapLocations] = useState<LocationData[]>([]);
  const [mapInput, setMapInput] = useState('');
  const [mapCenter, setMapCenter] = useState<[number, number]>([20, 0]);
  const [mapZoom, setMapZoom] = useState(2);
  const [selectedLocation, setSelectedLocation] = useState<LocationData | null>(null);
  const [isGeneratingDetails, setIsGeneratingDetails] = useState(false);
  const [favorites, setFavorites] = useState<LocationData[]>([]);
  const [isMeasuring, setIsMeasuring] = useState(false);
  
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load data from local storage on mount
  useEffect(() => {
    const savedLocations = localStorage.getItem('gemini-studio-map-locations');
    if (savedLocations) {
      try {
        setMapLocations(JSON.parse(savedLocations));
      } catch (e) {
        console.error('Failed to parse saved map locations', e);
      }
    }

    const savedFavorites = localStorage.getItem('gemini-studio-map-favorites');
    if (savedFavorites) {
      try {
        setFavorites(JSON.parse(savedFavorites));
      } catch (e) {
        console.error('Failed to parse saved favorites', e);
      }
    }
  }, []);

  // Save map locations to local storage whenever they change
  useEffect(() => {
    localStorage.setItem('gemini-studio-map-locations', JSON.stringify(mapLocations));
  }, [mapLocations]);

  useEffect(() => {
    const checkApiKey = async () => {
      // @ts-ignore
      if (window.aistudio?.hasSelectedApiKey) {
        // @ts-ignore
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasApiKey(selected);
      }
    };
    checkApiKey();
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const history = messages.map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
      }));
      
      const response = await generateChatResponse(input, history, {
        useOpenAIClient,
        useGoogleSearch,
        useUrlContext,
        urls
      });
      
      const responseText = typeof response === 'string' ? response : response.text;
      const groundingMetadata = typeof response === 'string' ? undefined : response.groundingMetadata;

      const modelMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText || "I'm sorry, I couldn't generate a response.",
        timestamp: new Date(),
        groundingMetadata
      };

      setMessages(prev => [...prev, modelMessage]);
    } catch (error) {
      console.error('Error generating response:', error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: "Error: Failed to connect to Gemini. Please check your API key and network.",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnalyze = async () => {
    if (!analysisInput.trim() || isLoading) return;

    setIsLoading(true);
    setAnalysisResult(null);

    try {
      const result = await analyzeText(analysisInput);
      setAnalysisResult(result);
      
      const stored: StoredAnalysis = {
        id: Date.now().toString(),
        inputText: analysisInput,
        result: result,
        timestamp: new Date()
      };
      setPastAnalyses(prev => [stored, ...prev]);
    } catch (error) {
      console.error('Error analyzing text:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!videoPrompt.trim() || isLoading) return;

    if (!hasApiKey && 
      // @ts-ignore
      window.aistudio?.openSelectKey) {
      // @ts-ignore
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }

    setIsLoading(true);
    setVideoResult(null);
    setVideoProgress('Starting generation...');

    try {
      const videoUrl = await generateVideo(videoPrompt, (status) => {
        setVideoProgress(status);
      });
      setVideoResult(videoUrl);
      
      const result: VideoResult = {
        id: Date.now().toString(),
        prompt: videoPrompt,
        videoUrl: videoUrl,
        timestamp: new Date()
      };
      setVideoHistory(prev => [result, ...prev]);
    } catch (error: any) {
      console.error('Error generating video:', error);
      if (error.message?.includes("Requested entity was not found")) {
        setHasApiKey(false);
        alert("API Key error. Please re-select your key.");
      } else {
        alert("Failed to generate video. Please try again.");
      }
    } finally {
      setIsLoading(false);
      setVideoProgress('');
    }
  };

  const handleMapSearch = async () => {
    if (!mapInput.trim() || isLoading) return;

    setIsLoading(true);
    try {
      const result = await geocodeLocation(mapInput);
      if (result.lat && result.lng) {
        // Check if this location is already in our list
        const existingLocation = mapLocations.find(
          loc => (loc.lat === result.lat && loc.lng === result.lng) || 
                 (loc.name.toLowerCase() === (result.name || mapInput).toLowerCase())
        );

        if (existingLocation) {
          handleSelectLocation(existingLocation);
          setMapInput('');
          return;
        }

        const newLocation: LocationData = {
          id: Date.now().toString(),
          name: result.name || mapInput,
          address: result.address || '',
          lat: result.lat,
          lng: result.lng,
          description: result.description
        };
        setMapLocations(prev => [newLocation, ...prev]);
        setMapInput('');
        handleSelectLocation(newLocation);
      }
    } catch (error) {
      console.error('Error geocoding location:', error);
      alert("Could not find that location. Please try a more specific address.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectLocation = async (location: LocationData) => {
    setSelectedLocation(location);
    setMapCenter([location.lat, location.lng]);
    setMapZoom(15);

    // If we already have the image and a decent description, don't re-generate
    if (location.imageUrl && location.description && location.description.length > 50) return;

    setIsGeneratingDetails(true);
    try {
      // Generate image and detailed description in parallel
      const [imageUrl, detailedDescription] = await Promise.all([
        location.imageUrl ? Promise.resolve(location.imageUrl) : generateLocationImage(location.name, location.address),
        (location.description && location.description.length > 50) 
          ? Promise.resolve(location.description) 
          : generateLocationDescription(location.name, location.address)
      ]);

      const updatedLocation: LocationData = {
        ...location,
        imageUrl,
        description: detailedDescription
      };

      setMapLocations(prev => prev.map(loc => loc.id === location.id ? updatedLocation : loc));
      setSelectedLocation(updatedLocation);
    } catch (error) {
      console.error('Error generating location details:', error);
    } finally {
      setIsGeneratingDetails(false);
    }
  };

  const handleSaveToFavorites = (location: LocationData) => {
    const isAlreadyFavorite = favorites.some(fav => fav.id === location.id);
    let newFavorites: LocationData[];
    
    if (isAlreadyFavorite) {
      newFavorites = favorites.filter(fav => fav.id !== location.id);
    } else {
      newFavorites = [...favorites, location];
    }
    
    setFavorites(newFavorites);
    localStorage.setItem('gemini-studio-map-favorites', JSON.stringify(newFavorites));
  };

  const clearChat = () => {
    setMessages([]);
    setChatSearchQuery('');
  };

  const clearAnalysisHistory = () => {
    setPastAnalyses([]);
    setAnalysisResult(null);
    setAnalysisSearchQuery('');
  };

  const clearMapHistory = () => {
    setMapLocations([]);
    setSelectedLocation(null);
  };

  const filteredMessages = messages.filter(m => 
    m.text.toLowerCase().includes(chatSearchQuery.toLowerCase())
  );

  const filteredAnalyses = pastAnalyses.filter(a => 
    a.inputText.toLowerCase().includes(analysisSearchQuery.toLowerCase()) ||
    a.result.summary.toLowerCase().includes(analysisSearchQuery.toLowerCase()) ||
    a.result.keyEntities.some(e => e.toLowerCase().includes(analysisSearchQuery.toLowerCase()))
  );

  return (
    <div className="flex h-screen bg-[#0a0a0a] text-white font-sans overflow-hidden">
      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ width: isSidebarOpen ? 280 : 0, opacity: isSidebarOpen ? 1 : 0 }}
        className="bg-[#111111] border-r border-white/10 flex flex-col relative"
      >
        <div className="p-6 flex items-center gap-3 border-bottom border-white/5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <h1 className="font-bold text-lg tracking-tight">Gemini Studio</h1>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          <button 
            onClick={() => setActiveTool('chat')}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
              activeTool === 'chat' ? "bg-white/10 text-white shadow-lg" : "text-white/50 hover:bg-white/5 hover:text-white"
            )}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="font-medium">Chat Assistant</span>
          </button>
          
          <button 
            onClick={() => setActiveTool('analysis')}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
              activeTool === 'analysis' ? "bg-white/10 text-white shadow-lg" : "text-white/50 hover:bg-white/5 hover:text-white"
            )}
          >
            <BarChart3 className="w-5 h-5" />
            <span className="font-medium">Text Analysis</span>
          </button>

          <button 
            onClick={() => setActiveTool('video')}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
              activeTool === 'video' ? "bg-white/10 text-white shadow-lg" : "text-white/50 hover:bg-white/5 hover:text-white"
            )}
          >
            <Video className="w-5 h-5" />
            <span className="font-medium">Video Generation</span>
          </button>
          
          <button 
            onClick={() => setActiveTool('map')}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
              activeTool === 'map' ? "bg-white/10 text-white shadow-lg" : "text-white/50 hover:bg-white/5 hover:text-white"
            )}
          >
            <MapPin className="w-5 h-5" />
            <span className="font-medium">Map Explorer</span>
          </button>

          <div className="pt-8 pb-2 px-4">
            <span className="text-[10px] uppercase tracking-[0.2em] text-white/30 font-bold">Recent Activity</span>
          </div>
          
          <div className="space-y-1">
            {messages.length > 0 || pastAnalyses.length > 0 ? (
              <div className="px-4 py-2 text-xs text-white/40 italic">
                {messages.length} messages, {pastAnalyses.length} analyses
              </div>
            ) : (
              <div className="px-4 py-2 text-xs text-white/40 italic">
                No recent activity
              </div>
            )}
          </div>
        </nav>

        <div className="p-4 border-t border-white/5 space-y-2">
          <div className="px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className={cn("w-4 h-4", useOpenAIClient ? "text-orange-400" : "text-blue-400")} />
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">OpenAI Client</span>
            </div>
            <button 
              onClick={() => setUseOpenAIClient(!useOpenAIClient)}
              className={cn(
                "w-8 h-4 rounded-full relative transition-colors",
                useOpenAIClient ? "bg-orange-500" : "bg-white/10"
              )}
            >
              <motion.div 
                animate={{ x: useOpenAIClient ? 16 : 0 }}
                className="absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white" 
              />
            </button>
          </div>
          
          <button 
            onClick={() => setShowDevInfo(!showDevInfo)}
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-white/50 hover:text-white transition-colors"
          >
            <Code2 className="w-4 h-4" />
            <span>Developer Info</span>
          </button>
          
          <button className="w-full flex items-center gap-3 px-4 py-2 text-sm text-white/50 hover:text-white transition-colors">
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>
          <button 
            onClick={() => {
              if (activeTool === 'chat') clearChat();
              else if (activeTool === 'analysis') clearAnalysisHistory();
              else if (activeTool === 'map') clearMapHistory();
            }}
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-400/70 hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear {activeTool === 'chat' ? 'Chat' : activeTool === 'analysis' ? 'Analysis' : 'Map'} History</span>
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative bg-gradient-to-b from-[#0a0a0a] to-[#111111]">
        {/* Header */}
        <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 backdrop-blur-md bg-black/20 sticky top-0 z-10">
          <div className="flex items-center gap-4 flex-1">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-white/5 rounded-lg transition-colors"
            >
              <ChevronRight className={cn("w-5 h-5 transition-transform", isSidebarOpen && "rotate-180")} />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-white/70">
                {activeTool === 'chat' ? 'Chat Assistant' : activeTool === 'analysis' ? 'Text Analysis' : activeTool === 'video' ? 'Video Generation' : 'Map Explorer'}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-bold uppercase tracking-wider">
                {activeTool === 'video' ? 'Veo 3.1' : 'Gemini 3 Flash'}
              </span>
            </div>

                {/* Search Input */}
                <div className="ml-8 relative max-w-xs w-full hidden md:block">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                  <input 
                    type="text"
                    value={
                      activeTool === 'chat' ? chatSearchQuery : 
                      activeTool === 'analysis' ? analysisSearchQuery : 
                      activeTool === 'map' ? mapInput : ''
                    }
                    onChange={(e) => {
                      if (activeTool === 'chat') setChatSearchQuery(e.target.value);
                      else if (activeTool === 'analysis') setAnalysisSearchQuery(e.target.value);
                      else if (activeTool === 'map') setMapInput(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && activeTool === 'map') handleMapSearch();
                    }}
                    placeholder={
                      activeTool === 'chat' ? 'Search messages...' : 
                      activeTool === 'analysis' ? 'Search history...' : 
                      activeTool === 'map' ? 'Search locations...' : 'Search...'
                    }
                    className="w-full bg-white/5 border border-white/10 rounded-full py-1.5 pl-10 pr-4 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
                  />
                </div>
          </div>
          
          <div className="flex items-center gap-4">
            {useOpenAIClient && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-orange-500/10 border border-orange-500/20">
                <span className="text-[10px] font-bold text-orange-500 uppercase tracking-wider">OpenAI SDK Active</span>
              </div>
            )}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[10px] font-bold text-green-500 uppercase tracking-wider">System Ready</span>
            </div>
          </div>
        </header>

        {/* Tool Content */}
        <div className="flex-1 overflow-hidden relative">
          <AnimatePresence>
            {showDevInfo && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="absolute inset-0 z-50 p-6 flex items-center justify-center bg-black/60 backdrop-blur-sm"
              >
                <div className="bg-[#1a1a1a] border border-white/10 rounded-3xl p-8 max-w-2xl w-full shadow-2xl space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Code2 className="w-6 h-6 text-blue-400" />
                      <h3 className="text-xl font-bold">OpenAI Client Integration</h3>
                    </div>
                    <button 
                      onClick={() => setShowDevInfo(false)}
                      className="p-2 hover:bg-white/5 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-5 h-5 text-white/30" />
                    </button>
                  </div>
                  
                  <div className="space-y-4 text-sm text-white/60 leading-relaxed">
                    <p>
                      This application demonstrates how to use Gemini through both the native <code className="text-blue-400">@google/genai</code> SDK and the <code className="text-orange-400">openai</code> client.
                    </p>
                    <p>
                      Gemini provides an OpenAI-compatible endpoint, allowing you to use existing OpenAI codebases by simply changing the <code className="bg-white/5 px-1.5 py-0.5 rounded">baseURL</code> and <code className="bg-white/5 px-1.5 py-0.5 rounded">apiKey</code>.
                    </p>
                    <div className="bg-black/40 rounded-xl p-4 font-mono text-xs text-white/80 overflow-x-auto">
                      <pre>{`const openai = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/"
});

const response = await openai.chat.completions.create({
  model: "gemini-3-flash-preview",
  messages: [{ role: "user", content: "Hello!" }]
});`}</pre>
                    </div>
                    <p className="text-xs italic">
                      Note: The native SDK is recommended for Gemini-specific features like structured output schemas and thinking levels.
                    </p>
                  </div>
                  
                  <button 
                    onClick={() => setShowDevInfo(false)}
                    className="w-full py-3 bg-white/5 hover:bg-white/10 rounded-xl font-bold transition-all"
                  >
                    Got it
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {activeTool === 'chat' ? (
              <motion.div 
                key="chat"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="h-full flex flex-col"
              >
                <div 
                  ref={scrollRef}
                  className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth"
                >
                  {messages.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-6 max-w-md mx-auto">
                      <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center">
                        <MessageSquare className="w-8 h-8 text-white/20" />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold mb-2">How can I help you today?</h2>
                        <p className="text-white/40 text-sm leading-relaxed">
                          I'm your Gemini-powered assistant. I can help with writing, coding, analysis, or just a friendly chat.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 w-full">
                        {['Write a story', 'Explain quantum physics', 'Debug my code', 'Plan a trip'].map(suggestion => (
                          <button 
                            key={suggestion}
                            onClick={() => setInput(suggestion)}
                            className="p-3 text-xs text-left bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-colors"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {chatSearchQuery && filteredMessages.length === 0 && messages.length > 0 && (
                    <div className="text-center py-10 text-white/30 text-sm">
                      No messages matching "{chatSearchQuery}"
                    </div>
                  )}

                  {filteredMessages.map((message) => (
                    <motion.div 
                      key={message.id}
                      initial={{ opacity: 0, x: message.role === 'user' ? 20 : -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className={cn(
                        "flex w-full",
                        message.role === 'user' ? "justify-end" : "justify-start"
                      )}
                    >
                      <div className={cn(
                        "max-w-[80%] p-4 rounded-2xl",
                        message.role === 'user' 
                          ? "bg-blue-600 text-white shadow-lg shadow-blue-900/20" 
                          : "bg-white/5 border border-white/10 text-white/90"
                      )}>
                        <div className="prose prose-invert prose-sm max-w-none">
                          <Markdown>{message.text}</Markdown>
                        </div>
                        {message.groundingMetadata?.groundingChunks && (
                          <div className="mt-4 pt-4 border-t border-white/10 space-y-2">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-white/30">Sources</p>
                            <div className="flex flex-wrap gap-2">
                              {message.groundingMetadata.groundingChunks.map((chunk: any, i: number) => {
                                const url = chunk.web?.uri || chunk.maps?.uri;
                                const title = chunk.web?.title || chunk.maps?.title || url;
                                if (!url) return null;
                                return (
                                  <a 
                                    key={i} 
                                    href={url} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 rounded bg-white/5 border border-white/10 text-[9px] text-blue-400 hover:bg-white/10 transition-all truncate max-w-[150px]"
                                  >
                                    {title}
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className={cn(
                          "text-[10px] mt-2 opacity-40",
                          message.role === 'user' ? "text-right" : "text-left"
                        )}>
                          {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                  
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="bg-white/5 border border-white/10 p-4 rounded-2xl flex items-center gap-3">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                        <span className="text-sm text-white/50 italic">Gemini is thinking...</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Input Area */}
                <div className="p-6 bg-gradient-to-t from-black/50 to-transparent space-y-4">
                  <div className="max-w-4xl mx-auto flex flex-wrap gap-3 items-center justify-center">
                    <button 
                      onClick={() => setUseGoogleSearch(!useGoogleSearch)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all border",
                        useGoogleSearch 
                          ? "bg-blue-500/20 border-blue-500/50 text-blue-400" 
                          : "bg-white/5 border-white/10 text-white/30 hover:text-white/50"
                      )}
                    >
                      <Search className="w-3 h-3" />
                      Google Search
                    </button>
                    <button 
                      onClick={() => setUseUrlContext(!useUrlContext)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all border",
                        useUrlContext 
                          ? "bg-purple-500/20 border-purple-500/50 text-purple-400" 
                          : "bg-white/5 border-white/10 text-white/30 hover:text-white/50"
                      )}
                    >
                      <FileText className="w-3 h-3" />
                      URL Context
                    </button>
                    {useUrlContext && (
                      <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-3 py-1">
                        <input 
                          type="text"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="Add URL..."
                          className="bg-transparent text-[10px] focus:outline-none w-32"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && urlInput.trim()) {
                              setUrls(prev => [...prev, urlInput.trim()]);
                              setUrlInput('');
                            }
                          }}
                        />
                        <button 
                          onClick={() => {
                            if (urlInput.trim()) {
                              setUrls(prev => [...prev, urlInput.trim()]);
                              setUrlInput('');
                            }
                          }}
                          className="text-white/30 hover:text-white"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    {urls.length > 0 && useUrlContext && (
                      <div className="flex flex-wrap gap-2">
                        {urls.map((url, i) => (
                          <div key={i} className="flex items-center gap-1 bg-purple-500/10 border border-purple-500/20 rounded-full px-2 py-0.5 text-[9px] text-purple-400">
                            <span className="max-w-[80px] truncate">{url}</span>
                            <button onClick={() => setUrls(prev => prev.filter((_, j) => i !== j))}>
                              <X className="w-2 h-2" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="max-w-4xl mx-auto relative">
                    <textarea 
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="Ask Gemini anything..."
                      className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 pr-16 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all resize-none min-h-[60px] max-h-[200px]"
                      rows={1}
                    />
                    <button 
                      onClick={handleSend}
                      disabled={!input.trim() || isLoading}
                      className="absolute right-3 bottom-3 p-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 rounded-xl transition-all shadow-lg shadow-blue-900/20"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                  <p className="text-center text-[10px] text-white/20 mt-3">
                    Gemini may display inaccurate info, including about people, so double-check its responses.
                  </p>
                </div>
              </motion.div>
            ) : activeTool === 'analysis' ? (
              <motion.div 
                key="analysis"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="h-full flex flex-col p-6 overflow-y-auto"
              >
                <div className="max-w-4xl mx-auto w-full space-y-8">
                  <div className="space-y-2">
                    <h2 className="text-2xl font-bold">Text Analysis Engine</h2>
                    <p className="text-white/40 text-sm">
                      Paste long-form text, articles, or documents to extract deep insights using Gemini's structured analysis.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="relative">
                      <textarea 
                        value={analysisInput}
                        onChange={(e) => setAnalysisInput(e.target.value)}
                        placeholder="Paste your text here for deep analysis..."
                        className="w-full bg-white/5 border border-white/10 rounded-2xl p-6 min-h-[200px] focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all resize-none"
                      />
                      <div className="absolute bottom-4 right-4 text-[10px] text-white/20">
                        {analysisInput.length} characters
                      </div>
                    </div>
                    
                    <button 
                      onClick={handleAnalyze}
                      disabled={!analysisInput.trim() || isLoading}
                      className="w-full py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 disabled:opacity-50 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all shadow-xl shadow-purple-900/20"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Analyzing Content...</span>
                        </>
                      ) : (
                        <>
                          <BarChart3 className="w-5 h-5" />
                          <span>Run Deep Analysis</span>
                        </>
                      )}
                    </button>
                  </div>

                  {analysisSearchQuery && filteredAnalyses.length === 0 && pastAnalyses.length > 0 && (
                    <div className="text-center py-10 text-white/30 text-sm">
                      No analyses matching "{analysisSearchQuery}"
                    </div>
                  )}

                  {/* Current or Filtered Results */}
                  <div className="space-y-12">
                    {(analysisSearchQuery ? filteredAnalyses : (analysisResult ? [{ id: 'current', inputText: analysisInput, result: analysisResult, timestamp: new Date() }] : [])).map((item) => (
                      <motion.div 
                        key={item.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="space-y-6"
                      >
                        {analysisSearchQuery && (
                          <div className="text-[10px] text-white/30 uppercase tracking-widest font-bold flex items-center gap-2">
                            <History className="w-3 h-3" />
                            Analyzed on {item.timestamp.toLocaleString()}
                          </div>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          {/* Summary Card */}
                          <div className="md:col-span-2 bg-white/5 border border-white/10 rounded-3xl p-8 space-y-6">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400">
                                <FileText className="w-5 h-5" />
                              </div>
                              <h3 className="text-lg font-bold">Executive Summary</h3>
                            </div>
                            <p className="text-white/70 leading-relaxed italic">
                              "{item.result.summary}"
                            </p>
                            
                            <div className="pt-6 border-t border-white/5 grid grid-cols-2 gap-6">
                              <div className="space-y-2">
                                <span className="text-[10px] uppercase tracking-widest text-white/30 font-bold">Sentiment</span>
                                <div className="flex items-center gap-2">
                                  {item.result.sentiment === 'positive' && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                                  {item.result.sentiment === 'negative' && <AlertCircle className="w-4 h-4 text-red-400" />}
                                  {item.result.sentiment === 'neutral' && <Info className="w-4 h-4 text-blue-400" />}
                                  <span className={cn(
                                    "text-sm font-bold capitalize",
                                    item.result.sentiment === 'positive' && "text-green-400",
                                    item.result.sentiment === 'negative' && "text-red-400",
                                    item.result.sentiment === 'neutral' && "text-blue-400"
                                  )}>
                                    {item.result.sentiment}
                                  </span>
                                </div>
                              </div>
                              <div className="space-y-2">
                                <span className="text-[10px] uppercase tracking-widest text-white/30 font-bold">Tone</span>
                                <div className="text-sm font-bold text-white/80">
                                  {item.result.tone}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Entities Card */}
                          <div className="bg-white/5 border border-white/10 rounded-3xl p-8 space-y-6">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-lg bg-purple-500/20 text-purple-400">
                                <Search className="w-5 h-5" />
                              </div>
                              <h3 className="text-lg font-bold">Key Entities</h3>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {item.result.keyEntities.map((entity, i) => (
                                <span 
                                  key={i}
                                  className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-white/60 hover:text-white hover:bg-white/10 transition-all cursor-default"
                                >
                                  {entity}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Analysis History Section (only if not searching) */}
                  {!analysisSearchQuery && pastAnalyses.length > 1 && (
                    <div className="pt-10 border-t border-white/5 space-y-6">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold flex items-center gap-2">
                          <History className="w-5 h-5 text-white/30" />
                          Analysis History
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {pastAnalyses.slice(1).map((analysis) => (
                          <button 
                            key={analysis.id}
                            onClick={() => {
                              setAnalysisResult(analysis.result);
                              setAnalysisInput(analysis.inputText);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="p-4 bg-white/5 border border-white/10 rounded-2xl text-left hover:bg-white/10 transition-all group"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] text-white/30 font-bold uppercase tracking-wider">
                                {analysis.timestamp.toLocaleDateString()}
                              </span>
                              <div className={cn(
                                "w-2 h-2 rounded-full",
                                analysis.result.sentiment === 'positive' ? "bg-green-500" : 
                                analysis.result.sentiment === 'negative' ? "bg-red-500" : "bg-blue-500"
                              )} />
                            </div>
                            <p className="text-xs text-white/60 line-clamp-2 group-hover:text-white transition-colors">
                              {analysis.inputText}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : activeTool === 'video' ? (
              <motion.div 
                key="video"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="h-full flex flex-col p-6 overflow-y-auto"
              >
                <div className="max-w-4xl mx-auto w-full space-y-8">
                  <div className="space-y-2">
                    <h2 className="text-2xl font-bold">Video Generation with Veo</h2>
                    <p className="text-white/40 text-sm">
                      Describe a scene and let Veo bring it to life with high-quality video generation.
                    </p>
                  </div>

                  {!hasApiKey && (
                    <div className="p-6 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Key className="w-5 h-5 text-blue-400" />
                        <div>
                          <p className="text-sm font-bold">API Key Required</p>
                          <p className="text-xs text-white/50">You need to select a paid API key to use Veo video generation.</p>
                        </div>
                      </div>
                      <button 
                        onClick={async () => {
                          // @ts-ignore
                          if (window.aistudio?.openSelectKey) {
                            // @ts-ignore
                            await window.aistudio.openSelectKey();
                            setHasApiKey(true);
                          }
                        }}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-bold transition-all"
                      >
                        Select Key
                      </button>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="relative">
                      <textarea 
                        value={videoPrompt}
                        onChange={(e) => setVideoPrompt(e.target.value)}
                        placeholder="A futuristic city with flying cars and neon lights, cinematic lighting, 4k..."
                        className="w-full bg-white/5 border border-white/10 rounded-2xl p-6 min-h-[120px] focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all resize-none"
                      />
                    </div>
                    
                    <button 
                      onClick={handleGenerateVideo}
                      disabled={!videoPrompt.trim() || isLoading}
                      className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all shadow-xl shadow-blue-900/20"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>{videoProgress || 'Generating Video...'}</span>
                        </>
                      ) : (
                        <>
                          <Video className="w-5 h-5" />
                          <span>Generate Video</span>
                        </>
                      )}
                    </button>
                  </div>

                  {videoResult && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="space-y-4"
                    >
                      <div className="bg-white/5 border border-white/10 rounded-3xl p-4 space-y-4 overflow-hidden">
                        <VideoPlayer 
                          src={videoResult} 
                          className="w-full rounded-2xl aspect-video bg-black shadow-2xl"
                        />
                        <div className="flex items-center justify-between px-2">
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-white/80 line-clamp-1">{videoPrompt}</p>
                            <p className="text-[10px] text-white/30 uppercase tracking-widest">Generated just now</p>
                          </div>
                          <a 
                            href={videoResult} 
                            download="generated-video.mp4"
                            className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-xs font-bold transition-all"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </a>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {videoHistory.length > 0 && (
                    <div className="pt-10 border-t border-white/5 space-y-6">
                      <h3 className="text-lg font-bold flex items-center gap-2">
                        <History className="w-5 h-5 text-white/30" />
                        Video History
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {videoHistory.map((video) => (
                          <div key={video.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3">
                            <VideoPlayer 
                              src={video.videoUrl} 
                              className="w-full rounded-xl aspect-video bg-black"
                            />
                            <div className="space-y-2">
                              <p className="text-xs text-white/60 line-clamp-2">{video.prompt}</p>
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] text-white/30 uppercase font-bold">
                                  {video.timestamp.toLocaleDateString()}
                                </span>
                                <a 
                                  href={video.videoUrl} 
                                  download={`video-${video.id}.mp4`}
                                  className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                                >
                                  <Download className="w-4 h-4 text-white/50" />
                                </a>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="map"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="h-full flex flex-col p-6 overflow-hidden"
              >
                <div className="flex-1 flex flex-col md:flex-row gap-6 h-full overflow-hidden">
                  {/* Map Search and List */}
                  <div className="w-full md:w-80 flex flex-col gap-4 h-full">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h2 className="text-2xl font-bold">Map Explorer</h2>
                        <button 
                          onClick={() => setIsMeasuring(!isMeasuring)}
                          className={cn(
                            "p-2 rounded-lg transition-all flex items-center gap-2 text-xs font-bold",
                            isMeasuring 
                              ? "bg-blue-600 text-white shadow-lg shadow-blue-900/20" 
                              : "bg-white/5 text-white/50 hover:bg-white/10 hover:text-white border border-white/10"
                          )}
                          title="Measurement Tool"
                        >
                          <Ruler className="w-4 h-4" />
                          <span className="hidden lg:inline">{isMeasuring ? 'Measuring...' : 'Measure'}</span>
                        </button>
                      </div>
                      <p className="text-white/40 text-sm">
                        Search for any place in the world and visualize it on the map.
                      </p>
                    </div>

                    <div className="relative">
                      <input 
                        type="text"
                        value={mapInput}
                        onChange={(e) => setMapInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleMapSearch()}
                        placeholder="Search for a location..."
                        className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
                      />
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                      <button 
                        onClick={handleMapSearch}
                        disabled={!mapInput.trim() || isLoading}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-all"
                      >
                        {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Favorites Section */}
                    {favorites.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 px-1">
                          <Heart className="w-3 h-3 text-red-400 fill-current" />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Favorites</span>
                        </div>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-2">
                          {favorites.map((loc) => (
                            <button 
                              key={`fav-${loc.id}`}
                              onClick={() => handleSelectLocation(loc)}
                              className={cn(
                                "w-full p-3 rounded-xl text-left border transition-all group",
                                selectedLocation?.id === loc.id 
                                  ? "bg-red-500/10 border-red-500/30" 
                                  : "bg-white/5 border-white/10 hover:bg-white/10"
                              )}
                            >
                              <div className="space-y-0.5">
                                <h4 className="text-xs font-bold group-hover:text-white transition-colors line-clamp-1">{loc.name}</h4>
                                <p className="text-[9px] text-white/40 line-clamp-1">{loc.address}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2 px-1 pt-2">
                      <History className="w-3 h-3 text-white/30" />
                      <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Recent Searches</span>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-2 pr-2">
                      {mapLocations.length === 0 ? (
                        <div className="text-center py-10 text-white/20 text-xs italic">
                          No locations searched yet.
                        </div>
                      ) : (
                        mapLocations.map((loc) => (
                          <button 
                            key={loc.id}
                            onClick={() => handleSelectLocation(loc)}
                            className={cn(
                              "w-full p-4 rounded-xl text-left border transition-all group",
                              selectedLocation?.id === loc.id 
                                ? "bg-blue-600/20 border-blue-500/50" 
                                : "bg-white/5 border-white/10 hover:bg-white/10"
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <MapPin className={cn(
                                "w-4 h-4 mt-0.5",
                                selectedLocation?.id === loc.id ? "text-blue-400" : "text-white/30"
                              )} />
                              <div className="space-y-1">
                                <h4 className="text-sm font-bold group-hover:text-white transition-colors">{loc.name}</h4>
                                <p className="text-[10px] text-white/40 line-clamp-2">{loc.address}</p>
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Map View and Details Panel */}
                  <div className="flex-1 h-full min-h-[400px] relative flex flex-col md:flex-row gap-6">
                    <div className="flex-1 h-full relative">
                      <Map 
                        locations={mapLocations} 
                        center={mapCenter} 
                        zoom={mapZoom}
                        onMarkerClick={(loc) => handleSelectLocation(loc)}
                        isMeasuring={isMeasuring}
                      />
                    </div>

                    {/* Detailed Info Panel */}
                    <AnimatePresence>
                      {selectedLocation && (
                        <motion.div 
                          initial={{ x: 300, opacity: 0 }}
                          animate={{ x: 0, opacity: 1 }}
                          exit={{ x: 300, opacity: 0 }}
                          className="w-full md:w-80 bg-[#1a1a1a] border border-white/10 rounded-2xl overflow-hidden flex flex-col shadow-2xl"
                        >
                          <div className="relative h-48 bg-black/40">
                            {selectedLocation.imageUrl ? (
                              <img 
                                src={selectedLocation.imageUrl} 
                                alt={selectedLocation.name}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : isGeneratingDetails ? (
                              <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-white/5">
                                <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
                                <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Generating Image...</span>
                              </div>
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-white/5">
                                <MapPin className="w-12 h-12 text-white/10" />
                              </div>
                            )}
                            <button 
                              onClick={() => setSelectedLocation(null)}
                              className="absolute top-3 right-3 p-1.5 bg-black/50 hover:bg-black/70 rounded-full backdrop-blur-md transition-all"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <button 
                              onClick={() => handleSaveToFavorites(selectedLocation)}
                              className={cn(
                                "w-full py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2",
                                favorites.some(fav => fav.id === selectedLocation.id)
                                  ? "bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30"
                                  : "bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/20"
                              )}
                            >
                              <Heart className={cn("w-4 h-4", favorites.some(fav => fav.id === selectedLocation.id) && "fill-current")} />
                              {favorites.some(fav => fav.id === selectedLocation.id) ? 'Remove from Favorites' : 'Save to Favorites'}
                            </button>

                            <div className="space-y-1">
                              <h3 className="text-xl font-bold leading-tight">{selectedLocation.name}</h3>
                              <p className="text-xs text-white/40 flex items-center gap-1.5">
                                <MapPin className="w-3 h-3" />
                                {selectedLocation.address}
                              </p>
                            </div>

                            <div className="pt-4 border-t border-white/5">
                              <h4 className="text-[10px] font-bold uppercase tracking-widest text-white/30 mb-2">About this place</h4>
                              {isGeneratingDetails && !selectedLocation.description ? (
                                <div className="space-y-2 animate-pulse">
                                  <div className="h-3 bg-white/5 rounded w-full" />
                                  <div className="h-3 bg-white/5 rounded w-5/6" />
                                  <div className="h-3 bg-white/5 rounded w-4/6" />
                                </div>
                              ) : (
                                <p className="text-sm text-white/70 leading-relaxed">
                                  {selectedLocation.description || "No description available."}
                                </p>
                              )}
                            </div>

                            {isGeneratingDetails && (
                              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/10 border border-blue-500/20">
                                <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
                                <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider">Gemini is enhancing details...</span>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
