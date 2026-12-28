import dotenv from 'dotenv';
dotenv.config();

const parseIntEnv = (v: string | undefined, fb: number) => {
  const n = Number.parseInt(v || '', 10);
  return Number.isFinite(n) && n > 0 ? n : fb;
};

const parseList = (v: string | undefined) =>
  String(v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const env = {
  port: parseIntEnv(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  trustProxy: process.env.TRUST_PROXY === 'true',
  corsOrigins: parseList(process.env.CORS_ORIGINS || 'http://localhost:5173,https://localhost,capacitor://localhost'),

  // Supabase
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  supabaseStorageBucket: (process.env.SUPABASE_STORAGE_BUCKET || 'nova-uploads').trim(),

  // Pluggable AI providers (server-side ONLY)
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiApiVersion: (process.env.GEMINI_API_VERSION || 'v1beta').trim(),
  openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
  openaiBaseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
  anthropicApiKey: (process.env.ANTHROPIC_API_KEY || '').trim(),
  customAiName: (process.env.CUSTOM_AI_NAME || 'Custom Provider').trim(),
  customAiApiKey: (process.env.CUSTOM_AI_API_KEY || '').trim(),
  customAiBaseUrl: (process.env.CUSTOM_AI_BASE_URL || '').replace(/\/$/, ''),
  customAiDefaultModel: (process.env.CUSTOM_AI_DEFAULT_MODEL || '').trim(),

  defaultProvider: (process.env.DEFAULT_PROVIDER || 'gemini').trim(),
  defaultChatModel: (process.env.DEFAULT_CHAT_MODEL || 'gemini-helium').trim(),
  defaultImageModel: (process.env.DEFAULT_IMAGE_MODEL || 'gemini-nano-banana-2.1').trim(),
  fallbackProvider: (process.env.FALLBACK_PROVIDER || '').trim(),

  // Search APIs
  tavilyApiKey: (process.env.TAVILY_API_KEY || '').trim(),
  braveSearchApiKey: (process.env.BRAVE_SEARCH_API_KEY || '').trim(),

  // Admin
  adminEmails: parseList(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),

  // Limits
  rateLimitWindowMs: parseIntEnv(process.env.RATE_LIMIT_WINDOW_MS, 60000),
  rateLimitMax: parseIntEnv(process.env.RATE_LIMIT_MAX_REQUESTS, 60),
  aiRateLimitMax: parseIntEnv(process.env.AI_RATE_LIMIT_MAX_REQUESTS, 25),
  maxFileSizeMb: parseIntEnv(process.env.MAX_FILE_SIZE_MB, 10),
  maxImageSizeMb: parseIntEnv(process.env.MAX_IMAGE_SIZE_MB, 8),
};

export function getProviderStatus() {
  return {
    supabase: Boolean(env.supabaseUrl && env.supabaseServiceRoleKey),
    supabaseAuth: Boolean(env.supabaseUrl && env.supabaseAnonKey),
    gemini: Boolean(env.geminiApiKey),
    openai: Boolean(env.openaiApiKey),
    anthropic: Boolean(env.anthropicApiKey),
    custom: Boolean(env.customAiBaseUrl && env.customAiApiKey && env.customAiDefaultModel),
    webSearch: Boolean(env.geminiApiKey || env.tavilyApiKey || env.braveSearchApiKey),
    imageGeneration: Boolean(env.geminiApiKey || env.openaiApiKey),
  };
}
