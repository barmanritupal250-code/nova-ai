import React, { useEffect, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX, X } from 'lucide-react';
import { getVoices, startListen, stopListen, stopSpeak } from '../lib/voice';
import { LANGUAGES } from '../lib/api';

interface Props {
  open: boolean;
  language: string;
  voiceURI: string;
  muted: boolean;
  onToggleMute: () => void;
  onChangeLang: (lang: string) => void;
  onChangeVoice: (uri: string) => void;
  onTranscriptSend: (text: string) => void;
  onClose: () => void;
  statusLabel: string;
}

export const VoiceOverlay: React.FC<Props> = ({
  open,
  language,
  voiceURI,
  muted,
  onToggleMute,
  onChangeLang,
  onChangeVoice,
  onTranscriptSend,
  onClose,
  statusLabel,
}) => {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [permissionNotice, setPermissionNotice] = useState(true);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getVoices());
  const [err, setErr] = useState('');

  useEffect(() => {
    const sync = () => setVoices(getVoices());
    sync();
    window.speechSynthesis?.addEventListener?.('voiceschanged', sync);
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', sync);
  }, []);

  if (!open) return null;

  const begin = () => {
    setErr('');
    setPermissionNotice(false);
    startListen({
      lang: language,
      onState: (s) => setListening(s === 'listening'),
      onResult: (t) => setTranscript(t),
      onFinal: (t) => {
        setTranscript(t);
        onTranscriptSend(t);
      },
      onError: (msg) => setErr(msg),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#090b16] text-white flex flex-col items-center justify-between p-6 pt-[calc(20px+var(--safe-top))] pb-[calc(32px+var(--safe-bottom))]">
      <div className="w-full max-w-lg flex flex-wrap items-center justify-between gap-2">
        <select value={language} onChange={(e) => onChangeLang(e.target.value)} className="bg-[#171c34] border border-white/15 rounded-full px-3 py-1.5 text-xs">
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
        <select value={voiceURI} onChange={(e) => onChangeVoice(e.target.value)} className="bg-[#171c34] border border-white/15 rounded-full px-3 py-1.5 text-xs max-w-[180px]">
          <option value="">Default Voice</option>
          {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
        </select>
        <button onClick={() => { stopListen(); stopSpeak(); onClose(); }} className="p-2 rounded-full bg-white/10 hover:bg-white/20" aria-label="Close voice mode">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-col items-center gap-6 text-center max-w-md">
        <p className="text-sm font-medium text-indigo-200">{listening ? 'Listening...' : statusLabel}</p>
        <div className={`w-44 h-44 rounded-full nova-orb ${listening ? 'animate-nova-pulse' : ''}`} />
        {permissionNotice && (
          <p className="text-xs text-slate-400 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5">
            NOVA AI only asks for microphone permission when you tap the mic button below.
          </p>
        )}
        <p className="text-base text-slate-200 min-h-[48px]">{transcript || 'Tap the microphone to start speaking.'}</p>
        {err && <p className="text-xs text-rose-300">{err}</p>}
      </div>

      <div className="flex items-center gap-5">
        <button onClick={onToggleMute} className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center" aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? <VolumeX className="w-5 h-5 text-rose-300" /> : <Volume2 className="w-5 h-5" />}
        </button>
        <button onClick={listening ? stopListen : begin} className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg ${listening ? 'bg-rose-500 animate-pulse' : 'nova-gradient-bg'}`} aria-label={listening ? 'Stop recording' : 'Start recording'}>
          {listening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
        </button>
        <button onClick={() => { stopListen(); stopSpeak(); onClose(); }} className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center" aria-label="Exit voice mode">
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
