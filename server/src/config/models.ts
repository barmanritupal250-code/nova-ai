import { env, getProviderStatus } from './env.js';

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'custom';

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

export function getModelsRegistry(): ModelDef[] {
  const status = getProviderStatus();
  const list: Omit<ModelDef, 'available' | 'unavailableReason'>[] = [
    {
      id: 'gemini-helium',
      name: 'Gemini Helium',
      provider: 'gemini',
      type: 'chat',
      description: 'Fast, efficient flagship model for everyday chat, coding, vision & documents.',
      capabilities: ['chat', 'streaming', 'vision', 'documents', 'web_search', 'multilingual'],
      contextWindow: '1M',
    },
    {
      id: 'gemini-4-neon',
      name: 'Gemini 4 Neon',
      provider: 'gemini',
      type: 'chat',
      description: 'Frontier intelligence with fast end-to-end reasoning and coding.',
      capabilities: ['chat', 'streaming', 'vision', 'documents', 'web_search', 'multilingual'],
      contextWindow: '1M',
    },
    {
      id: 'gemini-4-carbon',
      name: 'Gemini 4 Carbon',
      provider: 'gemini',
      type: 'chat',
      description: 'Strongest reasoning model for complex architecture, proofs & audits.',
      capabilities: ['chat', 'streaming', 'vision', 'documents', 'web_search', 'multilingual'],
      contextWindow: '1M',
    },
    {
      id: 'gemini-3.5-flash-lite',
      name: 'Gemini 3.5 Flash-Lite',
      provider: 'gemini',
      type: 'chat',
      description: 'Ultra-fast, lowest-cost model for quick tasks and translations.',
      capabilities: ['chat', 'streaming', 'vision', 'documents', 'multilingual'],
      contextWindow: '1M',
    },
    {
      id: 'gpt-4o-mini',
      name: 'GPT-4o Mini',
      provider: 'openai',
      type: 'chat',
      description: 'Fast OpenAI model for chat, reasoning, and coding (requires OPENAI_API_KEY).',
      capabilities: ['chat', 'streaming', 'vision', 'multilingual'],
      contextWindow: '128k',
    },
    {
      id: 'gpt-4o',
      name: 'GPT-4o',
      provider: 'openai',
      type: 'chat',
      description: 'High-capability OpenAI flagship model (requires OPENAI_API_KEY).',
      capabilities: ['chat', 'streaming', 'vision', 'multilingual'],
      contextWindow: '128k',
    },
    {
      id: 'claude-3-7-sonnet-latest',
      name: 'Claude 3.7 Sonnet',
      provider: 'anthropic',
      type: 'chat',
      description: 'Balanced Anthropic Claude model for writing & coding (requires ANTHROPIC_API_KEY).',
      capabilities: ['chat', 'streaming', 'multilingual'],
      contextWindow: '200k',
    },
    {
      id: 'gemini-nano-banana-2.1',
      name: 'Nano Banana 2.1',
      provider: 'gemini',
      type: 'image',
      description: 'Real text-to-image generation powered by Gemini Nano Banana 2.1.',
      capabilities: ['image_generation'],
      contextWindow: '131k',
    },
    {
      id: 'gemini-3.1-flash-lite-image',
      name: 'Nano Banana 2 Lite',
      provider: 'gemini',
      type: 'image',
      description: 'Fast lightweight image generation powered by Gemini.',
      capabilities: ['image_generation'],
      contextWindow: '65k',
    },
    {
      id: 'gpt-image-1',
      name: 'GPT Image 1',
      provider: 'openai',
      type: 'image',
      description: 'OpenAI image generation model (requires OPENAI_API_KEY).',
      capabilities: ['image_generation'],
      contextWindow: '32k',
    },
  ];

  if (env.customAiDefaultModel) {
    list.push({
      id: env.customAiDefaultModel,
      name: `${env.customAiName} (${env.customAiDefaultModel})`,
      provider: 'custom',
      type: 'chat',
      description: 'Configured custom OpenAI-compatible provider.',
      capabilities: ['chat', 'streaming', 'multilingual'],
      contextWindow: 'custom',
    });
  }

  return list.map((m) => {
    const ok =
      m.provider === 'gemini'
        ? status.gemini
        : m.provider === 'openai'
          ? status.openai
          : m.provider === 'anthropic'
            ? status.anthropic
            : status.custom;
    const reasonMap: Record<ProviderId, string> = {
      gemini: 'Set GEMINI_API_KEY on the backend server.',
      openai: 'Set OPENAI_API_KEY on the backend server.',
      anthropic: 'Set ANTHROPIC_API_KEY on the backend server.',
      custom: 'Set CUSTOM_AI_BASE_URL, CUSTOM_AI_API_KEY & CUSTOM_AI_DEFAULT_MODEL on the backend.',
    };
    return {
      ...m,
      available: ok,
      unavailableReason: ok ? undefined : reasonMap[m.provider],
    };
  });
}

export const SUPPORTED_LANGUAGES = [
  { code: 'auto', name: 'Auto-Detect (Any Language)' },
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'Hindi (हिन्दी)' },
  { code: 'hinglish', name: 'Hinglish' },
  { code: 'as', name: 'Assamese (অসমীয়া)' },
  { code: 'bn', name: 'Bengali (বাংলা)' },
  { code: 'ta', name: 'Tamil (தமிழ்)' },
  { code: 'te', name: 'Telugu (తెలుగు)' },
  { code: 'mr', name: 'Marathi (मराठी)' },
  { code: 'gu', name: 'Gujarati (ગુજરાતી)' },
  { code: 'kn', name: 'Kannada (ಕನ್ನಡ)' },
  { code: 'ml', name: 'Malayalam (മലയാളം)' },
  { code: 'pa', name: 'Punjabi (ਪੰਜਾਬੀ)' },
  { code: 'es', name: 'Spanish (Español)' },
  { code: 'fr', name: 'French (Français)' },
  { code: 'de', name: 'German (Deutsch)' },
  { code: 'ar', name: 'Arabic (العربية)' },
  { code: 'ja', name: 'Japanese (日本語)' },
  { code: 'ko', name: 'Korean (한국어)' },
  { code: 'zh', name: 'Chinese (中文)' },
];
