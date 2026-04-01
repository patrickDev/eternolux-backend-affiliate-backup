import cors from "cors";

const ALLOWED_ORIGINS = [
  // ── Local development ───────────────────────────────────────────────────
  "http://localhost:3000",     // Next.js dev server (alternate port)
  "http://localhost:8787",        // Wrangler local backend

  // ── Cloudflare preview deployments ──────────────────────────────────────
  "https://eternolux.pages.dev",  // Cloudflare Pages default domain
  /^https:\/\/.*\.eternolux\.pages\.dev$/,  // branch/preview deployments

  // ── Production ───────────────────────────────────────────────────────────
  "https://eternolux.com",
  "https://www.eternolux.com",
  
  // ── Clerk domains (for authentication callbacks) ─────────────────────────
  "https://clerk.eternolux.com",
  "https://clerk.accounts.dev",
  /^https:\/\/.*\.clerk\.accounts\.dev$/,
  /^https:\/\/.*\.clerk\.com$/,
];

export const corsMiddleware = cors({
  origin: (origin, callback) => {
    // No Origin header = server-to-server call (Next.js SSR, scripts).
    // These bypass CORS by design; actual endpoint security is handled
    // by authentication middleware (Clerk + API key).
    if (!origin) return callback(null, true);

    const allowed = ALLOWED_ORIGINS.some((o) =>
      typeof o === "string" ? o === origin : o.test(origin)
    );

    if (allowed) return callback(null, true);

    console.warn(`[CORS] Blocked request from: ${origin}`);
    callback(new Error(`CORS policy: origin ${origin} is not allowed`));
  },

  // Without this the browser strips cookies from cross-origin requests
  credentials: true,

  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

  allowedHeaders: [
    "Content-Type",
    "Authorization",              // Bearer token fallback for server-to-server
    "X-User-Id",                  // forwarded by Next.js after verifying session
    "X-User-Email",               // forwarded by Next.js alongside X-User-Id
    "X-Internal-Key",             // shared secret for internal Next.js → Express calls
    "Cookie",                     // explicit — some proxies strip this without it
    
    // ── Clerk authentication headers ────────────────────────────────────────
    "clerk-session-token",        // Clerk session token
    "clerk-jwt-token",            // Clerk JWT token
    "clerk-request-id",           // Clerk request tracking
    "x-clerk-auth-status",        // Clerk auth status
    "x-clerk-auth-reason",        // Clerk auth reason (for debugging)
    "x-clerk-session-id",         // Clerk session identifier
    
    // ── Additional security headers ─────────────────────────────────────────
    "X-Requested-With",           // AJAX request identifier
    "Accept",                     // Content negotiation
    "Accept-Language",            // i18n support
    "Origin",                     // CORS origin
    "Referer",                    // Request source
  ],

  // Expose these so the browser can read them (e.g. for pagination headers)
  exposedHeaders: [
    "X-Total-Count", 
    "X-Page",
    "X-RateLimit-Limit",          // Rate limiting info
    "X-RateLimit-Remaining",
    "X-RateLimit-Reset",
    "X-Request-Id",               // Request tracking
  ],

  // Cache preflight response for 24 hours — reduces OPTIONS round-trips
  maxAge: 86400,

  // Explicitly set success status for OPTIONS
  optionsSuccessStatus: 204,
  
  // Continue to next middleware on successful OPTIONS
  preflightContinue: false,
});