// src/controllers/dealController.ts
import { Request, Response } from "express";
import { eq, sql, asc }     from "drizzle-orm";
import { getDb }             from "../db/client";
import { deals, type NewDeal } from "../db/schema";

function safeUrl(value: unknown): string {
  if (!value) return "#";
  try {
    const parsed = new URL(String(value).trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "#";
    return parsed.href;
  } catch {
    return "#";
  }
}

// ── GET /api/deals (public) ───────────────────────────────────────────────────
export const getDeals = async (_req: Request, res: Response): Promise<void> => {
  try {
    const rows = await getDb()
      .select()
      .from(deals)
      .where(eq(deals.isActive, true))
      .orderBy(asc(deals.sortOrder));

    res.json({ success: true, count: rows.length, deals: rows });
  } catch (error) {
    console.error("❌ getDeals error:", error);
    res.status(500).json({ success: false, message: "Error fetching deals" });
  }
};

// ── GET /api/deals/all (admin) ────────────────────────────────────────────────
export const getAllDeals = async (_req: Request, res: Response): Promise<void> => {
  try {
    const rows = await getDb()
      .select()
      .from(deals)
      .orderBy(asc(deals.sortOrder));

    res.json({ success: true, count: rows.length, deals: rows });
  } catch (error) {
    console.error("❌ getAllDeals error:", error);
    res.status(500).json({ success: false, message: "Error fetching deals" });
  }
};

// ── POST /api/deals (admin) ───────────────────────────────────────────────────
export const createDeal = async (req: Request, res: Response): Promise<void> => {
  try {
    const { logo, logoColor, off, retailer, cat, desc, code, url, hot, sortOrder } = req.body;

    if (!logo || !off || !retailer || !cat || !desc) {
      res.status(400).json({ success: false, message: "logo, off, retailer, cat, desc are required" });
      return;
    }

    const data: NewDeal = {
      logo:      String(logo).trim(),
      logoColor: logoColor ? String(logoColor).trim() : "#1a1a1a",
      off:       String(off).trim(),
      retailer:  String(retailer).trim(),
      cat:       String(cat).trim(),
      desc:      String(desc).trim(),
      code:      code ? String(code).trim() : null,
      url:       safeUrl(url),
      hot:       hot  ?? false,
      isActive:  true,
      sortOrder: sortOrder ? Number(sortOrder) : 0,
    };

    const [created] = await getDb().insert(deals).values(data).returning();
    console.log("✅ Deal created:", created.dealId);
    res.status(201).json({ success: true, deal: created });
  } catch (error) {
    console.error("❌ createDeal error:", error);
    res.status(500).json({ success: false, message: "Error creating deal" });
  }
};

// ── PATCH /api/deals/:id (admin) ──────────────────────────────────────────────
export const updateDeal = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id).trim();
    const { logo, logoColor, off, retailer, cat, desc, code, url, hot, isActive, sortOrder } = req.body;

    // Whitelist fields — never spread req.body directly into DB
    const updateData: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (logo      !== undefined) updateData.logo      = String(logo).trim();
    if (logoColor !== undefined) updateData.logoColor = String(logoColor).trim();
    if (off       !== undefined) updateData.off       = String(off).trim();
    if (retailer  !== undefined) updateData.retailer  = String(retailer).trim();
    if (cat       !== undefined) updateData.cat       = String(cat).trim();
    if (desc      !== undefined) updateData.desc      = String(desc).trim();
    if (code      !== undefined) updateData.code      = code ? String(code).trim() : null;
    if (url       !== undefined) updateData.url       = safeUrl(url);
    if (hot       !== undefined) updateData.hot       = Boolean(hot);
    if (isActive  !== undefined) updateData.isActive  = Boolean(isActive);
    if (sortOrder !== undefined) updateData.sortOrder = Number(sortOrder);

    const [updated] = await getDb()
      .update(deals)
      .set(updateData)
      .where(eq(deals.dealId, id))
      .returning();

    if (!updated) {
      res.status(404).json({ success: false, message: "Deal not found" });
      return;
    }

    console.log("✅ Deal updated:", id);
    res.json({ success: true, deal: updated });
  } catch (error) {
    console.error("❌ updateDeal error:", error);
    res.status(500).json({ success: false, message: "Error updating deal" });
  }
};

// ── DELETE /api/deals/:id (admin) ─────────────────────────────────────────────
export const deleteDeal = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id).trim();

    const result = await getDb()
      .delete(deals)
      .where(eq(deals.dealId, id))
      .returning();

    if (result.length === 0) {
      res.status(404).json({ success: false, message: "Deal not found" });
      return;
    }

    console.log("✅ Deal deleted:", id);
    res.json({ success: true, message: "Deal deleted" });
  } catch (error) {
    console.error("❌ deleteDeal error:", error);
    res.status(500).json({ success: false, message: "Error deleting deal" });
  }
};