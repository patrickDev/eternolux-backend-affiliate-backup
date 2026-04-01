import { httpServerHandler } from "cloudflare:node";
import { env }               from "cloudflare:workers";
import express, { Request, Response, NextFunction } from "express";
import helmet                from "helmet";

import { corsMiddleware }  from "./middleware/cors";
import { clerkMiddleware } from "./middleware/authenticateUser";
import cookieParser        from "cookie-parser";
import webhookRoutes from "./routes/webhookRoutes";
import productRoutes from "./routes/productRoutes";
import registerRoutes from "./routes/registerRoutes";
import paymentRoutes from "./routes/paymentRoutes";
import { stripeWebhook } from "./controllers/paymentController";
import searchRoutes from "./routes/searchRoutes";
import wishlistRoutes from "./routes/wishlistRoutes";
import orderRoutes from "./routes/orderRoutes";
import cartRoutes from "./routes/cartRoutes";
import userRoutes from "./routes/userRoutes";
import dealRoutes from "./routes/dealRoutes";
import affiliateRoutes from "./routes/affiliateRoutes";
import affiliateProductRoutes from "./routes/affiliateProductRoutes";
import productAffiliateRoutes from "./routes/productAffiliateRoutes";
import blogRoutes        from "./routes/blogRoutes";
import subscriberRoutes  from "./routes/subscriberRoutes";
import contactRoutes     from "./routes/contactRoutes";
import { initDb } from "./db/client";

const app   = express();
const PORT  = 8080;
const cfEnv = env as any;

// Trust Cloudflare's forwarded IP header so req.ip is populated correctly
app.set("trust proxy", 1);

const requiredEnvs = [
  "TURSO_DATABASE_URL",
  "TURSO_AUTH_TOKEN",
  "CLERK_SECRET_KEY",
  "CLERK_WEBHOOK_SECRET",
  "INTERNAL_API_KEY",
];


let initialized = false;
let clerk: ReturnType<typeof clerkMiddleware>;

// Lazy initialization — all operations that may trigger async I/O or timers
// must run inside a request handler, not at global scope
function initialize(cfEnv: any) {
  if (initialized) return;

  for (const key of requiredEnvs) {
    if (!cfEnv[key]) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  if (typeof process !== "undefined" && process.env) {
    Object.assign(process.env, cfEnv);
  }

  initDb(cfEnv);

  clerk = clerkMiddleware({
    publishableKey: cfEnv.CLERK_PUBLISHABLE_KEY ?? cfEnv.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    secretKey:      cfEnv.CLERK_SECRET_KEY,
  });

  initialized = true;
}

// Security headers
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// Health check — no clerk dependency
app.get("/api/health", (_req, res) => {
  res.json({ success: true, ts: new Date().toISOString() });
});

app.use(corsMiddleware);

// Lazy initialization — runs inside first request handler, not at global scope
app.use((_req: Request, _res: Response, next: NextFunction) => {
  try {
    initialize(cfEnv);
  } catch (err) {
    return next(err);
  }
  next();
});

app.use((req: Request, _res: Response, next: NextFunction) => {
  (req as any).env = cfEnv;
  next();
});

app.use("/webhooks", express.raw({ type: "application/json" }), webhookRoutes);
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), stripeWebhook);

app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Public routes
app.use("/api/products",   productRoutes);
app.use("/api/search",     searchRoutes);
app.use("/api/deals",      dealRoutes);
app.use("/api/subscribe",  subscriberRoutes);
app.use("/api/contact",   contactRoutes);

// Affiliate routes
app.use("/api/affiliates",          affiliateRoutes);
app.use("/api/affiliate-products",  affiliateProductRoutes);
app.use("/api/product-affiliates",  productAffiliateRoutes);

// Protected routes — clerk is initialized before this middleware runs
app.use("/api/register",  (req, res, next) => clerk(req, res, next), registerRoutes);
app.use("/api/payments",  (req, res, next) => clerk(req, res, next), paymentRoutes);
app.use("/api/wishlist",  (req, res, next) => clerk(req, res, next), wishlistRoutes);
app.use("/api/orders",    (req, res, next) => clerk(req, res, next), orderRoutes);
app.use("/api/cart",      (req, res, next) => clerk(req, res, next), cartRoutes);
app.use("/api/users",     (req, res, next) => clerk(req, res, next), userRoutes);
app.use("/api/blog",      blogRoutes);

// Error handler
app.use((err: any, _req: Request, res: Response, _next: any) => {
  console.error("❌ Unhandled error:", err?.stack || err);
  res.status(500).json({ success: false, message: "Internal Server Error" });
});

app.listen(PORT);
export default httpServerHandler({ port: PORT });
