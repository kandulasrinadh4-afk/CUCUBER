import crypto from 'crypto';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import { pushTokens, users } from './schema.ts';
import { getOrCreateUser } from './users.ts';

const ALLOWED_PLATFORMS = new Set([
  'web',
  'desktop-chrome',
  'desktop-edge',
  'desktop-browser',
  'android-browser',
  'android-pwa',
  'ios-pwa',
]);

export interface RegisterPushTokenInput {
  token: string;
  platform?: string | null;
  deviceLabel?: string | null;
  userAgent?: string | null;
}

export interface PushTokenMetadata {
  id: number;
  platform: string;
  deviceLabel: string | null;
  isActive: boolean;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export function hashPushToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function sanitizePlatform(raw?: string | null): string {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return ALLOWED_PLATFORMS.has(normalized) ? normalized : 'web';
}

function sanitizeText(raw: string | null | undefined, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

export function isValidFcmTokenFormat(token: string): boolean {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  // Real FCM registration tokens are URL-safe/base64-like strings typically 100-4096 chars.
  return trimmed.length >= 20 && trimmed.length <= 4096 && !/\s/.test(trimmed);
}

/**
 * Registers or refreshes an FCM device token strictly scoped to the authenticated Firebase user.
 * Never returns or logs the raw token.
 */
export async function registerPushTokenForUser(
  uid: string,
  email: string,
  displayName: string | null | undefined,
  input: RegisterPushTokenInput,
): Promise<PushTokenMetadata> {
  const cleanToken = input.token.trim();
  const tokenHash = hashPushToken(cleanToken);
  const platform = sanitizePlatform(input.platform);
  const deviceLabel = sanitizeText(input.deviceLabel, 80);
  const userAgent = sanitizeText(input.userAgent, 255);
  const now = new Date();

  const user = await getOrCreateUser(uid, email, displayName);

  const [saved] = await db
    .insert(pushTokens)
    .values({
      userId: user.id,
      token: cleanToken,
      tokenHash,
      platform,
      deviceLabel,
      userAgent,
      isActive: true,
      lastSeenAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [pushTokens.userId, pushTokens.tokenHash],
      set: {
        token: cleanToken,
        platform,
        deviceLabel,
        userAgent,
        isActive: true,
        lastSeenAt: now,
        updatedAt: now,
      },
    })
    .returning({
      id: pushTokens.id,
      platform: pushTokens.platform,
      deviceLabel: pushTokens.deviceLabel,
      isActive: pushTokens.isActive,
      lastSeenAt: pushTokens.lastSeenAt,
      createdAt: pushTokens.createdAt,
      updatedAt: pushTokens.updatedAt,
    });

  return saved;
}

/**
 * Lists non-sensitive metadata for all registered devices belonging to the authenticated user.
 * Raw tokens and token hashes are never exposed.
 */
export async function listPushTokensForUser(uid: string): Promise<PushTokenMetadata[]> {
  return db
    .select({
      id: pushTokens.id,
      platform: pushTokens.platform,
      deviceLabel: pushTokens.deviceLabel,
      isActive: pushTokens.isActive,
      lastSeenAt: pushTokens.lastSeenAt,
      createdAt: pushTokens.createdAt,
      updatedAt: pushTokens.updatedAt,
    })
    .from(pushTokens)
    .innerJoin(users, eq(pushTokens.userId, users.id))
    .where(and(eq(users.uid, uid), eq(pushTokens.isActive, true)))
    .orderBy(desc(pushTokens.lastSeenAt));
}

/**
 * Server-side only helper for sending FCM messages to the owner's active devices.
 * Never expose the returned raw tokens to HTTP responses or logs.
 */
export async function getActiveRawPushTokensForUser(
  uid: string,
): Promise<Array<{ id: number; token: string }>> {
  return db
    .select({
      id: pushTokens.id,
      token: pushTokens.token,
    })
    .from(pushTokens)
    .innerJoin(users, eq(pushTokens.userId, users.id))
    .where(and(eq(users.uid, uid), eq(pushTokens.isActive, true)));
}

/**
 * Removes a single device token by its raw token value strictly for the owning user (used on logout / revoke).
 */
export async function removePushTokenByValueForUser(
  uid: string,
  token: string,
): Promise<{ deleted: boolean }> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.uid, uid));

  if (!user) return { deleted: false };

  const tokenHash = hashPushToken(token.trim());
  const deleted = await db
    .delete(pushTokens)
    .where(and(eq(pushTokens.userId, user.id), eq(pushTokens.tokenHash, tokenHash)))
    .returning({ id: pushTokens.id });

  return { deleted: deleted.length > 0 };
}

/**
 * Removes a single device registration by numeric row ID strictly for the owning user.
 */
export async function removePushTokenByIdForUser(
  uid: string,
  tokenId: number,
): Promise<{ deleted: boolean }> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.uid, uid));

  if (!user) return { deleted: false };

  const deleted = await db
    .delete(pushTokens)
    .where(and(eq(pushTokens.userId, user.id), eq(pushTokens.id, tokenId)))
    .returning({ id: pushTokens.id });

  return { deleted: deleted.length > 0 };
}

/**
 * Cleans up invalid/unregistered device token rows strictly scoped to the owning user.
 */
export async function removePushTokensByIdsForUser(
  uid: string,
  tokenIds: number[],
): Promise<number> {
  if (!tokenIds.length) return 0;
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.uid, uid));

  if (!user) return 0;

  const deleted = await db
    .delete(pushTokens)
    .where(and(eq(pushTokens.userId, user.id), inArray(pushTokens.id, tokenIds)))
    .returning({ id: pushTokens.id });

  return deleted.length;
}
