// src/controllers/affiliateProductController.ts
import { Request, Response } from "express";
import { eq, sql, inArray } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  affiliateProducts,
  type AffiliateProduct,
  type NewAffiliateProduct,
} from "../db/schema";
import { products }   from "../db/schema/products";
import { affiliates } from "../db/schema/affiliates";

// ── Shared join query ─────────────────────────────────────────────────────────
// Reused by GET all and GET by IDs so both return the same shape

const selectWithJoins = () =>
  getDb()
    .select({
      affiliateProductId:  affiliateProducts.affiliateProductId,
      affiliateLink:       affiliateProducts.affiliateLink,
      affiliatePrice:      affiliateProducts.affiliatePrice,
      currency:            affiliateProducts.currency,
      commissionRate:      affiliateProducts.commissionRate,
      commissionAmount:    affiliateProducts.commissionAmount,
      isActive:            affiliateProducts.isActive,
      inStock:             affiliateProducts.inStock,
      stockQuantity:       affiliateProducts.stockQuantity,
      priority:            affiliateProducts.priority,
      clicks:              affiliateProducts.clicks,
      conversions:         affiliateProducts.conversions,
      earnings:            affiliateProducts.earnings,
      networkProductId:    affiliateProducts.networkProductId,
      syncStatus:          affiliateProducts.syncStatus,
      lastSynced:          affiliateProducts.lastSynced,
      productId:           affiliateProducts.productId,
      affiliateId:         affiliateProducts.affiliateId,
      // Joined product fields
      productName:         products.name,
      productImage:        products.imageUrl,
      productPrice:        products.price,
      productBrand:        products.brand,
      productDescription:  products.description,
      // Joined affiliate fields
      affiliateName:       affiliates.name,
      affiliateLogo:       affiliates.logoUrl,
      affiliateSlug:       affiliates.slug,
      disclosureText:      affiliates.disclosureText,
      requiresDisclosure:  affiliates.requiresDisclosure,
    })
    .from(affiliateProducts)
    .leftJoin(products,   eq(affiliateProducts.productId,   products.productId))
    .leftJoin(affiliates, eq(affiliateProducts.affiliateId, affiliates.affiliateId));

/**
 * GET ALL AFFILIATE PRODUCTS
 * GET /api/affiliate-products
 * Query: ?active=true|false
 */
export const getAffiliateProducts = async (req: Request, res: Response): Promise<void> => {
  try {
    const { active } = req.query;

    let rows;
    if (active === "true") {
      rows = await selectWithJoins().where(eq(affiliateProducts.isActive, true));
    } else if (active === "false") {
      rows = await selectWithJoins().where(eq(affiliateProducts.isActive, false));
    } else {
      rows = await selectWithJoins();
    }

    res.json({
      success: true,
      count: rows.length,
      affiliateProducts: rows,
    });
  } catch (error) {
    console.error("❌ getAffiliateProducts error:", error);
    res.status(500).json({ success: false, message: "Error fetching affiliate products" });
  }
};

/**
 * GET AFFILIATE PRODUCTS BY IDS
 * POST /api/affiliate-products/by-ids
 * Body: { ids: string[] }
 * Used by the blog article page to fetch only the linked products
 */
export const getAffiliateProductsByIds = async (req: Request, res: Response): Promise<void> => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      res.json({ success: true, count: 0, affiliateProducts: [] });
      return;
    }

    const rows = await selectWithJoins().where(
      inArray(affiliateProducts.affiliateProductId, ids)
    );

    // Preserve the order the admin set them in
    const sorted = ids
      .map(id => rows.find(r => r.affiliateProductId === id))
      .filter(Boolean);

    res.json({
      success: true,
      count: sorted.length,
      affiliateProducts: sorted,
    });
  } catch (error) {
    console.error("❌ getAffiliateProductsByIds error:", error);
    res.status(500).json({ success: false, message: "Error fetching affiliate products by IDs" });
  }
};

/**
 * GET SINGLE AFFILIATE PRODUCT
 * GET /api/affiliate-products/:id
 */
export const getAffiliateProductById = async (req: Request, res: Response): Promise<void> => {
  try {
   const id = String(req.params.id).trim();

    if (!id) {
      res.status(400).json({ success: false, message: "Invalid affiliate product ID" });
      return;
    }

    const [row] = await selectWithJoins().where(
      eq(affiliateProducts.affiliateProductId, String(id.trim()))
    );

    if (!row) {
      res.status(404).json({ success: false, message: "Affiliate product not found" });
      return;
    }

    res.json({ success: true, affiliateProduct: row });
  } catch (error) {
    console.error("❌ getAffiliateProductById error:", error);
    res.status(500).json({ success: false, message: "Error fetching affiliate product" });
  }
};

/**
 * CREATE AFFILIATE PRODUCT
 * POST /api/affiliate-products
 */
export const createAffiliateProduct = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      productId,
      affiliateId,
      affiliateLink,
      networkProductId,
      affiliatePrice,
      currency,
      commissionRate,
      commissionAmount,
      inStock,
      stockQuantity,
      metadata,
      priority,
    } = req.body;

    if (!productId || !affiliateId || !affiliateLink) {
      res.status(400).json({
        success: false,
        message: "productId, affiliateId and affiliateLink are required",
      });
      return;
    }

    // Affiliate link must be a valid absolute URL (http or https)
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(String(affiliateLink));
    } catch {
      res.status(400).json({
        success: false,
        message: "affiliateLink must be a valid URL (e.g. https://partner.com/product)",
      });
      return;
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      res.status(400).json({
        success: false,
        message: "affiliateLink must start with https:// or http://",
      });
      return;
    }

    const affiliateProductId = crypto.randomUUID();

    const data: NewAffiliateProduct = {
      affiliateProductId,
      productId:        String(productId),
      affiliateId:      String(affiliateId),
      affiliateLink:    String(affiliateLink),
      networkProductId: networkProductId  ?? null,
      affiliatePrice:   affiliatePrice    ? Number(affiliatePrice)   : null,
      currency:         currency          ?? "USD",
      commissionRate:   commissionRate    ? Number(commissionRate)   : null,
      commissionAmount: commissionAmount  ? Number(commissionAmount) : null,
      inStock:          inStock           ?? true,
      stockQuantity:    stockQuantity     ? Number(stockQuantity)    : null,
      metadata:         metadata          ?? null,
      priority:         priority          ? Number(priority)         : 0,
      isActive:         true,
    };

    const [created] = await getDb()
      .insert(affiliateProducts)
      .values(data)
      .returning();

    console.log("✅ Affiliate product created:", created.affiliateProductId);

    res.status(201).json({
      success: true,
      message: "Affiliate product created successfully",
      affiliateProduct: created,
    });
  } catch (error) {
    console.error("❌ createAffiliateProduct error:", error);
    res.status(500).json({ success: false, message: "Error creating affiliate product" });
  }
};

/**
 * UPDATE AFFILIATE PRODUCT
 * PATCH /api/affiliate-products/:id
 */
export const updateAffiliateProduct = async (req: Request, res: Response): Promise<void> => {
  try {
  const id = String(req.params.id).trim();
    const updates = req.body;

    if (!id) {
      res.status(400).json({ success: false, message: "Invalid affiliate product ID" });
      return;
    }

    const updateData: Partial<NewAffiliateProduct> = {
      ...updates,
      updatedAt: sql`CURRENT_TIMESTAMP` as any,
    };

    delete (updateData as any).affiliateProductId;
    delete (updateData as any).createdAt;

    const [updated] = await getDb()
      .update(affiliateProducts)
      .set(updateData)
      .where(eq(affiliateProducts.affiliateProductId, String(id.trim())))
      .returning();

    if (!updated) {
      res.status(404).json({ success: false, message: "Affiliate product not found" });
      return;
    }

    console.log("✅ Affiliate product updated:", updated.affiliateProductId);

    res.json({
      success: true,
      message: "Affiliate product updated successfully",
      affiliateProduct: updated,
    });
  } catch (error) {
    console.error("❌ updateAffiliateProduct error:", error);
    res.status(500).json({ success: false, message: "Error updating affiliate product" });
  }
};

/**
 * DELETE AFFILIATE PRODUCT
 * DELETE /api/affiliate-products/:id
 */
export const deleteAffiliateProduct = async (req: Request, res: Response): Promise<void> => {
  try {
    
const id = String(req.params.id).trim();
    if (!id) {
      res.status(400).json({ success: false, message: "Invalid affiliate product ID" });
      return;
    }

    const result = await getDb()
      .delete(affiliateProducts)
      .where(eq(affiliateProducts.affiliateProductId, String(id.trim())))
      .returning();

    if (result.length === 0) {
      res.status(404).json({ success: false, message: "Affiliate product not found" });
      return;
    }

    console.log("✅ Affiliate product deleted:", id);

    res.json({ success: true, message: "Affiliate product deleted successfully" });
  } catch (error) {
    console.error("❌ deleteAffiliateProduct error:", error);
    res.status(500).json({ success: false, message: "Error deleting affiliate product" });
  }
};

/**
 * TRACK CLICK
 * POST /api/affiliate-products/:id/click
 * Called when a user clicks a product card — increments click counters
 */
export const trackClick = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Get the affiliate ID before updating
    const [ap] = await getDb()
      .select({ affiliateId: affiliateProducts.affiliateId })
      .from(affiliateProducts)
      .where(eq(affiliateProducts.affiliateProductId, String(id)))
      .limit(1);

    if (!ap) {
      res.status(404).json({ success: false, message: "Affiliate product not found" });
      return;
    }

    // Increment both counters in parallel
    await Promise.all([
      getDb()
        .update(affiliateProducts)
        .set({ clicks: sql`${affiliateProducts.clicks} + 1` })
        .where(eq(affiliateProducts.affiliateProductId, String(id))),
      getDb()
        .update(affiliates)
        .set({ totalClicks: sql`${affiliates.totalClicks} + 1` })
        .where(eq(affiliates.affiliateId, ap.affiliateId)),
    ]);

    res.json({ success: true });
  } catch (error) {
    console.error("❌ trackClick error:", error);
    res.status(500).json({ success: false, message: "Error tracking click" });
  }
};