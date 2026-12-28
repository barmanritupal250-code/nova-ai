let activeRec: any = null;

export function getVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices() || [];
}

export function speak(
  text: string,
  opts: { voiceURI?: string; rate?: number; pitch?: number; muted?: boolean; lang?: string } = {},
  onEnd?: () => void
) {
  stopSpeak();
  if (opts.muted || !('speechSynthesis' in window)) { onEnd?.(); return; }
  const clean = text.replace(/```[\s\S]*?```/g, ' Code block omitted. ').replace(/[#*_`>$]/g, '').trim();
  if (!clean) { onEnd?.(); return; }
  const u = new SpeechSynthesisUtterance(clean.slice(0, 4000));
  const voices = getVoices();
  const chosen = opts.voiceURI
    ? voices.find((v) => v.voiceURI === opts.voiceURI)
    : voices.find((v) => opts.lang && opts.lang !== 'auto' && v.lang.toLowerCase().startsWith(opts.lang.slice(0, 2)));
  if (chosen) u.voice = chosen;
  u.rate = Math.min(2, Math.max(0.5, opts.rate ?? 1));
  u.pitch = Math.min(2, Math.max(0.5, opts.pitch ?? 1));
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  window.speechSynthesis.speak(u);
}

export function stopSpeak() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

export function stopListen() {
  if (activeRec) {
    try { activeRec.stop(); } catch {}
    activeRec = null;
  }
}

export async function startListen({
  lang,
  onResult,
  onFinal,
  onError,
  onState,
}: {
  lang?: string;
  onResult: (t: string) => void;
  onFinal: (t: string) => void;
  onError: (e: string) => void;
  onState: (s: 'listening' | 'idle') => void;
}) {
  stopListen();
  stopSpeak();
  try {
    if (navigator.mediaDevices?.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((tr) => tr.stop());
    }
  } catch {
    onError('Microphone permission denied. Please enable microphone access to use Voice Mode.');
    return;
  }
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) {
    onError('Speech recognition is not supported on this browser.');
    return;
  }
  const rec = new SR();
  activeRec = rec;
  rec.lang = lang && lang !== 'auto' && lang !== 'hinglish' ? lang : 'en-IN';
  rec.interimResults = true;
  rec.continuous = false;
  let finalText = '';
  rec.onstart = () => onState('listening');
  rec.onresult = (ev: any) => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const chunk = ev.results[i][0].transcript;
      if (ev.results[i].isFinal) finalText += chunk + ' ';
      else interim += chunk;
    }
    onResult((finalText + interim).trim());
  };
  rec.onerror = (e: any) => {
    onState('idle');
    if (e.error !== 'aborted' && e.error !== 'no-speech') onError(`Voice error: ${e.error}`);
  };
  rec.onend = () => {
    onState('idle');
    activeRec = null;
    if (finalText.trim()) onFinal(finalText.trim());
  };
  rec.start();
}
