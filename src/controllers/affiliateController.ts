// src/controllers/affiliateController.ts
// FIXED: No query reassignment to avoid TypeScript errors

import { Request, Response } from "express";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { affiliates, type Affiliate, type NewAffiliate } from "../db/schema";

/**
 * GET ALL AFFILIATES
 * GET /api/affiliates
 */
export const getAffiliates = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { active } = req.query;
    let rows;

    if (active === "true") {
      rows = await db
        .select()
        .from(affiliates)
        .where(eq(affiliates.isActive, true));
    } else if (active === "false") {
      rows = await db
        .select()
        .from(affiliates)
        .where(eq(affiliates.isActive, false));
    } else {
      rows = await db.select().from(affiliates);
    }

    res.json({
      success: true,
      count: rows.length,
      affiliates: rows,
    });
  } catch (error) {
    console.error("❌ getAffiliates error:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching affiliates",
    });
  }
};

/**
 * GET SINGLE AFFILIATE BY ID
 * GET /api/affiliates/:id
 */
export const getAffiliateById = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;

    if (!id || typeof id !== "string" || !id.trim()) {
      res.status(400).json({
        success: false,
        message: "Invalid affiliate ID",
      });
      return;
    }

    const [affiliate] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.affiliateId, String(id.trim())))  // ← Added String()
      .limit(1);

    if (!affiliate) {
      res.status(404).json({
        success: false,
        message: "Affiliate not found",
      });
      return;
    }

    res.json({
      success: true,
      affiliate,
    });
  } catch (error) {
    console.error("❌ getAffiliateById error:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching affiliate",
    });
  }
};

/**
 * CREATE AFFILIATE
 * POST /api/affiliates
 */
export const createAffiliate = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const {
      name,
      slug,
      description,
      logoUrl,
      brandColor,
      defaultCommissionRate,
      defaultCommissionType,
      apiKey,
      apiSecret,
      trackingTag,
      baseUrl,
      affiliateLinkPattern,
      supportsPriceSync,
      supportsInventorySync,
      requiresDisclosure,
      disclosureText,
      settings,
      supportEmail,
      supportUrl,
    } = req.body;

    // Validate required fields
    if (!name || name.trim() === "") {
      res.status(400).json({
        success: false,
        message: "Affiliate name is required",
      });
      return;
    }

    if (!slug || slug.trim() === "") {
      res.status(400).json({
        success: false,
        message: "Affiliate slug is required",
      });
      return;
    }

    // Generate affiliate ID from slug
    const affiliateId = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");

    const affiliateData: NewAffiliate = {
      affiliateId,
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      description: description?.trim() || null,
      logoUrl: logoUrl?.trim() || null,
      brandColor: brandColor?.trim() || null,
      defaultCommissionRate: defaultCommissionRate ? Number(defaultCommissionRate) : null,
      defaultCommissionType: defaultCommissionType || "percentage",
      apiKey: apiKey?.trim() || null,
      apiSecret: apiSecret?.trim() || null,
      trackingTag: trackingTag?.trim() || null,
      baseUrl: baseUrl?.trim() || null,
      affiliateLinkPattern: affiliateLinkPattern?.trim() || null,
      supportsPriceSync: supportsPriceSync === true,
      supportsInventorySync: supportsInventorySync === true,
      requiresDisclosure: requiresDisclosure === true,
      disclosureText: disclosureText?.trim() || null,
      settings: settings || null,
      supportEmail: supportEmail?.trim() || null,
      supportUrl: supportUrl?.trim() || null,
      isActive: true,
    };

    const [newAffiliate] = await db
      .insert(affiliates)
      .values(affiliateData)
      .returning();

    console.log("✅ Affiliate created:", newAffiliate.affiliateId);

    res.status(201).json({
      success: true,
      message: "Affiliate created successfully",
      affiliate: newAffiliate,
    });
  } catch (error) {
    console.error("❌ createAffiliate error:", error);

    if (error instanceof Error && error.message.includes("UNIQUE constraint")) {
      res.status(409).json({
        success: false,
        message: "Affiliate with this ID or slug already exists",
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Error creating affiliate",
    });
  }
};

/**
 * UPDATE AFFILIATE
 * PATCH /api/affiliates/:id
 */
export const updateAffiliate = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;
    const updates = req.body;

    if (!id || typeof id !== "string" || !id.trim()) {
      res.status(400).json({
        success: false,
        message: "Invalid affiliate ID",
      });
      return;
    }

    const updateData: Partial<NewAffiliate> = {
      ...updates,
      updatedAt: sql`CURRENT_TIMESTAMP` as any,
    };

    // Remove fields that shouldn't be updated
    delete (updateData as any).affiliateId;
    delete (updateData as any).createdAt;

    const [updatedAffiliate] = await db
      .update(affiliates)
      .set(updateData)
      .where(eq(affiliates.affiliateId, String(id.trim())))  // ← Added String()
      .returning();

    if (!updatedAffiliate) {
      res.status(404).json({
        success: false,
        message: "Affiliate not found",
      });
      return;
    }

    console.log("✅ Affiliate updated:", updatedAffiliate.affiliateId);

    res.json({
      success: true,
      message: "Affiliate updated successfully",
      affiliate: updatedAffiliate,
    });
  } catch (error) {
    console.error("❌ updateAffiliate error:", error);

    if (error instanceof Error && error.message.includes("UNIQUE constraint")) {
      res.status(409).json({
        success: false,
        message: "Affiliate with this slug already exists",
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Error updating affiliate",
    });
  }
};

/**
 * DELETE AFFILIATE
 * DELETE /api/affiliates/:id
 */
export const deleteAffiliate = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;

    if (!id || typeof id !== "string" || !id.trim()) {
      res.status(400).json({
        success: false,
        message: "Invalid affiliate ID",
      });
      return;
    }

    const result = await db
      .delete(affiliates)
      .where(eq(affiliates.affiliateId, String(id.trim())))  // ← Added String()
      .returning();

    if (result.length === 0) {
      res.status(404).json({
        success: false,
        message: "Affiliate not found",
      });
      return;
    }

    console.log("✅ Affiliate deleted:", id);

    res.json({
      success: true,
      message: "Affiliate deleted successfully",
    });
  } catch (error) {
    console.error("❌ deleteAffiliate error:", error);
    res.status(500).json({
      success: false,
      message: "Error deleting affiliate",
    });
  }
};

/**
 * GET AFFILIATE STATS
 * GET /api/affiliates/:id/stats
 */
export const getAffiliateStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const db = getDb();
    const { id } = req.params;

    const [affiliate] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.affiliateId, String(id)))  // ← Added String()
      .limit(1);

    if (!affiliate) {
      res.status(404).json({
        success: false,
        message: "Affiliate not found",
      });
      return;
    }

    res.json({
      success: true,
      stats: {
        affiliateId: affiliate.affiliateId,
        name: affiliate.name,
        totalClicks: affiliate.totalClicks,
        totalConversions: affiliate.totalConversions,
        totalEarnings: affiliate.totalEarnings,
        conversionRate: affiliate.totalClicks > 0
          ? ((affiliate.totalConversions / affiliate.totalClicks) * 100).toFixed(2)
          : 0,
        avgEarningsPerConversion: affiliate.totalConversions > 0
          ? (affiliate.totalEarnings / affiliate.totalConversions).toFixed(2)
          : 0,
      },
    });
  } catch (error) {
    console.error("❌ getAffiliateStats error:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching affiliate stats",
    });
  }
};