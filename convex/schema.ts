import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const player = v.object({
  userId: v.string(),
  name: v.string(),
});

const ruleCard = v.object({
  id: v.string(),
  title: v.string(),
  kind: v.union(v.literal("permanent"), v.literal("perTurn"), v.literal("hinder"), v.literal("perPiece")),
  scope: v.union(v.literal("self"), v.literal("enemy")),
  text: v.string(),
});

const activeRule = v.object({
  id: v.string(),
  title: v.string(),
  kind: v.union(v.literal("permanent"), v.literal("perTurn"), v.literal("hinder"), v.literal("perPiece")),
  scope: v.union(v.literal("self"), v.literal("enemy")),
  text: v.string(),
  owner: v.union(v.literal("w"), v.literal("b")),
  target: v.union(v.literal("w"), v.literal("b")),
  createdAt: v.number(),
  remainingTurns: v.optional(v.number()),
  targetSquare: v.optional(v.string()),
  targetSquare2: v.optional(v.string()),
  payload: v.optional(v.string()),
});

export default defineSchema({
  games: defineTable({
    joinCode: v.string(),
    fen: v.string(),
    players: v.object({
      w: v.optional(player),
      b: v.optional(player),
    }),
    status: v.union(v.literal("waiting"), v.literal("playing"), v.literal("finished")),
    turnCounts: v.object({
      w: v.number(),
      b: v.number(),
    }),
    activeRules: v.array(activeRule),
    pendingDraft: v.optional(
      v.object({
        player: v.union(v.literal("w"), v.literal("b")),
        choices: v.array(ruleCard),
        expiresAt: v.number(),
      }),
    ),
    resetRequest: v.optional(
      v.object({
        requestedBy: v.string(),
        requestedBySide: v.union(v.literal("w"), v.literal("b")),
        requestedAt: v.number(),
      }),
    ),
    lastMove: v.optional(v.string()),
    winner: v.optional(v.union(v.literal("w"), v.literal("b"))),
  })
    .index("by_joinCode", ["joinCode"])
    .index("by_white", ["players.w.userId"])
    .index("by_black", ["players.b.userId"]),
});
