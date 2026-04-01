// src/controllers/productAffiliateController.ts
// FIXED: Proper Drizzle query building - type assertion for where() after leftJoin()
import { Request, Response } from "express";
import { eq, and, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  affiliateProducts,
  affiliates,
  products,
  type AffiliateProduct,
  type NewAffiliateProduct,
} from "../db/schema";
import { nanoid } from "nanoid";

/**
 * GET PRODUCT AFFILIATES
 */
export const getProductAffiliates = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { productId, affiliateId, active } = req.query;

    // Build conditions first
    const conditions = [];
    
    if (productId) {
      conditions.push(eq(affiliateProducts.productId, String(productId)));
    }

    if (affiliateId) {
      conditions.push(eq(affiliateProducts.affiliateId, String(affiliateId)));
    }

    if (active === "true") {
      conditions.push(eq(affiliateProducts.isActive, true));
    }

    // ═══════════════════════════════════════════════════════════
    // FIXED: Type assertion when calling .where() after .leftJoin()
    // ═══════════════════════════════════════════════════════════
    const baseQuery = db
      .select({
        productAffiliate: affiliateProducts,
        affiliate: affiliates,
        product: products,
      })
      .from(affiliateProducts)
      .leftJoin(affiliates, eq(affiliateProducts.affiliateId, affiliates.affiliateId))
      .leftJoin(products, eq(affiliateProducts.productId, products.productId));

    // Apply where clause if conditions exist
    const rows = conditions.length > 0
      ? await (baseQuery.where(and(...conditions)) as any)
      : await baseQuery;

    res.json({
      success: true,
      count: rows.length,
      productAffiliates: rows,
    });
  } catch (error) {
    console.error("❌ getProductAffiliates error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to load product affiliates. Please try again.",
      code: "GET_PRODUCT_AFFILIATES_ERROR"
    });
  }
};

/**
 * GET SINGLE PRODUCT AFFILIATE
 */
export const getProductAffiliateById = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;

    const [result] = await db
      .select({
        productAffiliate: affiliateProducts,
        affiliate: affiliates,
        product: products,
      })
      .from(affiliateProducts)
      .leftJoin(affiliates, eq(affiliateProducts.affiliateId, affiliates.affiliateId))
      .leftJoin(products, eq(affiliateProducts.productId, products.productId))
      .where(eq(affiliateProducts.affiliateProductId, String(id)))
      .limit(1);

    if (!result) {
      res.status(404).json({
        success: false,
        message: "Product affiliate not found",
      });
      return;
    }

    res.json({
      success: true,
      productAffiliate: result,
    });
  } catch (error) {
    console.error("❌ getProductAffiliateById error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to load affiliate information. Please try again.",
      code: "GET_PRODUCT_AFFILIATE_ERROR"
    });
  }
};

/**
 * CREATE PRODUCT AFFILIATE LINK
 */
export const createProductAffiliate = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const {
      productId,
      affiliateId,
      networkProductId,
      affiliateLink,
      affiliatePrice,
      currency,
      commissionRate,
      commissionAmount,
      inStock,
      stockQuantity,
      priority,
      metadata,
    } = req.body;

    if (!productId || productId.trim() === "") {
      res.status(400).json({
        success: false,
        message: "Product ID is required",
      });
      return;
    }

    if (!affiliateId || affiliateId.trim() === "") {
      res.status(400).json({
        success: false,
        message: "Affiliate ID is required",
      });
      return;
    }

    if (!affiliateLink || affiliateLink.trim() === "") {
      res.status(400).json({
        success: false,
        message: "Affiliate link is required",
      });
      return;
    }

    // Verify product exists
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.productId, productId.trim()))
      .limit(1);

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    // Verify affiliate exists
    const [affiliate] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.affiliateId, affiliateId.trim()))
      .limit(1);

    if (!affiliate) {
      res.status(404).json({
        success: false,
        message: "Affiliate not found",
      });
      return;
    }

    const productAffiliateData: NewAffiliateProduct = {
      affiliateProductId: nanoid(),
      productId: productId.trim(),
      affiliateId: affiliateId.trim(),
      networkProductId: networkProductId?.trim() || null,
      affiliateLink: affiliateLink.trim(),
      affiliatePrice: affiliatePrice ? Number(affiliatePrice) : null,
      currency: currency?.trim() || "USD",
      commissionRate: commissionRate ? Number(commissionRate) : null,
      commissionAmount: commissionAmount ? Number(commissionAmount) : null,
      inStock: inStock !== false,
      stockQuantity: stockQuantity ? Number(stockQuantity) : null,
      priority: priority ? Number(priority) : 0,
      metadata: metadata || null,
      isActive: true,
    };

    const [newProductAffiliate] = await db
      .insert(affiliateProducts)
      .values(productAffiliateData)
      .returning();

    console.log("✅ Product affiliate created:", newProductAffiliate.affiliateProductId);

    res.status(201).json({
      success: true,
      message: "Product affiliate link created successfully",
      productAffiliate: newProductAffiliate,
    });
  } catch (error) {
    console.error("❌ createProductAffiliate error:", error);

    if (error instanceof Error && error.message.includes("UNIQUE constraint")) {
      res.status(409).json({
        success: false,
        message: "This product is already linked to this affiliate",
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to create affiliate link. Please verify your inputs and try again.",
      code: "CREATE_PRODUCT_AFFILIATE_ERROR"
    });
  }
};

/**
 * UPDATE PRODUCT AFFILIATE
 */
export const updateProductAffiliate = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;
    const updates = req.body;

    if (!id || typeof id !== "string" || !id.trim()) {
      res.status(400).json({
        success: false,
        message: "Invalid product affiliate ID",
      });
      return;
    }

    const updateData: Partial<NewAffiliateProduct> = {
      ...updates,
      updatedAt: sql`CURRENT_TIMESTAMP` as any,
    };

    // Remove fields that shouldn't be updated
    delete (updateData as any).affiliateProductId;
    delete (updateData as any).createdAt;

    const [updated] = await db
      .update(affiliateProducts)
      .set(updateData)
      .where(eq(affiliateProducts.affiliateProductId, String(id.trim())))
      .returning();

    if (!updated) {
      res.status(404).json({
        success: false,
        message: "Product affiliate not found",
      });
      return;
    }

    console.log("✅ Product affiliate updated:", updated.affiliateProductId);

    res.json({
      success: true,
      message: "Product affiliate updated successfully",
      productAffiliate: updated,
    });
  } catch (error) {
    console.error("❌ updateProductAffiliate error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to update affiliate information. Please try again.",
      code: "UPDATE_PRODUCT_AFFILIATE_ERROR"
    });
  }
};

/**
 * DELETE PRODUCT AFFILIATE
 */
export const deleteProductAffiliate = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;

    if (!id || typeof id !== "string" || !id.trim()) {
      res.status(400).json({
        success: false,
        message: "Invalid product affiliate ID",
      });
      return;
    }

    const result = await db
      .delete(affiliateProducts)
      .where(eq(affiliateProducts.affiliateProductId, String(id.trim())))
      .returning();

    if (result.length === 0) {
      res.status(404).json({
        success: false,
        message: "Product affiliate not found",
      });
      return;
    }

    console.log("✅ Product affiliate deleted:", id);

    res.json({
      success: true,
      message: "Product affiliate deleted successfully",
    });
  } catch (error) {
    console.error("❌ deleteProductAffiliate error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to delete affiliate. Please try again.",
      code: "DELETE_PRODUCT_AFFILIATE_ERROR"
    });
  }
};

/**
 * TRACK CLICK
 */
export const trackClick = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;

    const [updated] = await db
      .update(affiliateProducts)
      .set({
        clicks: sql`${affiliateProducts.clicks} + 1`,
        updatedAt: sql`CURRENT_TIMESTAMP` as any,
      })
      .where(eq(affiliateProducts.affiliateProductId, String(id)))
      .returning();

    if (!updated) {
      res.status(404).json({
        success: false,
        message: "Product affiliate not found",
      });
      return;
    }

    // Also update affiliate total clicks
    await db
      .update(affiliates)
      .set({
        totalClicks: sql`${affiliates.totalClicks} + 1`,
      })
      .where(eq(affiliates.affiliateId, updated.affiliateId));

    res.json({
      success: true,
      message: "Click tracked",
      redirectUrl: updated.affiliateLink,
    });
  } catch (error) {
    console.error("❌ trackClick error:", error);
    res.status(500).json({
      success: false,
      message: "We couldn't process your request right now. Please try clicking again.",
      code: "TRACK_CLICK_ERROR"
    });
  }
};

/**
 * GET BEST PRICE FOR PRODUCT
 */
export const getBestPrice = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { productId } = req.params;

    const [bestAffiliate] = await db
      .select({
        productAffiliate: affiliateProducts,
        affiliate: affiliates,
      })
      .from(affiliateProducts)
      .leftJoin(affiliates, eq(affiliateProducts.affiliateId, affiliates.affiliateId))
      .where(
        and(
          eq(affiliateProducts.productId, String(productId)),
          eq(affiliateProducts.isActive, true)
        )
      )
      .orderBy(sql`${affiliateProducts.affiliatePrice} ASC`)
      .limit(1);

    if (!bestAffiliate) {
      res.status(404).json({
        success: false,
        message: "No affiliate products found",
      });
      return;
    }

    res.json({
      success: true,
      bestPrice: bestAffiliate,
    });
  } catch (error) {
    console.error("❌ getBestPrice error:", error);
    res.status(500).json({
      success: false,
      message: "We couldn't find pricing information right now. Please try again.",
      code: "GET_BEST_PRICE_ERROR"
    });
  }
};
