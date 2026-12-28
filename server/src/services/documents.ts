import path from 'node:path';
import mammoth from 'mammoth';
import { sanitizeFilename, verifyMagicBytes } from '../middleware/upload.js';
import { env } from '../config/env.js';

export async function parseDocument(file: Express.Multer.File) {
  const name = sanitizeFilename(file.originalname);
  const ext = path.extname(name).toLowerCase();
  const mime =
    ext === '.pdf' ? 'application/pdf' :
    ext === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' :
    ext === '.csv' ? 'text/csv' : 'text/plain';

  if (!verifyMagicBytes(file.buffer, mime)) {
    throw Object.assign(new Error('File contents do not match extension. Upload rejected.'), { status: 400 });
  }

  let text = '';
  if (ext === '.txt' || ext === '.csv') {
    text = file.buffer.toString('utf8').replace(/\0/g, '').trim();
  } else if (ext === '.docx') {
    const res = await mammoth.extractRawText({ buffer: file.buffer });
    text = String(res.value || '').trim();
  } else if (ext === '.pdf') {
    try {
      const mod: any = await import('pdf-parse/lib/pdf-parse.js');
      const pdfParse = mod.default || mod;
      const parsed = await pdfParse(file.buffer);
      text = String(parsed.text || '').trim();
    } catch {
      text = '';
    }
  } else {
    throw Object.assign(new Error('Unsupported document type. Use PDF, TXT, DOCX, or CSV.'), { status: 400 });
  }

  return {
    name,
    ext,
    mimeType: mime,
    size: file.size,
    wordCount: text ? text.split(/\s+/).length : 0,
    textContent: text.slice(0, 100000),
    preview: text.slice(0, 500),
    kind: (ext === '.pdf' && text.length < 40 ? 'pdf' : 'text') as 'pdf' | 'text',
    base64Data: ext === '.pdf' && file.buffer.length <= 6 * 1024 * 1024 ? file.buffer.toString('base64') : undefined,
  };
}

export async function searchExternalWeb(query: string) {
  const q = String(query || '').trim().slice(0, 300);
  if (!q) return { results: [], provider: 'none' };

  if (env.tavilyApiKey) {
    const r = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: env.tavilyApiKey, query: q, max_results: 5 }),
    });
    if (r.ok) {
      const d: any = await r.json();
      return {
        provider: 'tavily',
        results: (d.results || []).map((x: any) => ({ title: x.title || x.url, url: x.url, snippet: String(x.content || '').slice(0, 300) })),
      };
    }
  }

  if (env.braveSearchApiKey) {
    const url = new URL('https://api.search.brave.com/res/v1/web/search');
    url.searchParams.set('q', q);
    url.searchParams.set('count', '5');
    const r = await fetch(url, { headers: { Accept: 'application/json', 'X-Subscription-Token': env.braveSearchApiKey } });
    if (r.ok) {
      const d: any = await r.json();
      return {
        provider: 'brave',
        results: (d.web?.results || []).map((x: any) => ({ title: x.title || x.url, url: x.url, snippet: String(x.description || '').slice(0, 300) })),
      };
    }
  }

  return { results: [], provider: env.geminiApiKey ? 'gemini_grounding' : 'unavailable' };
}
