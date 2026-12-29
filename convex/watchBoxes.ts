import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthedUser, requireUser, assertOwnUser } from "./lib/auth";
import { isValidLatitude, isValidLongitude } from "./lib/validation";
import {
  isValidWatchBox,
  WATCH_BOX_MAX_PER_USER,
} from "./lib/watchBoxes";

const geomArgs = {
  south: v.number(),
  west: v.number(),
  north: v.number(),
  east: v.number(),
};

function sanitizeName(raw: string | undefined, fallback: string): string {
  const name = (raw ?? "").trim().slice(0, 40);
  return name || fallback;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthedUser(ctx);
    if (!user) return [];
    return await ctx.db
      .query("watchBoxes")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(WATCH_BOX_MAX_PER_USER);
  },
});

export const create = mutation({
  args: {
    name: v.optional(v.string()),
    ...geomArgs,
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (
      !isValidLatitude(args.south) ||
      !isValidLatitude(args.north) ||
      !isValidLongitude(args.west) ||
      !isValidLongitude(args.east) ||
      !isValidWatchBox(args)
    ) {
      throw new Error("Invalid watch box");
    }
    const existing = await ctx.db
      .query("watchBoxes")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(WATCH_BOX_MAX_PER_USER + 1);
    if (existing.length >= WATCH_BOX_MAX_PER_USER) {
      throw new Error("Watch box limit reached");
    }
    const now = Date.now();
    return await ctx.db.insert("watchBoxes", {
      userId: user._id,
      name: sanitizeName(args.name, `Watch ${existing.length + 1}`),
      south: args.south,
      west: args.west,
      north: args.north,
      east: args.east,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const setEnabled = mutation({
  args: {
    watchBoxId: v.id("watchBoxes"),
    enabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get(args.watchBoxId);
    if (!row) throw new Error("Watch box not found");
    assertOwnUser(user._id, row.userId);
    await ctx.db.patch(args.watchBoxId, {
      enabled: args.enabled,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const remove = mutation({
  args: { watchBoxId: v.id("watchBoxes") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get(args.watchBoxId);
    if (!row) throw new Error("Watch box not found");
    assertOwnUser(user._id, row.userId);
    await ctx.db.delete(args.watchBoxId);
    return null;
  },
});
