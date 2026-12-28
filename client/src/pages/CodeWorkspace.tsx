import React, { useState } from 'react';
import { Code2, Copy, Download, Play, Sparkles, Wand2 } from 'lucide-react';
import { sendAiMessage } from '../lib/api';
import type { ModelDef } from '../types';
import { MarkdownMessage } from '../components/MarkdownMessage';

const STARTER_HTML = `<!DOCTYPE html>
<html>
<head>
<style>
  body { font-family: system-ui; background: #0f172a; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; margin: 0; }
  .card { background: linear-gradient(135deg, #3b82f6, #8b5cf6); padding: 28px 36px; border-radius: 20px; text-align: center; box-shadow: 0 20px 40px rgba(99,102,241,0.35); }
</style>
</head>
<body>
  <div class="card">
    <h1>Hello from NOVA AI</h1>
    <p>Safe sandboxed live preview</p>
  </div>
</body>
</html>`;

interface Props {
  activeModel: ModelDef;
  language: string;
}

export const CodeWorkspace: React.FC<Props> = ({ activeModel, language }) => {
  const [lang, setLang] = useState<'html' | 'javascript' | 'css' | 'python' | 'react'>('html');
  const [code, setCode] = useState(STARTER_HTML);
  const [prompt, setPrompt] = useState('');
  const [aiOutput, setAiOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  const runAction = async (instruction: string) => {
    setLoading(true);
    setAiOutput('');
    const ac = new AbortController();
    try {
      await sendAiMessage({
        message: `${instruction}\n\nTarget language: ${lang}\n\`\`\`${lang}\n${code}\n\`\`\``,
        provider: activeModel.provider,
        model: activeModel.id,
        language,
        responseStyle: 'detailed',
        mode: 'code',
        webSearch: false,
        history: [],
        memories: [],
        attachments: [],
        signal: ac.signal,
        onDelta: (c) => setAiOutput((p) => p + c),
        onDone: () => {},
      });
    } catch (e: any) {
      setAiOutput(`⚠️ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const downloadCode = () => {
    const ext = lang === 'python' ? 'py' : lang === 'javascript' ? 'js' : lang === 'react' ? 'tsx' : lang;
    const blob = new Blob([code], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nova-code.${ext}`;
    a.click();
  };

  const previewDoc =
    lang === 'html'
      ? code
      : lang === 'css'
        ? `<style>${code}</style><div class="preview">CSS Preview</div>`
        : `<pre style="font-family:monospace;padding:16px;background:#0b0f1e;color:#e2e8f0;margin:0;white-space:pre-wrap;">Preview runs HTML/CSS in a sandboxed iframe. Click "Explain" or "Debug" for ${lang.toUpperCase()} analysis (never executes untrusted code on server).</pre>`;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><Code2 className="w-5 h-5 text-indigo-400" /> AI Coding Assistant</h1>
          <p className="text-xs text-slate-400">Generate, explain, debug, format, copy, download & preview safely in a sandboxed iframe.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={lang} onChange={(e) => setLang(e.target.value as any)} className="px-3 py-1.5 rounded-lg bg-[#171c34] border border-white/10 text-xs">
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="javascript">JavaScript</option>
            <option value="react">React (TSX)</option>
            <option value="python">Python</option>
          </select>
          <button onClick={() => navigator.clipboard?.writeText(code)} className="px-3 py-1.5 rounded-lg border border-white/15 text-xs flex items-center gap-1 hover:bg-white/5"><Copy className="w-3.5 h-3.5" /> Copy</button>
          <button onClick={downloadCode} className="px-3 py-1.5 rounded-lg border border-white/15 text-xs flex items-center gap-1 hover:bg-white/5"><Download className="w-3.5 h-3.5" /> Download</button>
          <button onClick={() => setShowPreview((p) => !p)} className="px-3 py-1.5 rounded-lg nova-gradient-bg text-white text-xs flex items-center gap-1"><Play className="w-3.5 h-3.5" /> Preview</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Describe code to generate or improve..." className="flex-1 min-w-[220px] px-4 py-2 rounded-xl bg-[#171c34] border border-white/10 text-sm outline-none focus:border-indigo-400" />
        <button disabled={loading || !prompt.trim()} onClick={() => runAction(`Generate complete ${lang} code for: ${prompt}`)} className="px-4 py-2 rounded-xl nova-gradient-bg text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50"><Sparkles className="w-3.5 h-3.5" /> Generate</button>
        <button disabled={loading} onClick={() => runAction('Explain this code clearly step by step.')} className="px-3 py-2 rounded-xl bg-[#171c34] border border-white/10 text-xs">Explain</button>
        <button disabled={loading} onClick={() => runAction('Debug this code, find errors or vulnerabilities, and suggest fixes.')} className="px-3 py-2 rounded-xl bg-[#171c34] border border-white/10 text-xs">Debug</button>
        <button disabled={loading} onClick={() => runAction('Refactor, improve performance, and format this code cleanly.')} className="px-3 py-2 rounded-xl bg-[#171c34] border border-white/10 text-xs flex items-center gap-1"><Wand2 className="w-3.5 h-3.5" /> Format & Improve</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} className="w-full h-80 p-4 rounded-2xl bg-[#0b0f1e] border border-white/10 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-indigo-400" />
        {showPreview && (
          <iframe
            title="NOVA Safe Code Preview"
            sandbox="allow-scripts"
            srcDoc={previewDoc}
            className="w-full h-80 rounded-2xl border border-white/10 bg-white"
          />
        )}
      </div>

      {aiOutput && (
        <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 text-sm">
          <h3 className="text-xs uppercase tracking-wide text-indigo-300 font-semibold mb-2">AI Assistant Output</h3>
          <MarkdownMessage content={aiOutput} />
        </div>
      )}
    </div>
  );
};
