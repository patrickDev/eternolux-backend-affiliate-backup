// src/controllers/userController.ts
import { Request, Response } from "express";
import { getDb }                from "../db/client";
import { users }             from "../db/schema";
import { eq }                from "drizzle-orm";
import { getAuth }           from "@clerk/express";

interface SavedAddress {
  id: string; label: string; line1: string;
  city: string; state: string; zip: string; isDefault: boolean;
}

function parseAddresses(raw: string | null | undefined): SavedAddress[] {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

// ── GET /api/users/me ─────────────────────────────────────────────────────────
export async function getUserProfile(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();
    const user = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });

    if (!user) {
      res.status(404).json({ success: false, message: "User not found — call /api/register/sync first" });
      return;
    }

    const { addresses: raw, ...fields } = user;
    res.status(200).json({ success: true, data: { ...fields, addresses: parseAddresses(raw) } });
  } catch (err: any) {
    console.error("❌ GET /users/me:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── PATCH /api/users/me ───────────────────────────────────────────────────────
// Only updates backend-owned fields. Name/email stay in Clerk.
export async function updateMe(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const { phone, address, city, state, zip } = req.body;
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (phone   !== undefined) patch.phone   = phone   || null;
    if (address !== undefined) patch.address = address || null;
    if (city    !== undefined) patch.city    = city    || null;
    if (state   !== undefined) patch.state   = state   || null;
    if (zip     !== undefined) patch.zip     = zip     || null;

    const database = getDb();
    await database.update(users).set(patch).where(eq(users.clerkId, clerkId));

    const updated = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });
    const { addresses: raw, ...fields } = updated!;
    res.json({ success: true, data: { ...fields, addresses: parseAddresses(raw) } });
  } catch (err: any) {
    console.error("❌ PATCH /users/me:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── GET /api/users/addresses ──────────────────────────────────────────────────
export async function getAddresses(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const database = getDb();
    const user = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });
    res.json({ success: true, data: parseAddresses(user?.addresses) });
  } catch (err: any) {
    console.error("❌ GET /users/addresses:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── POST /api/users/addresses ─────────────────────────────────────────────────
export async function addAddress(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const { label, line1, city, state, zip, isDefault } = req.body;
    if (!line1 || !city || !state || !zip) {
      res.status(400).json({ success: false, message: "line1, city, state and zip are required" });
      return;
    }

    const database = getDb();
    const user     = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });
    const existing = parseAddresses(user?.addresses);

    const newAddress: SavedAddress = {
      id:        crypto.randomUUID(),
      label:     label?.trim() ?? "",
      line1:     line1.trim(),
      city:      city.trim(),
      state:     state.toUpperCase().trim(),
      zip:       zip.trim(),
      isDefault: isDefault ?? existing.length === 0,
    };

    const updated = existing.map((a) => ({
      ...a,
      isDefault: newAddress.isDefault ? false : a.isDefault,
    }));
    updated.push(newAddress);

    await database
      .update(users)
      .set({ addresses: JSON.stringify(updated), updatedAt: new Date() })
      .where(eq(users.clerkId, clerkId));

    res.status(201).json({ success: true, data: newAddress });
  } catch (err: any) {
    console.error("❌ POST /users/addresses:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── PATCH /api/users/addresses/:id/default ────────────────────────────────────
export async function setDefaultAddress(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const { id } = req.params;
    const database = getDb();
    const user     = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });
    const existing = parseAddresses(user?.addresses);

    if (!existing.find((a) => a.id === id)) {
      res.status(404).json({ success: false, message: "Address not found" });
      return;
    }

    const updated = existing.map((a) => ({ ...a, isDefault: a.id === id }));
    await database
      .update(users)
      .set({ addresses: JSON.stringify(updated), updatedAt: new Date() })
      .where(eq(users.clerkId, clerkId));

    res.json({ success: true, data: updated });
  } catch (err: any) {
    console.error("❌ PATCH /users/addresses/:id/default:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── DELETE /api/users/addresses/:id ──────────────────────────────────────────
// Auto-promotes the next address to default if the deleted one was default.
export async function deleteAddress(req: Request, res: Response): Promise<void> {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) { res.status(401).json({ success: false, message: "Not authenticated" }); return; }

    const { id } = req.params;
    const database  = getDb();
    const user      = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });
    const existing   = parseAddresses(user?.addresses);
    const wasDefault = existing.find((a) => a.id === id)?.isDefault ?? false;
    const remaining  = existing.filter((a) => a.id !== id);

    if (wasDefault && remaining.length > 0) remaining[0].isDefault = true;

    await database
      .update(users)
      .set({ addresses: JSON.stringify(remaining), updatedAt: new Date() })
      .where(eq(users.clerkId, clerkId));

    res.json({ success: true, data: remaining });
  } catch (err: any) {
    console.error("❌ DELETE /users/addresses/:id:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── GET /api/users  (admin only) ──────────────────────────────────────────────
export async function getAllUsers(_req: Request, res: Response): Promise<void> {
  try {
    const database = getDb();
    const allUsers = await database.select({
      id:           users.userId,
      clerkId:      users.clerkId,
      email:        users.email,
      firstName:    users.firstName,
      lastName:     users.lastName,
      imageUrl:     users.imageUrl,
      username:     users.username,
      authProvider: users.authProvider,
      banned:       users.banned,
      lastSignInAt: users.lastSignInAt,
      createdAt:    users.createdAt,
    }).from(users);

    res.json({ success: true, data: allUsers, total: allUsers.length });
  } catch (err: any) {
    console.error("❌ GET /users:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── GET /api/users/:clerkId  (admin only) ─────────────────────────────────────
export async function getUserByClerkId(req: Request, res: Response): Promise<void> {
  try {
    const clerkId = req.params.clerkId as string;
    if (!clerkId) {
      res.status(400).json({ success: false, message: "Clerk ID is required" });
      return;
    }

    const database = getDb();
    const user = await database.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
    });

    if (!user) {
      res.status(404).json({ success: false, message: "User not found" });
      return;
    }

    const { addresses: raw, ...fields } = user;
    res.json({ success: true, data: { ...fields, addresses: parseAddresses(raw) } });
  } catch (err: any) {
    console.error("❌ GET /users/:clerkId:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}