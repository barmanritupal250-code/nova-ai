import React, { useState } from 'react';
import { Sparkles, Mail, Lock, User, ArrowRight, ShieldCheck } from 'lucide-react';
import type { UserAccount } from '../types';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import { localGuestSignIn, localResetPassword, localSignIn, localSignUp } from '../lib/storage';

interface Props {
  onAuth: (user: UserAccount) => void;
}

export const AuthPage: React.FC<Props> = ({ onAuth }) => {
  const [mode, setMode] = useState<'welcome' | 'login' | 'signup' | 'forgot'>('welcome');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const supabaseReady = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const sb = getSupabase();
      if (mode === 'forgot') {
        if (!email.includes('@')) throw new Error('Enter your valid email address first.');
        if (sb) {
          const { error: err } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
          if (err) throw err;
          setInfo(`Password reset link sent to ${email}.`);
        } else {
          if (password.length < 6) throw new Error('Enter your new password (6+ chars) in the password field below.');
          await localResetPassword(email, password);
          setInfo('Local password reset successfully! You can now sign in.');
          setMode('login');
        }
        return;
      }

      if (sb) {
        if (mode === 'signup') {
          const { data, error: err } = await sb.auth.signUp({
            email,
            password,
            options: { data: { full_name: fullName || email.split('@')[0] } },
          });
          if (err) throw err;
          if (data.user && !data.session) {
            setInfo('Account created! Please check your email to verify your address before signing in.');
            return;
          }
          if (data.user) {
            onAuth({
              id: data.user.id,
              email: data.user.email || email,
              fullName: fullName || email.split('@')[0],
              emailVerified: Boolean(data.user.email_confirmed_at),
              createdAt: data.user.created_at,
            });
          }
        } else {
          const { data, error: err } = await sb.auth.signInWithPassword({ email, password });
          if (err) throw err;
          if (data.user) {
            onAuth({
              id: data.user.id,
              email: data.user.email || email,
              fullName: String(data.user.user_metadata?.full_name || email.split('@')[0]),
              emailVerified: Boolean(data.user.email_confirmed_at),
              createdAt: data.user.created_at,
            });
          }
        }
      } else {
        const u = mode === 'signup'
          ? await localSignUp(fullName, email, password)
          : await localSignIn(email, password);
        onAuth(u);
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    const sb = getSupabase();
    if (sb) {
      const { error: err } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
      if (err) setError(err.message);
    } else {
      onAuth(localGuestSignIn());
    }
  };

  return (
    <div className="min-h-full w-full flex items-center justify-center p-6 pt-[calc(24px+var(--safe-top))] pb-[calc(24px+var(--safe-bottom))] bg-[#090b16] overflow-y-auto">
      <div className="w-full max-w-md rounded-3xl bg-[#111528]/90 border border-indigo-400/20 p-7 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <img src="/nova-logo.svg" alt="NOVA AI" className="w-16 h-16 mb-3 drop-shadow-[0_0_24px_rgba(99,102,241,0.55)]" />
          <h1 className="text-2xl font-extrabold tracking-tight nova-gradient-text">NOVA AI</h1>
          <p className="text-sm text-slate-400 mt-1">
            {mode === 'welcome' ? 'Your Intelligent Personal AI Workspace' : mode === 'signup' ? 'Create your NOVA AI account' : mode === 'forgot' ? 'Reset your password' : 'Sign in to continue'}
          </p>
        </div>

        {!supabaseReady && (
          <div className="mb-4 rounded-xl bg-indigo-500/10 border border-indigo-400/25 p-3 text-xs text-indigo-200 flex gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-cyan-400" />
            <span>Instant On-Device Mode active (salted PBKDF2 hashing). Sign up, log in, or explore as Guest immediately. Connect Supabase env vars anytime for cloud sync.</span>
          </div>
        )}

        {error && <div role="alert" className="mb-4 rounded-xl bg-rose-500/15 border border-rose-500/35 p-3 text-xs text-rose-200">{error}</div>}
        {info && <div role="status" className="mb-4 rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-3 text-xs text-emerald-200">{info}</div>}

        {mode === 'welcome' ? (
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#171c34] border border-white/10 p-4 text-sm text-slate-300 space-y-2">
              <p className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-purple-400" /> Multi-model AI chat (Gemini, OpenAI, Claude)</p>
              <p className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-blue-400" /> Coding workspace with safe live preview</p>
              <p className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-cyan-400" /> Voice mode, Image Studio, PDF/TXT/DOCX/CSV</p>
            </div>
            <button onClick={() => setMode('signup')} className="w-full py-3 rounded-full nova-gradient-bg text-white font-semibold flex items-center justify-center gap-2 hover:opacity-95 transition">
              Get Started <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={() => setMode('login')} className="w-full py-3 rounded-full border border-white/15 text-slate-200 font-medium hover:bg-white/5 transition">
              I already have an account
            </button>
            <button onClick={() => onAuth(localGuestSignIn())} className="w-full py-2.5 text-sm text-cyan-300 hover:underline">
              Continue as Guest →
            </button>
          </div>
        ) : (
          <>
            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#090b16] mb-5">
                <button type="button" onClick={() => { setMode('login'); setError(''); }} className={`py-2 rounded-full text-sm font-medium transition ${mode === 'login' ? 'nova-gradient-bg text-white' : 'text-slate-400'}`}>Login</button>
                <button type="button" onClick={() => { setMode('signup'); setError(''); }} className={`py-2 rounded-full text-sm font-medium transition ${mode === 'signup' ? 'nova-gradient-bg text-white' : 'text-slate-400'}`}>Sign Up</button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && (
                <label className="block">
                  <span className="text-xs text-slate-400 mb-1 block">Full Name</span>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                    <input value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="Your name" className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#171c34] border border-white/10 text-white outline-none focus:border-indigo-400" />
                  </div>
                </label>
              )}
              <label className="block">
                <span className="text-xs text-slate-400 mb-1 block">Email</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#171c34] border border-white/10 text-white outline-none focus:border-indigo-400" />
                </div>
              </label>
              {(mode !== 'forgot' || !supabaseReady) && (
                <label className="block">
                  <span className="text-xs text-slate-400 mb-1 block">{mode === 'forgot' ? 'New Password' : 'Password'}</span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                    <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters" className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#171c34] border border-white/10 text-white outline-none focus:border-indigo-400" />
                  </div>
                </label>
              )}
              <button disabled={loading} type="submit" className="w-full py-3 rounded-full nova-gradient-bg text-white font-semibold disabled:opacity-50 mt-2">
                {loading ? 'Please wait...' : mode === 'signup' ? 'Create Account' : mode === 'forgot' ? 'Reset Password' : 'Sign In'}
              </button>
            </form>

            <div className="flex justify-between text-xs mt-3">
              <button type="button" onClick={() => setMode(mode === 'forgot' ? 'login' : 'forgot')} className="text-indigo-300 hover:underline">
                {mode === 'forgot' ? 'Back to login' : 'Forgot password?'}
              </button>
              <button type="button" onClick={() => setMode('welcome')} className="text-slate-400 hover:text-white">Welcome</button>
            </div>

            <div className="my-4 flex items-center gap-3 text-xs text-slate-500">
              <span className="h-px flex-1 bg-white/10" />OR<span className="h-px flex-1 bg-white/10" />
            </div>

            <button type="button" onClick={handleGoogle} className="w-full py-2.5 rounded-full border border-white/15 bg-white/5 text-sm font-medium text-white hover:bg-white/10 transition">
              {supabaseReady ? 'Continue with Google' : 'Continue as Guest (Instant)'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
