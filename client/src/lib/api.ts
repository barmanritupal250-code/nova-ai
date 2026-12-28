import type { Attachment, ChatMessage, Citation, ModelDef, ProviderId } from '../types';
import { getApiBase, getPersonalGeminiKey } from './storage';
import { getSupabase } from './supabase';

export const OFFLINE_MODELS: ModelDef[] = [
  { id: 'gemini-helium', name: 'Gemini Helium', provider: 'gemini', type: 'chat', description: 'Fast, efficient flagship model for chat, coding, vision & documents.', capabilities: ['chat', 'streaming', 'vision', 'documents', 'web_search', 'multilingual'], contextWindow: '1M', available: false, unavailableReason: 'Connect backend server or add your personal Gemini API key in Settings.' },
  { id: 'gemini-4-neon', name: 'Gemini 4 Neon', provider: 'gemini', type: 'chat', description: 'Frontier intelligence with fast end-to-end reasoning.', capabilities: ['chat', 'streaming', 'vision', 'web_search', 'multilingual'], contextWindow: '1M', available: false, unavailableReason: 'Connect backend server or add your personal Gemini API key in Settings.' },
  { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', provider: 'gemini', type: 'chat', description: 'Strongest reasoning model for architecture, proofs & audits.', capabilities: ['chat', 'streaming', 'vision', 'web_search', 'multilingual'], contextWindow: '1M', available: false, unavailableReason: 'Connect backend server or add your personal Gemini API key in Settings.' },
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', provider: 'gemini', type: 'chat', description: 'Ultra-fast lightweight model for quick tasks.', capabilities: ['chat', 'streaming', 'multilingual'], contextWindow: '1M', available: false, unavailableReason: 'Connect backend server or add your personal Gemini API key in Settings.' },
  { id: 'gpt-4o-mini', name: 'GPT-4o Mini', provider: 'openai', type: 'chat', description: 'Fast OpenAI model (requires server OPENAI_API_KEY).', capabilities: ['chat', 'streaming'], contextWindow: '128k', available: false, unavailableReason: 'Requires OPENAI_API_KEY on backend server.' },
  { id: 'claude-3-7-sonnet-latest', name: 'Claude 3.7 Sonnet', provider: 'anthropic', type: 'chat', description: 'Balanced Anthropic model (requires server ANTHROPIC_API_KEY).', capabilities: ['chat', 'streaming'], contextWindow: '200k', available: false, unavailableReason: 'Requires ANTHROPIC_API_KEY on backend server.' },
  { id: 'gemini-nano-banana-2.1', name: 'Nano Banana 2.1', provider: 'gemini', type: 'image', description: 'Real AI text-to-image generation.', capabilities: ['image_generation'], contextWindow: '131k', available: false, unavailableReason: 'Requires GEMINI_API_KEY.' },
];

export const LANGUAGES = [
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
  { code: 'es', name: 'Spanish (Español)' },
  { code: 'fr', name: 'French (Français)' },
  { code: 'de', name: 'German (Deutsch)' },
  { code: 'ar', name: 'Arabic (العربية)' },
  { code: 'ja', name: 'Japanese (日本語)' },
  { code: 'ko', name: 'Korean (한국어)' },
  { code: 'zh', name: 'Chinese (中文)' },
];

async function authHeaders(): Promise<Record<string, string>> {
  const sb = getSupabase();
  if (!sb) return {};
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

export async function fetchServerConfig(): Promise<{ models: ModelDef[]; connected: boolean }> {
  const base = getApiBase();
  const hasKey = Boolean(getPersonalGeminiKey());
  if (base || location.protocol.startsWith('http')) {
    try {
      const resp = await fetch(`${base}/api/config`);
      const ct = resp.headers.get('content-type') || '';
      if (resp.ok && ct.includes('application/json')) {
        const data = await resp.json();
        if (Array.isArray(data.models) && data.models.length) {
          return {
            connected: true,
            models: data.models.map((m: ModelDef) =>
              m.provider === 'gemini' && hasKey ? { ...m, available: true } : m
            ),
          };
        }
      }
    } catch {}
  }
  return {
    connected: false,
    models: OFFLINE_MODELS.map((m) =>
      m.provider === 'gemini' && hasKey ? { ...m, available: true, unavailableReason: undefined } : m
    ),
  };
}

export async function sendAiMessage({
  message,
  provider,
  model,
  language,
  responseStyle,
  mode,
  webSearch,
  history,
  memories,
  attachments,
  signal,
  onDelta,
  onDone,
}: {
  message: string;
  provider: ProviderId;
  model: string;
  language: string;
  responseStyle: string;
  mode: 'chat' | 'code';
  webSearch: boolean;
  history: ChatMessage[];
  memories: string[];
  attachments: Attachment[];
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
  onDone: (meta: { citations: Citation[]; model: string; provider: string }) => void;
}) {
  const base = getApiBase();
  const headers = await authHeaders();
  const personalKey = getPersonalGeminiKey();

  // 1. Prefer server-side backend API when connected & authenticated
  if (base && headers.Authorization) {
    const resp = await fetch(`${base}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        message,
        provider,
        model,
        language,
        responseStyle,
        mode,
        webSearch,
        history: history.slice(-18).map((m) => ({ role: m.role, content: m.content })),
        memories,
        attachments,
      }),
      signal,
    });
    if (!resp.ok || !resp.body) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || `Server error (${resp.status})`);
    }
    const reader = resp.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const blocks = buf.split('\n\n');
      buf = blocks.pop() || '';
      for (const blk of blocks) {
        const ev = blk.match(/^event:\s*(.+)$/m)?.[1]?.trim();
        const dataLine = blk.match(/^data:\s*(.+)$/m)?.[1]?.trim();
        if (!ev || !dataLine) continue;
        const parsed = JSON.parse(dataLine);
        if (ev === 'delta' && parsed.text) onDelta(parsed.text);
        else if (ev === 'done') onDone({ citations: parsed.citations || [], model: parsed.model || model, provider: parsed.provider || provider });
        else if (ev === 'error') throw new Error(parsed.error || 'AI stream error');
      }
    }
    return;
  }

  // 2. Direct on-device BYOK Gemini mode (ONLY using the user's own key saved locally on their phone!)
  if (personalKey) {
    const sysLines = [
      mode === 'code'
        ? 'You are NOVA AI, an expert coding assistant. Return clean, secure, formatted code in fenced Markdown blocks with brief explanations.'
        : 'You are NOVA AI, an intelligent personal AI assistant. Format responses cleanly with Markdown, tables, code blocks, and math ($...$) when helpful.',
      language === 'auto'
        ? 'Detect the user language automatically (English, Hindi, Hinglish, Assamese, etc.) and respond in that same language.'
        : language === 'hinglish'
          ? 'Reply in natural Hinglish (Hindi in Roman script mixed naturally with English).'
          : `Reply in ${language}.`,
      `Response style: ${responseStyle}.`,
    ];
    if (memories.length) sysLines.push(`User preferences:\n${memories.map((m) => `- ${m}`).join('\n')}`);
    if (webSearch) sysLines.push('Web search is enabled. Clearly distinguish sourced web facts from model explanations.');

    const inputParts: any[] = [];
    if (history.length) {
      const transcript = history.slice(-14).map((m) => `[${m.role.toUpperCase()}]: ${m.content}`).join('\n\n');
      inputParts.push({ type: 'text', text: `Conversation history:\n${transcript}\n\n---\nLatest message:` });
    }
    for (const a of attachments) {
      if (a.kind === 'image' && a.base64Data) inputParts.push({ type: 'image', data: a.base64Data, mime_type: a.mimeType });
      else if (a.kind === 'pdf' && a.base64Data) inputParts.push({ type: 'document', data: a.base64Data, mime_type: 'application/pdf' });
      else if (a.kind === 'text' && a.textContent) inputParts.push({ type: 'text', text: `Document (${a.name}):\n${a.textContent.slice(0, 50000)}` });
    }
    inputParts.push({ type: 'text', text: message || 'Analyze attached files.' });

    const body: any = {
      model: provider === 'gemini' ? model : 'gemini-helium',
      input: inputParts,
      system_instruction: sysLines.join('\n\n'),
      stream: false,
      store: false,
    };
    if (webSearch) body.tools = [{ type: 'google_search' }];

    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': personalKey },
      body: JSON.stringify(body),
      signal,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data?.error?.message || `Gemini API error (${resp.status}). Check your key in Settings.`);

    let text = data.output_text || '';
    const citations: Citation[] = [];
    for (const st of data.steps || []) {
      if (st.type === 'model_output') {
        for (const c of st.content || []) {
          if (c.type === 'text' && !data.output_text) text += c.text || '';
          for (const ann of c.annotations || []) {
            if (ann.type === 'url_citation' && ann.url) citations.push({ url: ann.url, title: ann.title || ann.url });
          }
        }
      }
    }
    onDelta(text || 'No response returned.');
    onDone({ citations, model: body.model, provider: 'gemini' });
    return;
  }

  throw new Error('No AI provider connected yet. Open Settings → AI Models & Connection to enter your HTTPS backend URL or your own personal Gemini API key, then tap Apply Connection.');
}

export async function generateAiImage({
  prompt,
  model,
  aspectRatio,
}: {
  prompt: string;
  model: string;
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
}): Promise<{ dataUrl: string; model: string; provider: string }> {
  const base = getApiBase();
  const headers = await authHeaders();
  const personalKey = getPersonalGeminiKey();

  if (base && headers.Authorization) {
    const resp = await fetch(`${base}/api/images/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ prompt, model, aspectRatio }),
    });
    const d = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(d.error || 'Image generation failed.');
    return d.image;
  }

  if (personalKey) {
    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': personalKey },
      body: JSON.stringify({
        model: model || 'gemini-nano-banana-2.1',
        input: prompt,
        response_modalities: ['text', 'image'],
        response_format: { type: 'image', aspect_ratio: aspectRatio, image_size: '1K', mime_type: 'image/png' },
        store: false,
      }),
    });
    const d = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(d?.error?.message || 'Image generation failed.');
    let imgData = d.output_image?.data;
    let imgMime = d.output_image?.mime_type || 'image/png';
    if (!imgData) {
      for (const st of d.steps || []) {
        for (const c of st.content || []) {
          if (c.type === 'image' && c.data) { imgData = c.data; imgMime = c.mime_type || 'image/png'; }
        }
      }
    }
    if (!imgData) throw new Error('Model did not return an image.');
    return { dataUrl: `data:${imgMime};base64,${imgData}`, model: model || 'gemini-nano-banana-2.1', provider: 'gemini' };
  }

  throw new Error('Connect a backend server or save your own personal Gemini API key in Settings to generate real AI images.');
}

export async function parseLocalFile(file: File): Promise<Attachment> {
  const maxBytes = 10 * 1024 * 1024;
  if (file.size > maxBytes) throw new Error('File exceeds 10 MB limit.');
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (file.type.startsWith('image/')) {
    const b64 = await fileToBase64(file);
    return { kind: 'image', name: file.name, mimeType: file.type, size: file.size, base64Data: b64 };
  }
  if (ext === 'txt' || ext === 'csv') {
    const text = await file.text();
    return { kind: 'text', name: file.name, mimeType: ext === 'csv' ? 'text/csv' : 'text/plain', size: file.size, textContent: text.slice(0, 100000) };
  }
  if (ext === 'pdf' || ext === 'docx') {
    const base = getApiBase();
    const headers = await authHeaders();
    if (base && headers.Authorization) {
      const fd = new FormData();
      fd.append('file', file);
      const r = await fetch(`${base}/api/documents/parse`, { method: 'POST', headers, body: fd });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.document) return d.document;
    }
    if (ext === 'pdf') {
      const b64 = await fileToBase64(file);
      return { kind: 'pdf', name: file.name, mimeType: 'application/pdf', size: file.size, base64Data: b64 };
    }
    throw new Error('Connect the NOVA AI backend server to extract text from DOCX files.');
  }
  throw new Error('Unsupported file type. Allowed: PDF, TXT, DOCX, CSV, PNG, JPEG, WEBP.');
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}
