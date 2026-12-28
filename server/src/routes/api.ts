import { Router } from 'express';
import { z } from 'zod';
import { env, getProviderStatus } from '../config/env.js';
import { getModelsRegistry, SUPPORTED_LANGUAGES, type ProviderId } from '../config/models.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { aiLimiter, requireAdmin, requireAuth } from '../middleware/auth.js';
import { docUpload, handleUploadError, imgUpload, sanitizeFilename, verifyMagicBytes } from '../middleware/upload.js';
import { buildSystemPrompt, generateImage, streamWithFallback } from '../services/ai.js';
import { parseDocument, searchExternalWeb } from '../services/documents.js';

export const apiRouter = Router();

// Public safe status & model registry (never exposes API keys)
apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'NOVA AI',
    version: '1.0.0',
    uptimeSec: Math.round(process.uptime()),
    providers: getProviderStatus(),
  });
});

apiRouter.get('/config', (_req, res) => {
  res.json({
    appName: 'NOVA AI',
    version: '1.0.0',
    providers: getProviderStatus(),
    models: getModelsRegistry(),
    languages: SUPPORTED_LANGUAGES,
    supabasePublic: env.supabaseUrl && env.supabaseAnonKey
      ? { url: env.supabaseUrl, anonKey: env.supabaseAnonKey }
      : null,
    limits: {
      maxFileSizeMb: env.maxFileSizeMb,
      maxImageSizeMb: env.maxImageSizeMb,
    },
  });
});

// Streaming chat endpoint (supports Gemini, OpenAI, Anthropic, Custom + fallback + web search + docs + images)
const chatSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z.string().max(32000).default(''),
  provider: z.enum(['gemini', 'openai', 'anthropic', 'custom']).optional(),
  model: z.string().max(120).optional(),
  language: z.string().regex(/^[a-zA-Z0-9-]{2,20}$/).optional(),
  responseStyle: z.enum(['concise', 'balanced', 'detailed']).optional(),
  mode: z.enum(['chat', 'code']).optional(),
  webSearch: z.boolean().optional(),
  history: z.array(z.object({ role: z.enum(['user', 'assistant', 'system']), content: z.string() })).max(30).optional(),
  memories: z.array(z.string().max(2000)).max(20).optional(),
  attachments: z.array(z.object({
    kind: z.enum(['image', 'pdf', 'text']),
    name: z.string().max(150).optional(),
    mimeType: z.string().max(120).optional(),
    base64Data: z.string().max(12 * 1024 * 1024).optional(),
    textContent: z.string().max(100000).optional(),
  })).max(5).optional(),
});

apiRouter.post('/chat/stream', requireAuth, aiLimiter, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid chat payload.' });
  const input = parsed.data;
  if (!input.message.trim() && !(input.attachments || []).length) {
    return res.status(400).json({ error: 'Message or attachment is required.' });
  }

  const provider = (input.provider || env.defaultProvider || 'gemini') as ProviderId;
  const models = getModelsRegistry();
  const modelDef = models.find((m) => m.id === input.model && m.type === 'chat') ||
    models.find((m) => m.provider === provider && m.type === 'chat' && m.available) ||
    models.find((m) => m.type === 'chat' && m.available);

  if (!modelDef || !modelDef.available) {
    return res.status(503).json({
      error: modelDef?.unavailableReason || 'No AI provider API key is configured on the server.',
      code: 'PROVIDER_UNAVAILABLE',
    });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const abort = new AbortController();
  res.on('close', () => { if (!res.writableEnded) abort.abort(); });

  const emit = (event: string, data: any) => {
    if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    let extCitations: any[] = [];
    let searchContext = '';
    if (input.webSearch && modelDef.provider !== 'gemini') {
      const s = await searchExternalWeb(input.message);
      extCitations = s.results;
      searchContext = extCitations.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${r.snippet}`).join('\n\n');
    }

    const systemPrompt = buildSystemPrompt({
      language: input.language || 'auto',
      responseStyle: input.responseStyle || 'balanced',
      memories: input.memories || [],
      webSearch: Boolean(input.webSearch),
      externalSearchContext: searchContext,
      mode: input.mode || 'chat',
    });

    let fullText = '';
    let finalCitations: any[] = [];
    let usedTokens = 0;

    for await (const ev of streamWithFallback({
      provider: modelDef.provider,
      model: modelDef.id,
      systemPrompt,
      history: input.history || [],
      userText: input.message,
      attachments: input.attachments || [],
      webSearch: Boolean(input.webSearch),
      signal: abort.signal,
    })) {
      if (abort.signal.aborted) break;
      if (ev.type === 'text') {
        fullText += ev.text;
        emit('delta', { text: ev.text });
      } else if (ev.type === 'search') {
        emit('search', { queries: ev.queries });
      } else if (ev.type === 'done') {
        finalCitations = [...extCitations, ...ev.citations];
        usedTokens = ev.tokens;
      }
    }

    const sb = getSupabaseAdmin();
    if (sb && req.user) {
      await sb.from('usage_logs').insert({
        user_id: req.user.id,
        event_type: input.mode === 'code' ? 'code' : input.webSearch ? 'search' : 'chat',
        provider: modelDef.provider,
        model: modelDef.id,
        tokens_used: usedTokens,
        status: 'ok',
      });
      if (input.conversationId && fullText.trim()) {
        await sb.from('messages').insert({
          conversation_id: input.conversationId,
          user_id: req.user.id,
          role: 'assistant',
          content: fullText,
          provider: modelDef.provider,
          model: modelDef.id,
          citations: finalCitations,
          tokens_used: usedTokens,
        });
      }
    }

    emit('done', { provider: modelDef.provider, model: modelDef.id, citations: finalCitations, tokens: usedTokens });
    res.end();
  } catch (err: any) {
    emit('error', { error: err?.message || 'AI request failed.' });
    res.end();
  }
});

// Real image generation
apiRouter.post('/images/generate', requireAuth, aiLimiter, async (req, res) => {
  const schema = z.object({
    prompt: z.string().min(3).max(2000),
    model: z.string().max(100).optional(),
    aspectRatio: z.enum(['1:1', '16:9', '9:16', '4:3', '3:4']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Prompt must be 3–2000 characters.' });

  try {
    const img = await generateImage(parsed.data);
    const dataUrl = `data:${img.mimeType};base64,${img.base64}`;
    const sb = getSupabaseAdmin();
    if (sb && req.user) {
      await sb.from('generated_images').insert({
        user_id: req.user.id,
        prompt: parsed.data.prompt,
        provider: img.provider,
        model: img.model,
        aspect_ratio: parsed.data.aspectRatio || '1:1',
        image_url: '',
      });
      await sb.from('usage_logs').insert({
        user_id: req.user.id,
        event_type: 'image',
        provider: img.provider,
        model: img.model,
        status: 'ok',
      });
    }
    res.status(201).json({ image: { prompt: parsed.data.prompt, dataUrl, model: img.model, provider: img.provider } });
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Image generation failed.' });
  }
});

// Document parsing (PDF, TXT, DOCX, CSV)
apiRouter.post('/documents/parse', requireAuth, docUpload.single('file'), handleUploadError, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  try {
    const doc = await parseDocument(req.file);
    res.json({ document: doc });
  } catch (err: any) {
    res.status(err.status || 400).json({ error: err.message || 'Document processing failed.' });
  }
});

// Image upload validation
apiRouter.post('/images/validate', requireAuth, imgUpload.single('file'), handleUploadError, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image uploaded.' });
  if (!verifyMagicBytes(req.file.buffer, req.file.mimetype)) {
    return res.status(400).json({ error: 'Invalid image content.' });
  }
  res.json({
    image: {
      kind: 'image',
      name: sanitizeFilename(req.file.originalname),
      mimeType: req.file.mimetype,
      base64Data: req.file.buffer.toString('base64'),
    },
  });
});

// Web search proxy
apiRouter.get('/search', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Missing query parameter q.' });
  const out = await searchExternalWeb(q);
  res.json(out);
});

// Cascading account deletion
apiRouter.delete('/account', requireAuth, async (req, res) => {
  const sb = getSupabaseAdmin();
  if (!sb || !req.user) return res.status(503).json({ error: 'Database not configured.' });
  const { error } = await sb.auth.admin.deleteUser(req.user.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ deleted: true });
});

// Protected Admin Dashboard API (server-side admin_roles / ADMIN_EMAILS only)
apiRouter.get('/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  const sb = getSupabaseAdmin();
  if (!sb) return res.status(503).json({ error: 'Supabase not configured.' });

  const [usersRes, convsRes, logsRes, errRes] = await Promise.all([
    sb.from('users').select('id,email,status,created_at').order('created_at', { ascending: false }).limit(100),
    sb.from('conversations').select('id', { count: 'exact', head: true }),
    sb.from('usage_logs').select('id,event_type,provider,model,tokens_used,status,created_at').order('created_at', { ascending: false }).limit(100),
    sb.from('usage_logs').select('id,event_type,error_message,created_at').eq('status', 'error').order('created_at', { ascending: false }).limit(50),
  ]);

  res.json({
    users: usersRes.data || [],
    totalConversations: convsRes.count || 0,
    recentLogs: logsRes.data || [],
    errorLogs: errRes.data || [],
    providers: getProviderStatus(),
    models: getModelsRegistry(),
    health: { ok: true, uptimeSec: Math.round(process.uptime()), memoryMb: Math.round(process.memoryUsage().rss / 1048576) },
  });
});
