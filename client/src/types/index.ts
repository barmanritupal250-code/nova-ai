export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'custom';

export type PageId =
  | 'chat'
  | 'code'
  | 'images'
  | 'documents'
  | 'memory'
  | 'history'
  | 'profile'
  | 'settings'
  | 'admin';

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  emailVerified: boolean;
  isAdmin?: boolean;
  isLocal?: boolean;
  isGuest?: boolean;
  plan?: 'free' | 'pro' | 'team';
  createdAt: string;
}

export interface ModelDef {
  id: string;
  name: string;
  provider: ProviderId;
  type: 'chat' | 'image';
  description: string;
  capabilities: string[];
  contextWindow: string;
  available: boolean;
  unavailableReason?: string;
}

export interface Citation {
  title: string;
  url: string;
  snippet?: string;
}

export interface Attachment {
  kind: 'image' | 'pdf' | 'text';
  name: string;
  mimeType: string;
  size?: number;
  base64Data?: string;
  textContent?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: string;
  model?: string;
  citations?: Citation[];
  attachments?: Array<{ kind: string; name: string }>;
  edited?: boolean;
  error?: boolean;
  timestamp: string;
}

export interface Conversation {
  id: string;
  title: string;
  provider: ProviderId;
  model: string;
  archived: boolean;
  pinned?: boolean;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: 'preference' | 'language' | 'style' | 'work' | 'learning' | 'fact';
  approved: boolean;
  createdAt: string;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  model: string;
  provider: string;
  aspectRatio: string;
  dataUrl: string;
  createdAt: string;
}

export interface UserSettings {
  theme: 'dark' | 'light' | 'system';
  fontSize: 'small' | 'medium' | 'large';
  language: string;
  responseStyle: 'concise' | 'balanced' | 'detailed';
  memoryEnabled: boolean;
  saveHistory: boolean;
  notificationsEnabled: boolean;
  voiceSettings: {
    voiceURI: string;
    rate: number;
    pitch: number;
    autoPlay: boolean;
    muted: boolean;
  };
  defaultProvider: ProviderId;
  defaultModel: string;
}
