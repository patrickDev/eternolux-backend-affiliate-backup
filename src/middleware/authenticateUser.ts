// src/middleware/authenticateUser.ts - ENHANCED VERSION

import { Request, Response, NextFunction } from "express";
import { clerkMiddleware, getAuth, requireAuth } from "@clerk/express";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { eq } from "drizzle-orm";

/**
 * Re-export Clerk middleware so index.ts can import from one place.
 */
export { clerkMiddleware, requireAuth };

/* ────────────────────────────────────────────── */
/* Types */
/* ────────────────────────────────────────────── */

export interface AuthUser {
  clerkId: string;
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string | null;
  username: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  banned: boolean;
  authProvider: string | null;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

/* ────────────────────────────────────────────── */
/* User Cache (Optional - reduces DB load) */
/* ────────────────────────────────────────────── */

interface CachedUser {
  user: AuthUser;
  timestamp: number;
}

const userCache = new Map<string, CachedUser>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function getCachedUser(clerkId: string): AuthUser | null {
  const cached = userCache.get(clerkId);
  if (!cached) return null;

  const now = Date.now();
  if (now - cached.timestamp > CACHE_TTL) {
    userCache.delete(clerkId);
    return null;
  }

  return cached.user;
}

function setCachedUser(clerkId: string, user: AuthUser): void {
  userCache.set(clerkId, {
    user,
    timestamp: Date.now(),
  });
}

function clearUserCache(clerkId: string): void {
  userCache.delete(clerkId);
}

// Export for use in webhook handlers
export { clearUserCache };

/* ────────────────────────────────────────────── */
/* Helper */
/* ────────────────────────────────────────────── */

function toAuthUser(user: typeof users.$inferSelect): AuthUser {
  return {
    clerkId: user.clerkId,
    id: user.userId,
    email: user.email,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    imageUrl: user.imageUrl ?? null,
    username: user.username ?? null,
    phone: user.phone ?? null,
    address: user.address ?? null,
    city: user.city ?? null,
    state: user.state ?? null,
    zip: user.zip ?? null,
    banned: user.banned ?? false,
    authProvider: user.authProvider ?? null,
  };
}

/* ────────────────────────────────────────────── */
/* authenticateUser */
/* ────────────────────────────────────────────── */

export const authenticateUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const startTime = Date.now();
  
  // Get Clerk authentication
  const auth = getAuth(req);
  const { userId: clerkId, sessionId } = auth;

  // Log authentication attempt (no session token in logs)
  console.log(`[AUTH] ${req.method} ${req.path} — clerkId: ${clerkId ? "present" : "none"}`);

  if (!clerkId) {
    console.warn(`[AUTH] ❌ No Clerk ID - ${req.method} ${req.path}`);
    res.status(401).json({ 
      success: false, 
      message: "Authentication required",
      code: "NO_AUTH",
    });
    return;
  }

  try {
    // Try cache first (optional - comment out if you don't want caching)
    let authUser = getCachedUser(clerkId);
    
    if (!authUser) {
      // Fetch from database
      const user = await getDb().query.users.findFirst({
        where: eq(users.clerkId, clerkId),
      });

      if (!user) {
        console.warn(`[AUTH] ❌ User not synced - clerkId: ${clerkId}`);
        res.status(401).json({
          success: false,
          message: "User not synced. Please log out and log back in.",
          code: "USER_NOT_SYNCED",
        });
        return;
      }

      if (user.banned) {
        console.warn(`[AUTH] ❌ Banned user attempted access - clerkId: ${clerkId}`);
        res.status(403).json({
          success: false,
          message: "This account has been suspended. Contact support for assistance.",
          code: "USER_BANNED",
        });
        return;
      }

      authUser = toAuthUser(user);
      
      // Cache the user (optional)
      setCachedUser(clerkId, authUser);
    }

    // Attach user to request
    req.authUser = authUser;

    // Log successful authentication
    const duration = Date.now() - startTime;
    console.log(`[AUTH] ✅ Authenticated user: ${authUser.email} (${duration}ms)`);

    next();
  } catch (err) {
    const duration = Date.now() - startTime;
    console.error(`[AUTH] ❌ Error (${duration}ms):`, {
      clerkId,
      path: req.path,
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    
    res.status(500).json({ 
      success: false, 
      message: "Authentication error. Please try again.",
      code: "AUTH_ERROR",
    });
  }
};

/* ────────────────────────────────────────────── */
/* Optional: Admin-only middleware */
/* ────────────────────────────────────────────── */

export const requireAdmin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.authUser) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
      code: "NO_AUTH",
    });
    return;
  }

  // Check if user has admin role (add 'role' field to your schema)
  // For now, checking if email matches admin email from env
  const adminEmails = process.env.ADMIN_EMAILS?.split(',').map((e) => e.trim().toLowerCase()) ?? [];
  const isAdmin = adminEmails.includes(req.authUser.email.toLowerCase());

  if (!isAdmin) {
    console.warn(`[AUTH] ❌ Non-admin user attempted admin action: ${req.authUser.email}`);
    res.status(403).json({
      success: false,
      message: "Admin access required",
      code: "FORBIDDEN",
    });
    return;
  }

  console.log(`[AUTH] ✅ Admin authenticated: ${req.authUser.email}`);
  next();
};

/* ────────────────────────────────────────────── */
/* Optional: Rate limit helper */
/* ────────────────────────────────────────────── */

const requestCounts = new Map<string, { count: number; resetAt: number }>();

export const checkRateLimit = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.authUser) {
    next();
    return;
  }

  const userId = req.authUser.id;
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute
  const maxRequests = 100; // 100 requests per minute

  const userLimit = requestCounts.get(userId);

  if (!userLimit || now > userLimit.resetAt) {
    requestCounts.set(userId, {
      count: 1,
      resetAt: now + windowMs,
    });
    next();
    return;
  }

  if (userLimit.count >= maxRequests) {
    const resetIn = Math.ceil((userLimit.resetAt - now) / 1000);
    console.warn(`[RATE LIMIT] User ${req.authUser.email} exceeded rate limit`);
    
    res.status(429).json({
      success: false,
      message: `Too many requests. Try again in ${resetIn} seconds.`,
      code: "RATE_LIMIT_EXCEEDED",
      retryAfter: resetIn,
    });
    return;
  }

  userLimit.count++;
  next();
};