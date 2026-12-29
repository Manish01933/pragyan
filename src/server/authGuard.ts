import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import { ADMIN_EMAIL } from '../types/classroom.ts';

let cachedWebApiKey: string | null = null;
function getFirebaseWebApiKey(): string {
  if (cachedWebApiKey) return cachedWebApiKey;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    if (parsed.apiKey) {
      cachedWebApiKey = parsed.apiKey;
      return cachedWebApiKey;
    }
  } catch {
    // Fallback to env if configured
  }
  const envKey = process.env.FIREBASE_WEB_API_KEY || '';
  cachedWebApiKey = envKey;
  return envKey;
}

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

interface TokenCacheEntry {
  caller: VerifiedFirebaseCaller;
  expiresAt: number;
}

const verifiedTokenCache = new Map<string, TokenCacheEntry>();

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseCaller | null> {
  const token = idToken.trim();
  if (!token || token.length < 20) return null;

  const cached = verifiedTokenCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.caller;
  }

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    throw new Error('Firebase Web API key is not configured for server token verification.');
  }

  const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
    apiKey
  )}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: token }),
  });

  if (!res.ok) {
    return null;
  }

  const payload = (await res.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
    }>;
  };
  const user = payload.users?.[0];
  if (!user?.localId || !user.email) {
    return null;
  }

  const emailVerified = Boolean(user.emailVerified);
  const caller: VerifiedFirebaseCaller = {
    uid: user.localId,
    email: user.email.toLowerCase(),
    emailVerified,
    isAdmin: emailVerified && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  };

  // Short-lived cache (3 minutes) to reduce lookup calls without delaying revocation
  if (verifiedTokenCache.size > 200) {
    verifiedTokenCache.clear();
  }
  verifiedTokenCache.set(token, {
    caller,
    expiresAt: Date.now() + 3 * 60 * 1000,
  });

  return caller;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  // Support query token ONLY for safe GET iframe/download PDF preview links when header cannot be set
  if (req.method === 'GET' && typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

export async function requireVerifiedAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    const caller = await verifyFirebaseIdToken(token);
    if (!caller) {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }
    if (!caller.isAdmin) {
      res.status(403).json({ error: 'Verified Super-Admin access required.' });
      return;
    }
    (req as Request & { adminUser?: VerifiedFirebaseCaller }).adminUser = caller;
    next();
  } catch (err) {
    console.error('[authGuard] verification failed:', err);
    res.status(502).json({ error: 'Authentication verification service unavailable.' });
  }
}

export async function requireSignedInUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sign-in required.' });
      return;
    }
    const caller = await verifyFirebaseIdToken(token);
    if (!caller || !caller.emailVerified) {
      res.status(401).json({ error: 'Valid verified account required.' });
      return;
    }
    (req as Request & { authUser?: VerifiedFirebaseCaller }).authUser = caller;
    next();
  } catch (err) {
    console.error('[authGuard] user check failed:', err);
    res.status(502).json({ error: 'Authentication verification service unavailable.' });
  }
}
