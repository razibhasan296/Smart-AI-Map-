/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
  groundingMetadata?: any;
}

export interface AnalysisResult {
  summary: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  keyEntities: string[];
  tone: string;
}

export interface StoredAnalysis {
  id: string;
  inputText: string;
  result: AnalysisResult;
  timestamp: Date;
}

export interface VideoResult {
  id: string;
  prompt: string;
  videoUrl: string;
  timestamp: Date;
}

export interface LocationData {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  description?: string;
  imageUrl?: string;
  isFavorite?: boolean;
}

export type ToolType = 'chat' | 'analysis' | 'video' | 'map' | 'admin' | 'subscription';

export interface ChatOptions {
  useOpenAIClient?: boolean;
  useGoogleSearch?: boolean;
  useUrlContext?: boolean;
  urls?: string[];
}
