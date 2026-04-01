// src/middleware/internalOnly.ts
import { Request, Response, NextFunction } from "express";

/**
 * Middleware: Require API Key OR Clerk Authentication
 * 
 * Checks in this order:
 * 1. X-API-Key header (for internal tools, testing, scripts)
 * 2. Clerk authentication (for authenticated users)
 * 
 * If neither is valid, returns 403 Forbidden
 */
export const requireInternalKey = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Get Cloudflare environment variables
    const env = (req as any).env;
    
    // Get API key from header
    const apiKey = req.headers['x-api-key'] as string;
    
    // ═══════════════════════════════════════════════════════════
    // METHOD 1: Check API Key (for internal/testing)
    // ═══════════════════════════════════════════════════════════
    if (apiKey && env?.INTERNAL_API_KEY && apiKey === env.INTERNAL_API_KEY) {
      return next();
    }

    // ═══════════════════════════════════════════════════════════
    // METHOD 2: Check Clerk Auth (admin users only)
    // ═══════════════════════════════════════════════════════════
    const userId = (req as any).auth?.userId;
    if (userId) {
      const adminEmails = (env?.ADMIN_EMAILS || process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e: string) => e.trim())
        .filter(Boolean);

      // Check Clerk publicMetadata.role or email allowlist
      const claims = (req as any).auth?.sessionClaims as Record<string, any> | undefined;
      const publicMetadata = claims?.publicMetadata as Record<string, any> | undefined;
      const userEmail: string = (claims?.email as string) || '';
      const isAdmin =
        publicMetadata?.role === 'admin' ||
        (userEmail && adminEmails.includes(userEmail));

      if (isAdmin) {
        console.log('✅ Clerk admin authentication SUCCESS');
        return next();
      }

      console.log('❌ Clerk user is not an admin');
      res.status(403).json({
        success: false,
        message: 'Forbidden - Admin access required',
      });
      return;
    }

    // ═══════════════════════════════════════════════════════════
    // NO VALID AUTH - Return 403
    // ═══════════════════════════════════════════════════════════
    console.log('❌ Authentication FAILED - No valid API key or Clerk auth');
    res.status(403).json({
      success: false,
      message: 'Forbidden - Authentication required'
    });
  } catch (error) {
    console.error('❌ Auth middleware error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};