import type { Conversation, GeneratedImageItem, MemoryItem, UserAccount, UserSettings } from '../types';

const KEYS = {
  users: 'nova_local_users_v1',
  session: 'nova_session_v1',
  dataPrefix: 'nova_user_data_v1_',
  apiBase: 'nova_api_base_v1',
  geminiKey: 'nova_personal_gemini_key_v1',
};

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'dark',
  fontSize: 'medium',
  language: 'auto',
  responseStyle: 'balanced',
  memoryEnabled: true,
  saveHistory: true,
  notificationsEnabled: true,
  voiceSettings: { voiceURI: '', rate: 1.0, pitch: 1.0, autoPlay: false, muted: false },
  defaultProvider: 'gemini',
  defaultModel: 'gemini-helium',
};

function read<T>(key: string, fb: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fb;
  } catch {
    return fb;
  }
}

function write(key: string, val: unknown) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

export function getApiBase(): string {
  const saved = (localStorage.getItem(KEYS.apiBase) || '').trim().replace(/\/$/, '');
  if (saved) return saved;
  return (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
}

export function setApiBase(url: string) {
  const clean = url.trim().replace(/\/$/, '');
  if (clean) localStorage.setItem(KEYS.apiBase, clean);
  else localStorage.removeItem(KEYS.apiBase);
}

export function getPersonalGeminiKey(): string {
  return (localStorage.getItem(KEYS.geminiKey) || '').trim();
}

export function setPersonalGeminiKey(key: string) {
  const clean = key.trim();
  if (clean) localStorage.setItem(KEYS.geminiKey, clean);
  else localStorage.removeItem(KEYS.geminiKey);
}

// Salted PBKDF2-SHA256 hashing (NEVER stores plaintext passwords!)
async function pbkdf2(password: string, saltHex?: string) {
  const enc = new TextEncoder();
  const saltBytes = saltHex
    ? new Uint8Array(saltHex.match(/.{2}/g)!.map((b) => parseInt(b, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const mat = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' }, mat, 256);
  const toHex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return { salt: toHex(saltBytes), hash: toHex(bits) };
}

interface StoredLocalUser extends UserAccount {
  salt: string;
  passwordHash: string;
}

export async function localSignUp(fullName: string, email: string, password: string): Promise<UserAccount> {
  const norm = email.trim().toLowerCase();
  if (!norm.includes('@')) throw new Error('Enter a valid email address.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  const users = read<StoredLocalUser[]>(KEYS.users, []);
  if (users.some((u) => u.email === norm)) throw new Error('Account already exists. Please sign in.');
  const { salt, hash } = await pbkdf2(password);
  const account: StoredLocalUser = {
    id: crypto.randomUUID?.() || `u_${Date.now()}`,
    email: norm,
    fullName: fullName.trim() || norm.split('@')[0],
    emailVerified: true,
    isLocal: true,
    plan: 'free',
    createdAt: new Date().toISOString(),
    salt,
    passwordHash: hash,
  };
  users.push(account);
  write(KEYS.users, users);
  const { salt: _s, passwordHash: _p, ...safe } = account;
  write(KEYS.session, safe);
  return safe;
}

export async function localSignIn(email: string, password: string): Promise<UserAccount> {
  const norm = email.trim().toLowerCase();
  const users = read<StoredLocalUser[]>(KEYS.users, []);
  const found = users.find((u) => u.email === norm);
  if (!found) throw new Error('No account found on this device. Tap Sign Up or Continue as Guest.');
  const { hash } = await pbkdf2(password, found.salt);
  if (hash !== found.passwordHash) throw new Error('Incorrect password.');
  const { salt: _s, passwordHash: _p, ...safe } = found;
  write(KEYS.session, safe);
  return safe;
}

export async function localResetPassword(email: string, newPassword: string): Promise<void> {
  const norm = email.trim().toLowerCase();
  if (newPassword.length < 6) throw new Error('Password must be at least 6 characters.');
  const users = read<StoredLocalUser[]>(KEYS.users, []);
  const idx = users.findIndex((u) => u.email === norm);
  if (idx === -1) throw new Error('No account found with that email.');
  const { salt, hash } = await pbkdf2(newPassword);
  users[idx].salt = salt;
  users[idx].passwordHash = hash;
  write(KEYS.users, users);
}

export function localGuestSignIn(): UserAccount {
  const user: UserAccount = {
    id: 'nova_guest',
    email: 'guest@nova-ai.local',
    fullName: 'Guest Explorer',
    emailVerified: true,
    isLocal: true,
    isGuest: true,
    plan: 'free',
    createdAt: new Date().toISOString(),
  };
  write(KEYS.session, user);
  return user;
}

export function getLocalSession(): UserAccount | null {
  return read<UserAccount | null>(KEYS.session, null);
}

export function clearLocalSession() {
  localStorage.removeItem(KEYS.session);
}

export function deleteLocalAccount(userId: string) {
  const users = read<StoredLocalUser[]>(KEYS.users, []).filter((u) => u.id !== userId);
  write(KEYS.users, users);
  localStorage.removeItem(KEYS.dataPrefix + userId);
  localStorage.removeItem(KEYS.session);
}

export interface LocalWorkspaceData {
  conversations: Conversation[];
  memories: MemoryItem[];
  images: GeneratedImageItem[];
  settings: UserSettings;
  usage: { requests: number; tokens: number; images: number };
}

export function loadWorkspaceData(userId: string): LocalWorkspaceData {
  return read<LocalWorkspaceData>(KEYS.dataPrefix + userId, {
    conversations: [],
    memories: [],
    images: [],
    settings: DEFAULT_SETTINGS,
    usage: { requests: 0, tokens: 0, images: 0 },
  });
}

export function saveWorkspaceData(userId: string, data: LocalWorkspaceData) {
  write(KEYS.dataPrefix + userId, data);
}
