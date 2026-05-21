import { Chess } from "chess.js";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { applyAfterMoveEffects, applyRuleActivation, createDraft, isBlockedByRule, tickRules, type Side } from "./rules";

export const getGame = query({
  args: { joinCode: v.string() },
  handler: async (ctx, { joinCode }) => {
    return await ctx.db
      .query("games")
      .withIndex("by_joinCode", (q) => q.eq("joinCode", joinCode.toUpperCase()))
      .unique();
  },
});

export const myGames = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const userId = identity.subject;
    const whiteGames = await ctx.db
      .query("games")
      .withIndex("by_white", (q) => q.eq("players.w.userId", userId))
      .collect();
    const blackGames = await ctx.db
      .query("games")
      .withIndex("by_black", (q) => q.eq("players.b.userId", userId))
      .collect();
    return [...whiteGames, ...blackGames].sort((a, b) => b._creationTime - a._creationTime);
  },
});

export const createGame = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const identity = await requireIdentity(ctx);
    const joinCode = await uniqueJoinCode(ctx);
    await ctx.db.insert("games", {
      joinCode,
      fen: new Chess().fen(),
      players: {
        w: { userId: identity.subject, name },
      },
      status: "waiting",
      turnCounts: { w: 0, b: 0 },
      activeRules: [],
    });
    return joinCode;
  },
});

export const joinGame = mutation({
  args: { joinCode: v.string(), name: v.string() },
  handler: async (ctx, { joinCode, name }) => {
    const identity = await requireIdentity(ctx);
    const game = await getByCode(ctx, joinCode);
    if (!game) throw new Error("Room not found.");
    if (game.players.w?.userId === identity.subject || game.players.b?.userId === identity.subject) {
      return game.joinCode;
    }
    if (game.players.b) throw new Error("This room already has two players.");
    await ctx.db.patch(game._id, {
      players: {
        ...game.players,
        b: { userId: identity.subject, name },
      },
      status: "playing",
    });
    return game.joinCode;
  },
});

export const resetGame = mutation({
  args: { joinCode: v.string() },
  handler: async (ctx, { joinCode }) => {
    const identity = await requireIdentity(ctx);
    const game = await getByCode(ctx, joinCode);
    if (!game || !isPlayer(game, identity.subject)) throw new Error("Not your room.");
    const requestedBySide = sideForUser(game, identity.subject);
    if (!requestedBySide) throw new Error("Not your room.");

    if (game.players.w && game.players.b) {
      if (game.resetRequest?.requestedBy === identity.subject) return null;
      if (game.resetRequest) throw new Error("A reset request is already pending.");
      await ctx.db.patch(game._id, {
        resetRequest: {
          requestedBy: identity.subject,
          requestedBySide,
          requestedAt: Date.now(),
        },
      });
      return null;
    }

    await resetBoard(ctx, game);
    return null;
  },
});

export const confirmReset = mutation({
  args: { joinCode: v.string(), accept: v.boolean() },
  handler: async (ctx, { joinCode, accept }) => {
    const identity = await requireIdentity(ctx);
    const game = await getByCode(ctx, joinCode);
    if (!game || !isPlayer(game, identity.subject)) throw new Error("Not your room.");
    if (!game.resetRequest) return null;
    if (game.resetRequest.requestedBy === identity.subject) {
      throw new Error("The other player must respond to your reset request.");
    }

    if (accept) {
      await resetBoard(ctx, game);
      return null;
    }

    await ctx.db.patch(game._id, {
      resetRequest: undefined,
    });
    return null;
  },
});

export const move = mutation({
  args: {
    joinCode: v.string(),
    from: v.string(),
    to: v.string(),
    promotion: v.optional(v.string()),
  },
  handler: async (ctx, { joinCode, from, to, promotion }) => {
    const identity = await requireIdentity(ctx);
    const game = await getByCode(ctx, joinCode);
    if (!game || !isPlayer(game, identity.subject)) throw new Error("Not your room.");
    if (game.status !== "playing") throw new Error("Game is not active.");
    if (game.pendingDraft) throw new Error("Choose the pending rule first.");

    const chess = new Chess(game.fen);
    const side = chess.turn() as Side;
    if (game.players[side]?.userId !== identity.subject) throw new Error("It is not your turn.");

    const legal = chess
      .moves({ square: from as never, verbose: true })
      .find((candidate) => candidate.to === to && !isBlockedByRule(candidate, game.activeRules));
    if (!legal) throw new Error("Illegal move under the active rules.");

    const played = chess.move({ from, to, promotion: promotion ?? "q" });
    if (!played) throw new Error("Illegal move.");

    const turnCounts = { ...game.turnCounts, [side]: game.turnCounts[side] + 1 };
    const turnNumber = turnCounts.w + turnCounts.b;
    const afterMove = applyAfterMoveEffects(
      chess.fen(),
      game.activeRules,
      {
        color: played.color,
        piece: played.piece,
        captured: played.captured,
        from: played.from,
        to: played.to,
      },
      side,
      turnNumber,
    );
    const afterTicks = tickRules(afterMove.fen, afterMove.activeRules, side, turnNumber);
    const patch: Partial<Doc<"games">> = {
      fen: afterTicks.fen,
      turnCounts,
      activeRules: afterTicks.activeRules,
      pendingDraft: undefined,
      resetRequest: undefined,
      lastMove: `${played.from}-${played.to}`,
      status: chess.isGameOver() ? "finished" : "playing",
      winner: chess.isCheckmate() ? side : undefined,
    };

    if (turnCounts[side] > 0 && turnCounts[side] % 3 === 0 && !new Chess(afterTicks.fen).isGameOver()) {
      patch.pendingDraft = createDraft(side, turnCounts.w + turnCounts.b);
    }

    await ctx.db.patch(game._id, patch);
    return null;
  },
});

export const chooseRule = mutation({
  args: { joinCode: v.string(), ruleId: v.optional(v.string()) },
  handler: async (ctx, { joinCode, ruleId }) => {
    const identity = await requireIdentity(ctx);
    const game = await getByCode(ctx, joinCode);
    if (!game || !isPlayer(game, identity.subject)) throw new Error("Not your room.");
    if (!game.pendingDraft) return null;
    if (game.players[game.pendingDraft.player]?.userId !== identity.subject && Date.now() < game.pendingDraft.expiresAt) {
      throw new Error("Only the drafting player can choose before the timer expires.");
    }

    const chosen =
      game.pendingDraft.choices.find((rule) => rule.id === ruleId) ??
      game.pendingDraft.choices[Math.floor(Math.random() * game.pendingDraft.choices.length)];
    const owner = game.pendingDraft.player;

    const activated = applyRuleActivation(game.fen, game.activeRules, chosen, owner, game.turnCounts.w + game.turnCounts.b);
    await ctx.db.patch(game._id, {
      fen: activated.fen,
      activeRules: activated.activeRules,
      pendingDraft: undefined,
    });
    return null;
  },
});

type AnyCtx = QueryCtx | MutationCtx;

async function requireIdentity(ctx: AnyCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Sign in first.");
  return identity;
}

async function getByCode(ctx: AnyCtx, joinCode: string) {
  return await ctx.db
    .query("games")
    .withIndex("by_joinCode", (q) => q.eq("joinCode", joinCode.toUpperCase()))
    .unique() as Doc<"games"> | null;
}

async function uniqueJoinCode(ctx: AnyCtx) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = "";
    for (let index = 0; index < 6; index += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!(await getByCode(ctx, code))) return code;
  }
  throw new Error("Could not create a unique room code.");
}

function isPlayer(game: Doc<"games">, userId: string) {
  return game.players.w?.userId === userId || game.players.b?.userId === userId;
}

function sideForUser(game: Doc<"games">, userId: string): Side | undefined {
  if (game.players.w?.userId === userId) return "w";
  if (game.players.b?.userId === userId) return "b";
  return undefined;
}

async function resetBoard(ctx: MutationCtx, game: Doc<"games">) {
  await ctx.db.patch(game._id, {
    fen: new Chess().fen(),
    status: game.players.b ? "playing" : "waiting",
    turnCounts: { w: 0, b: 0 },
    activeRules: [],
    pendingDraft: undefined,
    resetRequest: undefined,
    winner: undefined,
    lastMove: undefined,
  });
}
