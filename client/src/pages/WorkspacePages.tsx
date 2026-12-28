import React, { useEffect, useState } from 'react';
import {
  Archive, Brain, Download, FileText, Image as ImageIcon, LogOut, RefreshCw, Shield,
  Trash2, Upload, User, Volume2,
} from 'lucide-react';
import type { Attachment, Conversation, GeneratedImageItem, MemoryItem, ModelDef, UserAccount, UserSettings } from '../types';
import { generateAiImage, LANGUAGES, parseLocalFile } from '../lib/api';
import { getApiBase, getPersonalGeminiKey, setApiBase, setPersonalGeminiKey } from '../lib/storage';
import { getVoices, speak, stopSpeak } from '../lib/voice';

// ---------------- IMAGE GENERATION ----------------
export const ImagesPage: React.FC<{
  images: GeneratedImageItem[];
  models: ModelDef[];
  onAdd: (img: GeneratedImageItem) => void;
  onDelete: (id: string) => void;
}> = ({ images, models, onAdd, onDelete }) => {
  const imgModels = models.filter((m) => m.type === 'image');
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState(imgModels[0]?.id || 'gemini-nano-banana-2.1');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '9:16' | '4:3' | '3:4'>('1:1');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const handleGen = async (p = prompt) => {
    if (p.trim().length < 3) return;
    setLoading(true);
    setErr('');
    try {
      const res = await generateAiImage({ prompt: p.trim(), model, aspectRatio });
      onAdd({
        id: `img_${Date.now()}`,
        prompt: p.trim(),
        model: res.model,
        provider: res.provider,
        aspectRatio,
        dataUrl: res.dataUrl,
        createdAt: new Date().toISOString(),
      });
    } catch (e: any) {
      setErr(e.message || 'Image generation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2"><ImageIcon className="w-5 h-5 text-purple-400" /> AI Image Generation</h1>
        <p className="text-xs text-slate-400">Real text-to-image generation via Gemini Nano Banana or OpenAI GPT Image 1.</p>
      </div>
      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 space-y-3">
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder="Describe the image you want to create..." className="w-full p-3 rounded-xl bg-[#0b0f1e] border border-white/10 text-sm outline-none focus:border-purple-400" />
        <div className="flex flex-wrap gap-2 items-center">
          <select value={model} onChange={(e) => setModel(e.target.value)} className="px-3 py-2 rounded-xl bg-[#171c34] border border-white/10 text-xs">
            {imgModels.map((m) => <option key={m.id} value={m.id}>{m.name} {m.available ? '✓' : '(Key needed)'}</option>)}
          </select>
          <select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as any)} className="px-3 py-2 rounded-xl bg-[#171c34] border border-white/10 text-xs">
            {['1:1', '16:9', '9:16', '4:3', '3:4'].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button disabled={loading || prompt.trim().length < 3} onClick={() => handleGen()} className="ml-auto px-5 py-2 rounded-full nova-gradient-bg text-white text-xs font-semibold disabled:opacity-50">
            {loading ? 'Generating...' : 'Generate Image'}
          </button>
        </div>
        {err && <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl">{err}</div>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {images.map((im) => (
          <div key={im.id} className="rounded-2xl overflow-hidden bg-[#13172b] border border-white/10">
            <img src={im.dataUrl} alt={im.prompt} className="w-full aspect-square object-cover bg-black" />
            <div className="p-3 space-y-2">
              <p className="text-xs text-slate-300 line-clamp-2">{im.prompt}</p>
              <div className="flex items-center gap-2">
                <a href={im.dataUrl} download={`nova-${im.id}.png`} className="px-2.5 py-1 rounded-lg bg-white/10 text-xs flex items-center gap-1 hover:bg-white/20"><Download className="w-3 h-3" /> Save</a>
                <button onClick={() => handleGen(im.prompt)} className="px-2.5 py-1 rounded-lg bg-white/10 text-xs flex items-center gap-1 hover:bg-white/20"><RefreshCw className="w-3 h-3" /> Retry</button>
                <button onClick={() => onDelete(im.id)} className="ml-auto p-1 text-rose-400 hover:bg-rose-500/10 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          </div>
        ))}
        {!images.length && <p className="text-sm text-slate-500">No generated images yet.</p>}
      </div>
    </div>
  );
};

// ---------------- DOCUMENT & FILE ANALYSIS ----------------
export const DocumentsPage: React.FC<{
  onAskWithDoc: (att: Attachment, prompt: string) => void;
}> = ({ onAskWithDoc }) => {
  const [docs, setDocs] = useState<Attachment[]>([]);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState('');
  const [question, setQuestion] = useState('');

  const handleFile = async (file?: File) => {
    if (!file) return;
    setErr('');
    setProgress(25);
    try {
      const parsed = await parseLocalFile(file);
      setProgress(100);
      setDocs((prev) => [parsed, ...prev]);
      setTimeout(() => setProgress(0), 600);
    } catch (e: any) {
      setProgress(0);
      setErr(e.message || 'Upload failed.');
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2"><FileText className="w-5 h-5 text-blue-400" /> Document & File Analysis</h1>
        <p className="text-xs text-slate-400">Upload PDF, TXT, DOCX, or CSV (max 10 MB) to summarize, extract insights, or ask questions.</p>
      </div>
      <label className="block rounded-2xl border-2 border-dashed border-indigo-400/35 bg-[#13172b]/60 p-10 text-center cursor-pointer hover:border-indigo-400 transition">
        <Upload className="w-8 h-8 mx-auto mb-2 text-indigo-400" />
        <p className="font-medium text-sm">Click to select a PDF, TXT, DOCX, or CSV file</p>
        <p className="text-xs text-slate-400 mt-1">Validated client- and server-side (max 10 MB)</p>
        <input type="file" accept=".pdf,.txt,.docx,.csv" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
      </label>
      {progress > 0 && (
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full nova-gradient-bg transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {err && <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl">{err}</div>}
      <div className="space-y-3">
        {docs.map((d, i) => (
          <div key={`${d.name}_${i}`} className="rounded-2xl bg-[#13172b] border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-sm">{d.name}</p>
                <p className="text-xs text-slate-400">{d.mimeType} • {Math.round((d.size || 0) / 1024)} KB</p>
              </div>
              <button onClick={() => setDocs((prev) => prev.filter((_, idx) => idx !== i))} className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg" title="Remove document"><Trash2 className="w-4 h-4" /></button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => onAskWithDoc(d, 'Summarize this document clearly with key headings and bullet points.')} className="px-3 py-1.5 rounded-full nova-gradient-bg text-white text-xs font-medium">Summarize</button>
              <button onClick={() => onAskWithDoc(d, 'Extract the most important facts, numbers, and takeaways from this file.')} className="px-3 py-1.5 rounded-full bg-white/10 text-xs">Extract Key Info</button>
              <button onClick={() => onAskWithDoc(d, 'Explain difficult concepts in this document in simple, easy-to-understand language.')} className="px-3 py-1.5 rounded-full bg-white/10 text-xs">Explain Simply</button>
            </div>
            <div className="flex gap-2">
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a question about this file..." className="flex-1 px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10 text-xs outline-none" />
              <button onClick={() => { if (question.trim()) onAskWithDoc(d, question.trim()); }} className="px-4 py-2 rounded-xl bg-indigo-500 text-white text-xs font-medium">Ask</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------- MEMORY SYSTEM ----------------
export const MemoryPage: React.FC<{
  memories: MemoryItem[];
  enabled: boolean;
  onToggle: (v: boolean) => void;
  onAdd: (content: string, category: MemoryItem['category']) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}> = ({ memories, enabled, onToggle, onAdd, onDelete, onClearAll }) => {
  const [text, setText] = useState('');
  const [cat, setCat] = useState<MemoryItem['category']>('preference');

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><Brain className="w-5 h-5 text-cyan-400" /> AI Memory</h1>
          <p className="text-xs text-slate-400">User-controlled preferences. Never store passwords or sensitive secrets here.</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs flex items-center gap-2 bg-[#13172b] px-3 py-1.5 rounded-full border border-white/10">
            <input type="checkbox" checked={enabled} onChange={(e) => onToggle(e.target.checked)} /> Memory {enabled ? 'On' : 'Off'}
          </label>
          <button onClick={onClearAll} className="px-3 py-1.5 rounded-full bg-rose-500/15 text-rose-300 text-xs border border-rose-500/30">Clear All</button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 flex flex-wrap gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g., I prefer answers in Hinglish with concise bullet points." className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10 text-sm outline-none" />
        <select value={cat} onChange={(e) => setCat(e.target.value as any)} className="px-3 py-2 rounded-xl bg-[#171c34] border border-white/10 text-xs">
          {['preference', 'language', 'style', 'work', 'learning', 'fact'].map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button onClick={() => { if (text.trim().length > 1) { onAdd(text.trim(), cat); setText(''); } }} className="px-4 py-2 rounded-xl nova-gradient-bg text-white text-xs font-semibold">Save</button>
      </div>

      <div className="space-y-2">
        {memories.map((m) => (
          <div key={m.id} className="rounded-xl bg-[#13172b] border border-white/10 p-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm">{m.content}</p>
              <span className="text-[11px] uppercase tracking-wide text-indigo-300">{m.category}</span>
            </div>
            <button onClick={() => onDelete(m.id)} className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        {!memories.length && <p className="text-sm text-slate-500">No saved memories yet.</p>}
      </div>
    </div>
  );
};

// ---------------- CHAT HISTORY ----------------
export const HistoryPage: React.FC<{
  conversations: Conversation[];
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
  onExport: (c: Conversation) => void;
}> = ({ conversations, onOpen, onRename, onArchive, onDelete, onDeleteAll, onExport }) => {
  const [search, setSearch] = useState('');
  const [showArch, setShowArch] = useState(false);

  const filtered = conversations.filter(
    (c) => c.archived === showArch && (!search.trim() || c.title.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold flex items-center gap-2"><Archive className="w-5 h-5 text-indigo-400" /> Chat History</h1>
        <button onClick={onDeleteAll} className="px-3 py-1.5 rounded-full bg-rose-500/15 text-rose-300 text-xs border border-rose-500/30">Delete All Conversations</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search history..." className="flex-1 px-3 py-2 rounded-xl bg-[#13172b] border border-white/10 text-sm outline-none" />
        <button onClick={() => setShowArch(false)} className={`px-4 py-2 rounded-xl text-xs ${!showArch ? 'nova-gradient-bg text-white' : 'bg-[#13172b] text-slate-300'}`}>Active</button>
        <button onClick={() => setShowArch(true)} className={`px-4 py-2 rounded-xl text-xs ${showArch ? 'nova-gradient-bg text-white' : 'bg-[#13172b] text-slate-300'}`}>Archived</button>
      </div>
      <div className="space-y-2">
        {filtered.map((c) => (
          <div key={c.id} className="rounded-xl bg-[#13172b] border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2">
            <button onClick={() => onOpen(c.id)} className="text-left flex-1 min-w-[180px]">
              <p className="font-medium text-sm truncate">{c.title}</p>
              <p className="text-[11px] text-slate-400">{c.messages.length} messages • {new Date(c.updatedAt).toLocaleDateString()}</p>
            </button>
            <div className="flex gap-1.5 flex-wrap">
              <button onClick={() => { const t = prompt('New title', c.title); if (t) onRename(c.id, t); }} className="px-2.5 py-1 rounded-lg bg-white/10 text-xs">Rename</button>
              <button onClick={() => onArchive(c.id, !c.archived)} className="px-2.5 py-1 rounded-lg bg-white/10 text-xs">{c.archived ? 'Restore' : 'Archive'}</button>
              <button onClick={() => onExport(c)} className="px-2.5 py-1 rounded-lg bg-white/10 text-xs">Export</button>
              <button onClick={() => onDelete(c.id)} className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-xs">Delete</button>
            </div>
          </div>
        ))}
        {!filtered.length && <p className="text-sm text-slate-500">No conversations here.</p>}
      </div>
    </div>
  );
};

// ---------------- PROFILE ----------------
export const ProfilePage: React.FC<{
  user: UserAccount;
  usage: { requests: number; tokens: number; images: number };
  onUpdateName: (name: string) => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
}> = ({ user, usage, onUpdateName, onLogout, onDeleteAccount }) => {
  const [name, setName] = useState(user.fullName);
  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <h1 className="text-xl font-bold flex items-center gap-2"><User className="w-5 h-5 text-blue-400" /> Profile</h1>
      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-5 flex flex-wrap items-center gap-4">
        <div className="w-16 h-16 rounded-full nova-gradient-bg flex items-center justify-center text-2xl font-bold text-white">
          {(user.fullName || 'N')[0].toUpperCase()}
        </div>
        <div className="flex-1 min-w-[200px]">
          <h2 className="font-bold text-lg">{user.fullName}</h2>
          <p className="text-sm text-slate-400">{user.email}</p>
          <p className="text-xs text-indigo-300 mt-1">Plan: {(user.plan || 'free').toUpperCase()} • Joined {new Date(user.createdAt).toLocaleDateString()}</p>
        </div>
        <button onClick={onLogout} className="px-4 py-2 rounded-full border border-white/15 text-xs flex items-center gap-1.5 hover:bg-white/5"><LogOut className="w-3.5 h-3.5" /> Logout</button>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4"><p className="text-xs text-slate-400">Requests</p><p className="text-2xl font-bold mt-1">{usage.requests}</p></div>
        <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4"><p className="text-xs text-slate-400">Tokens</p><p className="text-2xl font-bold mt-1">{usage.tokens.toLocaleString()}</p></div>
        <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4"><p className="text-xs text-slate-400">Images</p><p className="text-2xl font-bold mt-1">{usage.images}</p></div>
      </div>
      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 space-y-3">
        <label className="block text-xs text-slate-400">Edit Full Name</label>
        <div className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10 text-sm" />
          <button onClick={() => onUpdateName(name)} className="px-4 py-2 rounded-xl nova-gradient-bg text-white text-xs font-semibold">Save</button>
        </div>
      </div>
      <div className="rounded-2xl bg-rose-500/5 border border-rose-500/30 p-4 flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-sm text-rose-300">Delete Account</p>
          <p className="text-xs text-slate-400">Permanently erase your profile, chats, memories, and images.</p>
        </div>
        <button onClick={onDeleteAccount} className="px-4 py-2 rounded-full bg-rose-500/20 text-rose-300 text-xs border border-rose-500/40">Delete</button>
      </div>
    </div>
  );
};

// ---------------- SETTINGS ----------------
export const SettingsPage: React.FC<{
  settings: UserSettings;
  models: ModelDef[];
  onSave: (next: UserSettings) => void;
  onRefreshModels: () => void;
  onExportAll: () => void;
  onDeleteAccount: () => void;
}> = ({ settings, models, onSave, onRefreshModels, onExportAll, onDeleteAccount }) => {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [serverUrl, setServerUrl] = useState(getApiBase());
  const [geminiKey, setGeminiKey] = useState(getPersonalGeminiKey());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getVoices());
  const [showKey, setShowKey] = useState(false);
  const [notice, setNotice] = useState('');
  const hasAnyActiveModel = models.some((m) => m.available);

  useEffect(() => {
    const sync = () => setVoices(getVoices());
    sync();
    window.speechSynthesis?.addEventListener?.('voiceschanged', sync);
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', sync);
  }, []);

  const flash = (m: string) => { setNotice(m); setTimeout(() => setNotice(''), 3000); };
  const applyConnection = () => {
    setApiBase(serverUrl);
    setPersonalGeminiKey(geminiKey);
    onRefreshModels();
  };

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">Settings</h1>
      {notice && <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 px-4 py-2 text-xs">{notice}</div>}

      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-semibold text-sm text-indigo-300">AI Models & Connection</h2>
          <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${hasAnyActiveModel ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' : 'bg-amber-500/15 border-amber-500/35 text-amber-300'}`}>
            {hasAnyActiveModel ? '● AI Connected' : '● Key Needed'}
          </span>
        </div>
        <div className="space-y-2">
          <label className="block text-xs space-y-1"><span className="text-slate-400">Personal Gemini API Key (saved ONLY on this device)</span>
            <div className="flex gap-2">
              <input type={showKey ? 'text' : 'password'} value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} placeholder="Paste your Google AI Studio Gemini API key" className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10 text-xs" />
              <button type="button" onClick={() => setShowKey((s) => !s)} className="px-3 py-2 rounded-xl bg-white/10 text-[11px] shrink-0 hover:bg-white/20">{showKey ? 'Hide' : 'Show'}</button>
            </div>
            <p className="text-[11px] text-slate-500">Get a free key from Google AI Studio (aistudio.google.com/apikey). Works with AIza... and AQ... keys.</p>
          </label>
          <label className="block text-xs space-y-1 pt-1"><span className="text-slate-400">OR Backend Server URL (for production server mode)</span>
            <input value={serverUrl} onChange={(e) => setServerUrl(e.target.value)} placeholder="https://your-nova-backend.example.com" className="w-full px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10 text-xs" />
          </label>
          <button onClick={() => { applyConnection(); flash(geminiKey.trim() || serverUrl.trim() ? 'Connection saved! Return to Chat to start talking.' : 'Connection cleared.'); }} className="px-4 py-2 rounded-full nova-gradient-bg text-white text-xs font-semibold">Apply Connection</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
          <label className="text-xs space-y-1"><span className="text-slate-400">Default Model</span>
            <select value={draft.defaultModel} onChange={(e) => setDraft({ ...draft, defaultModel: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10">
              {models.filter((m) => m.type === 'chat').map((m) => <option key={m.id} value={m.id}>{m.name} ({m.provider}) {m.available ? '✓' : ''}</option>)}
            </select>
          </label>
          <label className="text-xs space-y-1"><span className="text-slate-400">Response Style</span>
            <select value={draft.responseStyle} onChange={(e) => setDraft({ ...draft, responseStyle: e.target.value as any })} className="w-full px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10">
              <option value="concise">Concise</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option>
            </select>
          </label>
        </div>
      </div>

      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 space-y-3">
        <h2 className="font-semibold text-sm text-indigo-300">Appearance & Language</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs space-y-1"><span className="text-slate-400">Theme</span>
            <select value={draft.theme} onChange={(e) => setDraft({ ...draft, theme: e.target.value as any })} className="w-full px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10">
              <option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option>
            </select>
          </label>
          <label className="text-xs space-y-1"><span className="text-slate-400">Chat Font Size</span>
            <select value={draft.fontSize} onChange={(e) => setDraft({ ...draft, fontSize: e.target.value as any })} className="w-full px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10">
              <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
            </select>
          </label>
          <label className="text-xs space-y-1"><span className="text-slate-400">Language</span>
            <select value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10">
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 space-y-3">
        <h2 className="font-semibold text-sm text-indigo-300 flex items-center gap-2"><Volume2 className="w-4 h-4" /> Voice ({voices.length} device voices)</h2>
        <select value={draft.voiceSettings.voiceURI} onChange={(e) => setDraft({ ...draft, voiceSettings: { ...draft.voiceSettings, voiceURI: e.target.value } })} className="w-full px-3 py-2 rounded-xl bg-[#0b0f1e] border border-white/10 text-xs">
          <option value="">Auto-select voice</option>
          {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
        </select>
        <div className="flex items-center gap-3 text-xs">
          <span>Speed: {draft.voiceSettings.rate.toFixed(1)}x</span>
          <input type="range" min={0.6} max={1.8} step={0.1} value={draft.voiceSettings.rate} onChange={(e) => setDraft({ ...draft, voiceSettings: { ...draft.voiceSettings, rate: Number(e.target.value) } })} className="flex-1" />
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <label className="flex items-center gap-2"><input type="checkbox" checked={draft.voiceSettings.autoPlay} onChange={(e) => setDraft({ ...draft, voiceSettings: { ...draft.voiceSettings, autoPlay: e.target.checked } })} /> Auto-play replies</label>
          <button onClick={() => speak('Hello! I am NOVA AI. Namaste! Ready to help in any language.', draft.voiceSettings)} className="px-3 py-1 rounded-full bg-white/10">Test Voice</button>
          <button onClick={() => stopSpeak()} className="px-3 py-1 rounded-full bg-white/10">Stop</button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 space-y-2 text-xs">
        <h2 className="font-semibold text-sm text-indigo-300">Privacy & Notifications</h2>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.memoryEnabled} onChange={(e) => setDraft({ ...draft, memoryEnabled: e.target.checked })} /> Enable AI Memory</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.saveHistory} onChange={(e) => setDraft({ ...draft, saveHistory: e.target.checked })} /> Save Conversation History</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.notificationsEnabled} onChange={(e) => setDraft({ ...draft, notificationsEnabled: e.target.checked })} /> Enable Notifications</label>
        <div className="flex flex-wrap gap-2 pt-2">
          <button onClick={onExportAll} className="px-3 py-1.5 rounded-full bg-white/10">Export All Data (JSON)</button>
          <button onClick={onDeleteAccount} className="px-3 py-1.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">Delete Account</button>
        </div>
      </div>

      <button onClick={() => { applyConnection(); onSave(draft); flash('All settings & connection saved!'); }} className="px-6 py-2.5 rounded-full nova-gradient-bg text-white text-sm font-semibold">Save Settings</button>
    </div>
  );
};

// ---------------- ADMIN DASHBOARD ----------------
export const AdminPage: React.FC<{ models: ModelDef[]; connected: boolean }> = ({ models, connected }) => (
  <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
    <h1 className="text-xl font-bold flex items-center gap-2"><Shield className="w-5 h-5 text-purple-400" /> Admin Dashboard & Model Health</h1>
    <div className="rounded-2xl bg-[#13172b] border border-white/10 p-4 text-sm text-slate-300">
      <p><strong>Backend Connection:</strong> {connected ? 'Connected to live NOVA AI API' : 'Offline / On-device mode (connect Supabase + server URL for full admin analytics, users table, and error logs).'}</p>
      <p className="text-xs text-slate-400 mt-1">Admin privileges are enforced strictly on the server via the <code>admin_roles</code> PostgreSQL table and verified <code>ADMIN_EMAILS</code>. Never exposed in frontend code.</p>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {models.map((m) => (
        <div key={m.id} className="rounded-2xl bg-[#13172b] border border-white/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-sm">{m.name}</p>
            <span className={`text-[11px] px-2.5 py-0.5 rounded-full ${m.available ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
              {m.available ? 'Available' : 'Key Needed'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{m.provider.toUpperCase()} • {m.type} • {m.contextWindow}</p>
          <p className="text-xs text-slate-300 mt-2">{m.description}</p>
          {m.unavailableReason && <p className="text-[11px] text-amber-300 mt-1">{m.unavailableReason}</p>}
        </div>
      ))}
    </div>
  </div>
);
