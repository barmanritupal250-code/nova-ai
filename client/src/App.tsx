import React, { useEffect, useRef, useState } from 'react';
import {
  Archive, Brain, Code2, Copy, Edit3, Globe, Image as ImageIcon, Menu, Mic,
  Paperclip, Plus, RefreshCw, Search, Send, Settings, Shield, Square, User,
  FileText, Volume2, X, Camera,
} from 'lucide-react';
import type { Attachment, ChatMessage, Conversation, GeneratedImageItem, MemoryItem, ModelDef, PageId, UserAccount, UserSettings } from './types';
import { AuthPage } from './pages/AuthPage';
import { CodeWorkspace } from './pages/CodeWorkspace';
import { AdminPage, DocumentsPage, HistoryPage, ImagesPage, MemoryPage, ProfilePage, SettingsPage } from './pages/WorkspacePages';
import { MarkdownMessage } from './components/MarkdownMessage';
import { VoiceOverlay } from './components/VoiceOverlay';
import { fetchServerConfig, OFFLINE_MODELS, parseLocalFile, sendAiMessage } from './lib/api';
import { clearLocalSession, DEFAULT_SETTINGS, deleteLocalAccount, getLocalSession, loadWorkspaceData, saveWorkspaceData } from './lib/storage';
import { getSupabase } from './lib/supabase';
import { speak, startListen, stopSpeak } from './lib/voice';

export default function App() {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState<PageId>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [models, setModels] = useState<ModelDef[]>(OFFLINE_MODELS);
  const [serverConnected, setServerConnected] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [images, setImages] = useState<GeneratedImageItem[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [usage, setUsage] = useState({ requests: 0, tokens: 0, images: 0 });

  const [searchQuery, setSearchQuery] = useState('');
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [webSearch, setWebSearch] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('Ready');
  const [toast, setToast] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const camInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2500); };

  const refreshConfig = async () => {
    const cfg = await fetchServerConfig();
    setModels(cfg.models);
    setServerConnected(cfg.connected);
  };

  useEffect(() => {
    refreshConfig();
    const sb = getSupabase();
    if (sb) {
      sb.auth.getSession().then(({ data }) => {
        if (data.session?.user) {
          const u = data.session.user;
          setUser({
            id: u.id,
            email: u.email || '',
            fullName: String(u.user_metadata?.full_name || u.email?.split('@')[0] || 'User'),
            emailVerified: Boolean(u.email_confirmed_at),
            createdAt: u.created_at,
          });
        }
        setAuthChecked(true);
      });
    } else {
      const local = getLocalSession();
      if (local) setUser(local);
      setAuthChecked(true);
    }
  }, []);

  // Load workspace data when user signs in
  useEffect(() => {
    if (!user) return;
    const d = loadWorkspaceData(user.id);
    setConversations(d.conversations);
    setMemories(d.memories);
    setImages(d.images);
    setSettings({ ...DEFAULT_SETTINGS, ...d.settings });
    setUsage(d.usage);
  }, [user?.id]);

  // Persist workspace changes
  useEffect(() => {
    if (!user) return;
    saveWorkspaceData(user.id, { conversations, memories, images, settings, usage });
  }, [user, conversations, memories, images, settings, usage]);

  // Apply theme
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const isDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
  }, [settings.theme]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversations, activeConvId, streaming]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const activeModel = models.find((m) => m.id === settings.defaultModel) || models[0] || OFFLINE_MODELS[0];
  const fontSizeCls = settings.fontSize === 'small' ? 'text-sm' : settings.fontSize === 'large' ? 'text-lg' : 'text-[15px]';

  const createOrGetConv = (firstTitle: string): Conversation => {
    if (activeConv) return activeConv;
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: crypto.randomUUID?.() || `c_${Date.now()}`,
      title: firstTitle.slice(0, 48) || 'New Chat',
      provider: activeModel.provider,
      model: activeModel.id,
      archived: false,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    setConversations((prev) => [conv, ...prev]);
    setActiveConvId(conv.id);
    return conv;
  };

  const sendMessage = async (textOverride?: string, extraAtts?: Attachment[], isVoice = false) => {
    if (streaming) { abortRef.current?.abort(); return; }
    const text = (textOverride ?? input).trim();
    const usedAtts = extraAtts ?? attachments;
    if (!text && !usedAtts.length) return;

    if (textOverride === undefined) setInput('');
    if (!extraAtts) setAttachments([]);
    setPage('chat');

    const conv = createOrGetConv(text || usedAtts[0]?.name || 'New Chat');
    const userMsg: ChatMessage = {
      id: `m_${Date.now()}_u`,
      role: 'user',
      content: text || `[Attached ${usedAtts.map((a) => a.name).join(', ')}]`,
      attachments: usedAtts.map((a) => ({ kind: a.kind, name: a.name })),
      timestamp: new Date().toISOString(),
    };
    const asstId = `m_${Date.now()}_a`;
    const asstMsg: ChatMessage = {
      id: asstId,
      role: 'assistant',
      content: '',
      model: activeModel.id,
      provider: activeModel.provider,
      timestamp: new Date().toISOString(),
    };

    const priorMsgs = [...conv.messages, userMsg];
    setConversations((prev) =>
      prev.map((c) => (c.id === conv.id ? { ...c, messages: [...priorMsgs, asstMsg], updatedAt: new Date().toISOString() } : c))
    );

    const ac = new AbortController();
    abortRef.current = ac;
    setStreaming(true);
    if (isVoice) setVoiceStatus('Thinking...');

    try {
      let acc = '';
      await sendAiMessage({
        message: text,
        provider: activeModel.provider,
        model: activeModel.id,
        language: settings.language,
        responseStyle: settings.responseStyle,
        mode: 'chat',
        webSearch,
        history: priorMsgs,
        memories: settings.memoryEnabled ? memories.filter((m) => m.approved).map((m) => m.content) : [],
        attachments: usedAtts,
        signal: ac.signal,
        onDelta: (chunk) => {
          acc += chunk;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conv.id
                ? { ...c, messages: c.messages.map((m) => (m.id === asstId ? { ...m, content: acc } : m)) }
                : c
            )
          );
        },
        onDone: (meta) => {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conv.id
                ? { ...c, messages: c.messages.map((m) => (m.id === asstId ? { ...m, citations: meta.citations, model: meta.model, provider: meta.provider } : m)) }
                : c
            )
          );
          setUsage((u) => ({ ...u, requests: u.requests + 1, tokens: u.tokens + Math.ceil((text.length + acc.length) / 4) }));
          if (isVoice || settings.voiceSettings.autoPlay) {
            setVoiceStatus('Speaking...');
            speak(acc, { ...settings.voiceSettings, lang: settings.language }, () => setVoiceStatus('Ready'));
          }
        },
      });
    } catch (err: any) {
      const msg = err?.name === 'AbortError' ? '_Generation stopped._' : `⚠️ ${err?.message || 'Request failed.'}`;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conv.id
            ? { ...c, messages: c.messages.map((m) => (m.id === asstId ? { ...m, content: msg, error: err?.name !== 'AbortError' } : m)) }
            : c
        )
      );
      if (isVoice) setVoiceStatus('Ready');
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const attachFile = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = await parseLocalFile(file);
      setAttachments((p) => [...p, parsed]);
      showToast(`Attached ${parsed.name}`);
    } catch (e: any) {
      showToast(e.message || 'Upload failed');
    }
  };

  const handleLogout = async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut().catch(() => {});
    clearLocalSession();
    setUser(null);
    setActiveConvId(null);
  };

  const handleDeleteAccount = async () => {
    if (!user || !confirm('Permanently delete your NOVA AI account and all saved data?')) return;
    deleteLocalAccount(user.id);
    setUser(null);
    showToast('Account deleted');
  };

  const exportConversation = (c: Conversation) => {
    const blob = new Blob([JSON.stringify(c, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nova-chat-${c.id.slice(0, 8)}.json`;
    a.click();
  };

  if (!authChecked) return null;
  if (!user) return <AuthPage onAuth={(u) => setUser(u)} />;

  const sidebarChats = conversations.filter((c) => !c.archived && (!searchQuery || c.title.toLowerCase().includes(searchQuery.toLowerCase())));

  const navItems: Array<{ id: PageId; label: string; icon: React.ReactNode }> = [
    { id: 'chat', label: 'Chat', icon: <SparklesIcon /> },
    { id: 'code', label: 'Coding Studio', icon: <Code2 className="w-4 h-4" /> },
    { id: 'images', label: 'Image Studio', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'documents', label: 'Documents', icon: <FileText className="w-4 h-4" /> },
    { id: 'memory', label: 'AI Memory', icon: <Brain className="w-4 h-4" /> },
    { id: 'history', label: 'History', icon: <Archive className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
    { id: 'admin', label: 'Models & Admin', icon: <Shield className="w-4 h-4" /> },
  ];

  return (
    <div className="flex h-[100dvh] w-full bg-slate-50 dark:bg-[#090b16] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && <div className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed md:static inset-y-0 left-0 z-40 w-[270px] bg-white dark:bg-[#0d1020] border-r border-slate-200 dark:border-white/10 flex flex-col p-3 pt-[calc(12px+var(--safe-top))] pb-[calc(12px+var(--safe-bottom))] transition-transform ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className="flex items-center justify-between px-1 mb-3">
          <div className="flex items-center gap-2.5 font-extrabold tracking-tight">
            <img src="/nova-logo.svg" alt="NOVA AI" className="w-8 h-8" />
            <span className="nova-gradient-text text-lg">NOVA AI</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden p-1.5 rounded-lg hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>

        <button onClick={() => { setActiveConvId(null); setPage('chat'); setSidebarOpen(false); }} className="w-full py-2.5 rounded-xl nova-gradient-bg text-white text-sm font-semibold flex items-center justify-center gap-2 mb-3">
          <Plus className="w-4 h-4" /> New Chat
        </button>

        <div className="relative mb-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search chats..." className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#171c34] border border-transparent focus:border-indigo-400 text-xs outline-none" />
        </div>

        <nav className="space-y-0.5 mb-2">
          {navItems.map((n) => (
            <button key={n.id} onClick={() => { setPage(n.id); setSidebarOpen(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${page === n.id ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-400/30' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'}`}>
              {n.icon} {n.label}
            </button>
          ))}
        </nav>

        <p className="text-[10px] uppercase tracking-wider text-slate-500 px-2 pt-2 pb-1">Recent</p>
        <div className="flex-1 overflow-y-auto space-y-0.5">
          {sidebarChats.slice(0, 30).map((c) => (
            <button key={c.id} onClick={() => { setActiveConvId(c.id); setPage('chat'); setSidebarOpen(false); }} className={`w-full text-left px-3 py-1.5 rounded-lg text-xs truncate ${activeConvId === c.id ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'}`}>
              {c.title}
            </button>
          ))}
        </div>

        <button onClick={() => { setPage('profile'); setSidebarOpen(false); }} className="mt-2 flex items-center gap-2.5 p-2 rounded-xl bg-slate-100 dark:bg-[#13172b] border border-white/10 text-left">
          <div className="w-8 h-8 rounded-full nova-gradient-bg flex items-center justify-center text-white text-xs font-bold shrink-0">{(user.fullName || 'N')[0].toUpperCase()}</div>
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{user.fullName}</p>
            <p className="text-[10px] text-slate-400 truncate">{user.isGuest ? 'Guest Mode' : user.email}</p>
          </div>
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Bar (Android safe-area aware!) */}
        <header className="shrink-0 flex items-center justify-between gap-2 px-3 pt-[calc(10px+var(--safe-top))] pb-2.5 border-b border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#090b16]/90 backdrop-blur">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={() => setSidebarOpen(true)} className="md:hidden p-2 rounded-lg hover:bg-white/10" aria-label="Menu"><Menu className="w-5 h-5" /></button>
            <select value={settings.defaultModel} onChange={(e) => setSettings({ ...settings, defaultModel: e.target.value })} className="bg-slate-100 dark:bg-[#13172b] border border-white/10 rounded-full px-3 py-1.5 text-xs font-semibold max-w-[190px] truncate outline-none">
              {models.filter((m) => m.type === 'chat').map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <span className={`w-2 h-2 rounded-full shrink-0 ${activeModel.available ? 'bg-emerald-400' : 'bg-amber-400'}`} title={activeModel.available ? 'Connected' : activeModel.unavailableReason} />
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setVoiceOpen(true)} className="p-2 rounded-full hover:bg-white/10 text-indigo-400" aria-label="Voice mode"><Mic className="w-4 h-4" /></button>
            <button onClick={() => setPage('settings')} className="p-2 rounded-full hover:bg-white/10" aria-label="Settings"><Settings className="w-4 h-4" /></button>
            <button onClick={() => setPage('profile')} className="p-2 rounded-full hover:bg-white/10" aria-label="Profile"><User className="w-4 h-4" /></button>
          </div>
        </header>

        {toast && <div className="fixed top-[calc(64px+var(--safe-top))] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-medium shadow-lg">{toast}</div>}

        {/* Active View */}
        <main className="flex-1 overflow-y-auto">
          {page === 'chat' && (
            <div className="max-w-3xl mx-auto px-4 py-5 space-y-5">
              {(!activeConv || !activeConv.messages.length) ? (
                <div className="min-h-[55vh] flex flex-col items-center justify-center text-center space-y-5">
                  <img src="/nova-logo.svg" alt="NOVA AI" className="w-16 h-16 drop-shadow-[0_0_26px_rgba(99,102,241,0.5)]" />
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Hello! I am <span className="nova-gradient-text">NOVA AI</span>.<br />How can I help you today?</h1>
                  <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                    {[
                      { label: 'Explain quantum computing simply', run: () => sendMessage('Explain quantum computing simply with an everyday analogy.') },
                      { label: 'Write React + Tailwind code', run: () => setPage('code') },
                      { label: 'Generate AI image', run: () => setPage('images') },
                      { label: 'Analyze PDF / CSV / DOCX', run: () => setPage('documents') },
                      { label: 'Talk in Hinglish', run: () => { setSettings({ ...settings, language: 'hinglish' }); sendMessage('Mujhe ek smart daily study routine bana kar do.'); } },
                    ].map((q) => (
                      <button key={q.label} onClick={q.run} className="px-4 py-2 rounded-full border border-slate-300 dark:border-white/15 bg-white dark:bg-[#13172b] text-xs font-medium hover:border-indigo-400 transition">
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeConv.messages.map((m, idx) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} gap-3`}>
                    {m.role === 'assistant' && <img src="/nova-logo.svg" alt="" className="w-7 h-7 rounded-full shrink-0 mt-1" />}
                    <div className={`max-w-[88%] ${m.role === 'user' ? 'rounded-2xl rounded-tr-sm px-4 py-2.5 bg-indigo-600 text-white' : 'rounded-2xl px-4 py-3 bg-white dark:bg-[#13172b] border border-slate-200 dark:border-white/10 w-full'} ${fontSizeCls}`}>
                      {m.attachments?.length ? (
                        <div className="flex flex-wrap gap-1 mb-2">
                          {m.attachments.map((a, i) => <span key={i} className="text-[11px] bg-black/20 px-2 py-0.5 rounded-full">📎 {a.name}</span>)}
                        </div>
                      ) : null}
                      {m.role === 'user' ? <p className="whitespace-pre-wrap">{m.content}</p> : <MarkdownMessage content={m.content || (streaming ? '...' : '')} />}
                      {m.error && /No AI provider connected|API key/i.test(m.content) && (
                        <button
                          onClick={() => setPage('settings')}
                          className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full nova-gradient-bg text-white text-xs font-semibold"
                        >
                          <Settings className="w-3.5 h-3.5" /> Open Settings to Connect AI
                        </button>
                      )}
                      {m.citations?.length ? (
                        <div className="mt-3 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                          <span className="text-[10px] uppercase tracking-wider text-cyan-400 w-full">Verified Web Sources</span>
                          {m.citations.map((c, ci) => (
                            <a key={ci} href={c.url} target="_blank" rel="noopener noreferrer" className="text-[11px] px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-400/25 text-cyan-300 hover:underline">↗ {c.title}</a>
                          ))}
                        </div>
                      ) : null}
                      <div className="flex items-center gap-2 mt-2 text-[10px] opacity-65">
                        <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <button onClick={() => { navigator.clipboard?.writeText(m.content); showToast('Copied!'); }} title="Copy"><Copy className="w-3 h-3" /></button>
                        {m.role === 'assistant' && (
                          <>
                            <button onClick={() => speak(m.content, { ...settings.voiceSettings, lang: settings.language })} title="Read aloud"><Volume2 className="w-3 h-3" /></button>
                            <button onClick={() => {
                              const prevUser = activeConv.messages[idx - 1];
                              if (prevUser) sendMessage(prevUser.content);
                            }} title="Regenerate / Retry"><RefreshCw className="w-3 h-3" /></button>
                          </>
                        )}
                        {m.role === 'user' && (
                          <button onClick={() => setInput(m.content)} title="Edit prompt"><Edit3 className="w-3 h-3" /></button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
              <div ref={endRef} />
            </div>
          )}

          {page === 'code' && <CodeWorkspace activeModel={activeModel} language={settings.language} />}
          {page === 'images' && <ImagesPage images={images} models={models} onAdd={(im) => { setImages((p) => [im, ...p]); setUsage((u) => ({ ...u, images: u.images + 1 })); }} onDelete={(id) => setImages((p) => p.filter((x) => x.id !== id))} />}
          {page === 'documents' && <DocumentsPage onAskWithDoc={(att, prompt) => sendMessage(prompt, [att])} />}
          {page === 'memory' && <MemoryPage memories={memories} enabled={settings.memoryEnabled} onToggle={(v) => setSettings({ ...settings, memoryEnabled: v })} onAdd={(content, category) => setMemories((p) => [{ id: `mem_${Date.now()}`, content, category, approved: true, createdAt: new Date().toISOString() }, ...p])} onDelete={(id) => setMemories((p) => p.filter((x) => x.id !== id))} onClearAll={() => setMemories([])} />}
          {page === 'history' && <HistoryPage conversations={conversations} onOpen={(id) => { setActiveConvId(id); setPage('chat'); }} onRename={(id, title) => setConversations((p) => p.map((c) => (c.id === id ? { ...c, title } : c)))} onArchive={(id, archived) => setConversations((p) => p.map((c) => (c.id === id ? { ...c, archived } : c)))} onDelete={(id) => { setConversations((p) => p.filter((c) => c.id !== id)); if (activeConvId === id) setActiveConvId(null); }} onDeleteAll={() => { setConversations([]); setActiveConvId(null); }} onExport={exportConversation} />}
          {page === 'profile' && <ProfilePage user={user} usage={usage} onUpdateName={(name) => setUser({ ...user, fullName: name })} onLogout={handleLogout} onDeleteAccount={handleDeleteAccount} />}
          {page === 'settings' && <SettingsPage settings={settings} models={models} onSave={setSettings} onRefreshModels={refreshConfig} onExportAll={() => {
            const blob = new Blob([JSON.stringify({ user, conversations, memories, settings }, null, 2)], { type: 'application/json' });
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nova-ai-export.json'; a.click();
          }} onDeleteAccount={handleDeleteAccount} />}
          {page === 'admin' && <AdminPage models={models} connected={serverConnected} />}
        </main>

        {/* Bottom Composer (Chat Page) */}
        {page === 'chat' && (
          <div className="shrink-0 px-3 pt-2 pb-[calc(12px+var(--safe-bottom))] bg-slate-50 dark:bg-[#090b16]">
            <div className="max-w-3xl mx-auto">
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {attachments.map((a, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-[#171c34] border border-indigo-400/30">
                      📎 {a.name}
                      <button onClick={() => setAttachments((p) => p.filter((_, idx) => idx !== i))}><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              )}
              <div className="rounded-3xl bg-white dark:bg-[#13172b] border border-slate-300 dark:border-indigo-400/25 p-2 pl-4 shadow-lg">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                  rows={1}
                  placeholder="Ask NOVA AI anything..."
                  className="w-full bg-transparent outline-none resize-none max-h-36 text-sm py-1.5"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button onClick={() => docInputRef.current?.click()} className="p-2 rounded-full hover:bg-white/10 text-slate-400" title="Upload document"><Paperclip className="w-4 h-4" /></button>
                    <button onClick={() => imgInputRef.current?.click()} className="p-2 rounded-full hover:bg-white/10 text-slate-400" title="Upload image"><ImageIcon className="w-4 h-4" /></button>
                    <button onClick={() => camInputRef.current?.click()} className="p-2 rounded-full hover:bg-white/10 text-slate-400" title="Capture photo"><Camera className="w-4 h-4" /></button>
                    <button onClick={() => setWebSearch((w) => !w)} className={`px-2.5 py-1 rounded-full text-[11px] flex items-center gap-1 border transition ${webSearch ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300' : 'border-white/10 text-slate-400'}`}>
                      <Globe className="w-3.5 h-3.5" /> Search
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => startListen({ lang: settings.language, onResult: (t) => setInput(t), onFinal: (t) => setInput(t), onError: (e) => showToast(e), onState: () => {} })} className="p-2 rounded-full hover:bg-white/10 text-slate-400" title="Voice input"><Mic className="w-4 h-4" /></button>
                    <button onClick={() => sendMessage()} className={`w-9 h-9 rounded-full flex items-center justify-center text-white ${streaming ? 'bg-rose-500' : 'nova-gradient-bg'}`} aria-label={streaming ? 'Stop generating' : 'Send message'}>
                      {streaming ? <Square className="w-3.5 h-3.5 fill-current" /> : <Send className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
              <input ref={docInputRef} type="file" accept=".pdf,.txt,.docx,.csv" className="hidden" onChange={(e) => { attachFile(e.target.files?.[0]); e.target.value = ''; }} />
              <input ref={imgInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { attachFile(e.target.files?.[0]); e.target.value = ''; }} />
              <input ref={camInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { attachFile(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          </div>
        )}
      </div>

      <VoiceOverlay
        open={voiceOpen}
        language={settings.language}
        voiceURI={settings.voiceSettings.voiceURI}
        muted={settings.voiceSettings.muted}
        onToggleMute={() => setSettings({ ...settings, voiceSettings: { ...settings.voiceSettings, muted: !settings.voiceSettings.muted } })}
        onChangeLang={(language) => setSettings({ ...settings, language })}
        onChangeVoice={(voiceURI) => setSettings({ ...settings, voiceSettings: { ...settings.voiceSettings, voiceURI } })}
        onTranscriptSend={(t) => sendMessage(t, undefined, true)}
        onClose={() => setVoiceOpen(false)}
        statusLabel={voiceStatus}
      />
    </div>
  );
}

const SparklesIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z" />
  </svg>
);
