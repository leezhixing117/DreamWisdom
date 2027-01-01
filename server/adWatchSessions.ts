import crypto from 'crypto';
import { INITIAL_AD_VIDEOS } from '../src/data';

export interface AdWatchSession {
  id: string;
  userId: string;
  adId: string;
  durationSeconds: number;
  startedAt: number;
  credited: boolean;
}

const sessions = new Map<string, AdWatchSession>();

export function lookupAdDuration(adId: string): number | null {
  const ad = INITIAL_AD_VIDEOS.find((item) => item.id === adId && item.isActive !== false);
  if (!ad) return null;
  const duration = Number(ad.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) return null;
  return duration;
}

export function startAdWatchSession(userId: string, adId: string): AdWatchSession | null {
  const durationSeconds = lookupAdDuration(adId);
  if (!durationSeconds) return null;
  const session: AdWatchSession = {
    id: 'adwatch_' + crypto.randomBytes(12).toString('hex'),
    userId,
    adId,
    durationSeconds,
    startedAt: Date.now(),
    credited: false,
  };
  sessions.set(session.id, session);
  return session;
}

export function getAdWatchSession(sessionId: string): AdWatchSession | null {
  return sessions.get(sessionId) || null;
}

export function markAdWatchCredited(sessionId: string) {
  const session = sessions.get(sessionId);
  if (session) session.credited = true;
}
