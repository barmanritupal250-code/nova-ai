import type { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  isAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const apiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip || 'anon',
  message: { error: 'Rate limit exceeded. Please wait a moment and try again.', code: 'RATE_LIMITED' },
});

export const aiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.aiRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip || 'anon',
  message: { error: 'AI rate limit exceeded. Please slow down briefly.', code: 'AI_RATE_LIMITED' },
});

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
  }
  const token = header.slice(7).trim();
  if (!token) return res.status(401).json({ error: 'Missing token.', code: 'UNAUTHORIZED' });

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return res.status(503).json({
      error: 'Supabase authentication is not configured on the backend yet.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Invalid or expired session token.', code: 'TOKEN_INVALID' });
    }
    const u = data.user;
    const email = (u.email || '').toLowerCase();
    const emailVerified = Boolean(u.email_confirmed_at);

    let isAdmin = emailVerified && env.adminEmails.includes(email);
    if (!isAdmin) {
      const { data: roleRow } = await supabase
        .from('admin_roles')
        .select('role')
        .eq('user_id', u.id)
        .maybeSingle();
      if (roleRow && (roleRow.role === 'admin' || roleRow.role === 'super_admin')) {
        isAdmin = true;
      }
    }

    req.user = {
      id: u.id,
      email,
      emailVerified,
      fullName: String(u.user_metadata?.full_name || email.split('@')[0] || 'User'),
      isAdmin,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Authentication verification failed.', code: 'AUTH_ERROR' });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Administrator privileges required.', code: 'FORBIDDEN' });
  }
  return next();
}
