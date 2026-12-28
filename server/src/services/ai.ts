import { GoogleGenAI } from '@google/genai';
import { env, getProviderStatus } from '../config/env.js';
import type { ProviderId } from '../config/models.js';

export interface ChatAttachment {
  kind: 'image' | 'pdf' | 'text';
  name?: string;
  mimeType?: string;
  base64Data?: string;
  textContent?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface Citation {
  title: string;
  url: string;
  snippet?: string;
}

export type StreamEvent =
  | { type: 'text'; text: string }
  | { type: 'search'; queries: string[] }
  | { type: 'done'; provider: ProviderId; model: string; tokens: number; citations: Citation[] };

let geminiClient: GoogleGenAI | null = null;

function getGemini(): GoogleGenAI {
  if (!env.geminiApiKey) throw Object.assign(new Error('GEMINI_API_KEY is not configured.'), { status: 503 });
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: env.geminiApiKey,
      httpOptions: { apiVersion: env.geminiApiVersion || 'v1beta', timeout: 180_000 },
    });
  }
  return geminiClient;
}

export function buildSystemPrompt({
  language = 'auto',
  responseStyle = 'balanced',
  memories = [],
  webSearch = false,
  externalSearchContext = '',
  mode = 'chat',
}: {
  language?: string;
  responseStyle?: string;
  memories?: string[];
  webSearch?: boolean;
  externalSearchContext?: string;
  mode?: 'chat' | 'code';
}) {
  const langRules: Record<string, string> = {
    auto: 'Detect the user language automatically (English, Hindi, Hinglish, Assamese, Bengali, Tamil, Telugu, Spanish, French, Arabic, etc.) and reply naturally in that same language.',
    en: 'Reply in clear, natural English.',
    hi: 'Reply in natural Hindi (हिन्दी, Devanagari script).',
    hinglish: 'Reply in friendly, natural Hinglish (Hindi written in Roman/Latin script mixed naturally with English).',
    as: 'Reply in natural Assamese (অসমীয়া script).',
  };

  const parts = [
    mode === 'code'
      ? 'You are NOVA AI, a senior full-stack software engineer and coding assistant. Provide clean, secure, formatted code with language-tagged Markdown blocks, clear explanations, debugging notes, and edge cases.'
      : 'You are NOVA AI, an intelligent, original, accurate personal AI assistant. Use clear Markdown, tables, fenced code blocks, and LaTeX math ($...$ or $$...$$) where helpful.',
    langRules[language] || `Primary language: ${language}. Match the user if they switch languages.`,
    `Response style: ${responseStyle}.`,
    `UTC Date: ${new Date().toISOString().slice(0, 10)}.`,
  ];

  if (memories.length) {
    parts.push(`User-approved preferences:\n${memories.slice(0, 20).map((m) => `- ${m}`).join('\n')}`);
  }
  if (webSearch) {
    parts.push('Live web search is enabled. Clearly separate verified sourced facts from your general explanation and cite clickable source links.');
  }
  if (externalSearchContext) {
    parts.push(`Verified web search snippets:\n${externalSearchContext}`);
  }
  return parts.join('\n\n');
}

async function* streamGemini(opts: {
  model: string;
  systemPrompt: string;
  history: ChatMessage[];
  userText: string;
  attachments: ChatAttachment[];
  webSearch: boolean;
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  const ai = getGemini();
  const inputParts: any[] = [];

  if (opts.history.length) {
    const transcript = opts.history
      .slice(-20)
      .map((m) => `[${m.role.toUpperCase()}]: ${m.content}`)
      .join('\n\n');
    inputParts.push({ type: 'text', text: `Previous conversation:\n${transcript}\n\n---\nLatest request:` });
  }

  for (const att of opts.attachments) {
    if (att.kind === 'image' && att.base64Data && att.mimeType) {
      inputParts.push({ type: 'image', data: att.base64Data, mime_type: att.mimeType });
    } else if (att.kind === 'pdf' && att.base64Data) {
      inputParts.push({ type: 'document', data: att.base64Data, mime_type: 'application/pdf' });
    } else if (att.kind === 'text' && att.textContent) {
      inputParts.push({ type: 'text', text: `Attached file (${att.name || 'document'}):\n"""\n${att.textContent.slice(0, 60000)}\n"""` });
    }
  }

  inputParts.push({ type: 'text', text: opts.userText || 'Analyze the attached file(s).' });

  const req: any = {
    model: opts.model || 'gemini-helium',
    input: inputParts,
    system_instruction: opts.systemPrompt,
    stream: true,
    store: false,
  };
  if (opts.webSearch) req.tools = [{ type: 'google_search' }];

  const stream = await ai.interactions.create(req, opts.signal ? { signal: opts.signal } : undefined);
  const citations: Citation[] = [];
  const seen = new Set<string>();
  let tokens = 0;

  const pushCit = (url?: string, title?: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    let safeTitle = title || url;
    try { if (!title) safeTitle = new URL(url).hostname; } catch {}
    citations.push({ url, title: safeTitle });
  };

  for await (const ev of stream as any) {
    if (opts.signal?.aborted) break;
    if (ev.event_type === 'step.delta') {
      const d = ev.delta;
      if (d?.type === 'text' && d.text) yield { type: 'text', text: d.text };
      else if (d?.type === 'google_search_call' && Array.isArray(d.arguments?.queries)) {
        yield { type: 'search', queries: d.arguments.queries };
      } else if (d?.type === 'google_search_result' && Array.isArray(d.result)) {
        d.result.forEach((r: any) => pushCit(r.url, r.title));
      }
    } else if (ev.event_type === 'step.stop' && Array.isArray(ev.step?.content)) {
      for (const item of ev.step.content) {
        if (Array.isArray(item.annotations)) {
          item.annotations.forEach((a: any) => { if (a.type === 'url_citation') pushCit(a.url, a.title); });
        }
      }
    } else if (ev.event_type === 'interaction.completed') {
      tokens = Number(ev.interaction?.usage?.total_tokens || 0);
    }
  }
  yield { type: 'done', provider: 'gemini', model: req.model, tokens, citations };
}

async function* streamOpenAICompat(opts: {
  provider: 'openai' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: ChatMessage[];
  userText: string;
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  if (!opts.apiKey || !opts.baseUrl) {
    throw Object.assign(new Error(`${opts.provider.toUpperCase()} API credentials are not configured.`), { status: 503 });
  }
  const messages = [
    { role: 'system', content: opts.systemPrompt },
    ...opts.history.slice(-20).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
    { role: 'user', content: opts.userText },
  ];
  const resp = await fetch(`${opts.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: opts.model, messages, stream: true }),
    signal: opts.signal,
  });
  if (!resp.ok || !resp.body) {
    throw Object.assign(new Error(`${opts.provider} error (${resp.status})`), { status: resp.status || 502 });
  }
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let chars = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const p = t.slice(5).trim();
      if (p === '[DONE]') continue;
      try {
        const delta = JSON.parse(p)?.choices?.[0]?.delta?.content;
        if (delta) { chars += delta.length; yield { type: 'text', text: delta }; }
      } catch {}
    }
  }
  yield { type: 'done', provider: opts.provider, model: opts.model, tokens: Math.ceil((opts.userText.length + chars) / 4), citations: [] };
}

async function* streamAnthropic(opts: {
  model: string;
  systemPrompt: string;
  history: ChatMessage[];
  userText: string;
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  if (!env.anthropicApiKey) {
    throw Object.assign(new Error('ANTHROPIC_API_KEY is not configured.'), { status: 503 });
  }
  const messages = [
    ...opts.history.slice(-20).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
    { role: 'user', content: opts.userText },
  ];
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.anthropicApiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: opts.model || 'claude-3-7-sonnet-latest', max_tokens: 4096, system: opts.systemPrompt, messages, stream: true }),
    signal: opts.signal,
  });
  if (!resp.ok || !resp.body) {
    throw Object.assign(new Error(`Anthropic error (${resp.status})`), { status: resp.status || 502 });
  }
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let chars = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      try {
        const j = JSON.parse(t.slice(5).trim());
        if (j?.type === 'content_block_delta' && j?.delta?.text) {
          chars += j.delta.text.length;
          yield { type: 'text', text: j.delta.text };
        }
      } catch {}
    }
  }
  yield { type: 'done', provider: 'anthropic', model: opts.model, tokens: Math.ceil((opts.userText.length + chars) / 4), citations: [] };
}

export async function* streamWithFallback(opts: {
  provider: ProviderId;
  model: string;
  systemPrompt: string;
  history: ChatMessage[];
  userText: string;
  attachments: ChatAttachment[];
  webSearch: boolean;
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  const tryProvider = async function* (p: ProviderId, m: string): AsyncGenerator<StreamEvent> {
    if (p === 'gemini') yield* streamGemini({ ...opts, model: m });
    else if (p === 'openai') yield* streamOpenAICompat({ ...opts, provider: 'openai', baseUrl: env.openaiBaseUrl, apiKey: env.openaiApiKey, model: m || 'gpt-4o-mini' });
    else if (p === 'custom') yield* streamOpenAICompat({ ...opts, provider: 'custom', baseUrl: env.customAiBaseUrl, apiKey: env.customAiApiKey, model: m || env.customAiDefaultModel });
    else yield* streamAnthropic({ ...opts, model: m || 'claude-3-7-sonnet-latest' });
  };

  try {
    yield* tryProvider(opts.provider, opts.model);
  } catch (err) {
    const status = getProviderStatus();
    const fb = env.fallbackProvider as ProviderId;
    if (fb && fb !== opts.provider && status[fb]) {
      const fallbackModel =
        fb === 'gemini' ? 'gemini-helium' : fb === 'openai' ? 'gpt-4o-mini' : fb === 'anthropic' ? 'claude-3-7-sonnet-latest' : env.customAiDefaultModel;
      yield* tryProvider(fb, fallbackModel);
      return;
    }
    throw err;
  }
}

export async function generateImage({ prompt, model, aspectRatio = '1:1' }: { prompt: string; model?: string; aspectRatio?: string }) {
  const status = getProviderStatus();
  if (model === 'gpt-image-1' && status.openai) {
    const size = aspectRatio === '16:9' ? '1536x1024' : aspectRatio === '9:16' ? '1024x1536' : '1024x1024';
    const resp = await fetch(`${env.openaiBaseUrl}/images/generations`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.openaiApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-image-1', prompt, size, n: 1 }),
    });
    const data: any = await resp.json();
    if (!resp.ok || !data?.data?.[0]?.b64_json) {
      throw Object.assign(new Error(data?.error?.message || 'OpenAI image generation failed.'), { status: 502 });
    }
    return { base64: data.data[0].b64_json, mimeType: 'image/png', provider: 'openai', model: 'gpt-image-1' };
  }

  const ai = getGemini();
  const chosenModel = model || env.defaultImageModel || 'gemini-nano-banana-2.1';
  const res = await ai.interactions.create({
    model: chosenModel,
    input: prompt,
    response_modalities: ['text', 'image'],
    response_format: { type: 'image', aspect_ratio: aspectRatio as any, image_size: '1K', mime_type: 'image/png' },
    store: false,
  });
  if (!res.output_image?.data) {
    throw Object.assign(new Error('Image model did not return an image.'), { status: 502 });
  }
  return {
    base64: res.output_image.data,
    mimeType: res.output_image.mime_type || 'image/png',
    provider: 'gemini',
    model: chosenModel,
  };
}
