import { Chess, type Color, type PieceSymbol } from "chess.js";
import type { GenericDataModel, GenericMutationCtx, GenericQueryCtx } from "convex/server";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

type Side = "w" | "b";
type RuleKind = "permanent" | "perTurn" | "hinder" | "perPiece";
type RuleScope = "self" | "enemy";

type RuleCard = {
  id: string;
  title: string;
  kind: RuleKind;
  scope: RuleScope;
  text: string;
};

type ActiveRule = RuleCard & {
  owner: Side;
  target: Side;
  createdAt: number;
  remainingTurns?: number;
  targetSquare?: string;
};

const ruleLibrary: RuleCard[] = [
  {
    id: "queen-customs",
    title: "Queen Customs",
    kind: "perTurn",
    scope: "enemy",
    text: "Your opponent cannot move their queen on their next turn.",
  },
  {
    id: "bishop-toll",
    title: "Bishop Toll",
    kind: "perTurn",
    scope: "enemy",
    text: "Your opponent cannot move a bishop on their next turn.",
  },
  {
    id: "pawn-truce",
    title: "Pawn Truce",
    kind: "permanent",
    scope: "enemy",
    text: "Enemy pawns may still move, but they cannot capture for the rest of the game.",
  },
  {
    id: "slow-knights",
    title: "Slow Knights",
    kind: "permanent",
    scope: "enemy",
    text: "Enemy knights cannot capture for the rest of the game.",
  },
  {
    id: "marked-piece",
    title: "Marked Piece",
    kind: "perPiece",
    scope: "enemy",
    text: "A random enemy non-king piece is frozen for two of that player's turns.",
  },
  {
    id: "rook-curfew",
    title: "Rook Curfew",
    kind: "hinder",
    scope: "enemy",
    text: "Enemy rooks cannot move on their next turn.",
  },
];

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
    await ctx.db.patch(game._id, {
      fen: new Chess().fen(),
      status: game.players.b ? "playing" : "waiting",
      turnCounts: { w: 0, b: 0 },
      activeRules: [],
      pendingDraft: undefined,
      winner: undefined,
      lastMove: undefined,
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
    const activeRules = tickRules(game.activeRules, side);
    const patch: Partial<Doc<"games">> = {
      fen: chess.fen(),
      turnCounts,
      activeRules,
      pendingDraft: undefined,
      lastMove: `${played.from}-${played.to}`,
      status: chess.isGameOver() ? "finished" : "playing",
      winner: chess.isCheckmate() ? side : undefined,
    };

    if (turnCounts[side] > 0 && turnCounts[side] % 3 === 0 && !chess.isGameOver()) {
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
    const target = chosen.scope === "enemy" ? opposite(owner) : owner;
    const activeRule: ActiveRule = {
      ...chosen,
      owner,
      target,
      createdAt: Date.now(),
      remainingTurns: chosen.kind === "permanent" ? undefined : chosen.kind === "perPiece" ? 2 : 1,
      targetSquare: chosen.kind === "perPiece" ? findRandomPieceSquare(game.fen, target) : undefined,
    };

    await ctx.db.patch(game._id, {
      activeRules: [...game.activeRules, activeRule],
      pendingDraft: undefined,
    });
    return null;
  },
});

type AnyCtx = GenericQueryCtx<GenericDataModel> | GenericMutationCtx<GenericDataModel>;

async function requireIdentity(ctx: AnyCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Sign in first.");
  return identity;
}

async function getByCode(ctx: AnyCtx, joinCode: string) {
  return await ctx.db
    .query("games")
    .withIndex("by_joinCode", (q) => q.eq("joinCode", joinCode.toUpperCase()))
    .unique();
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

function createDraft(player: Side, seed: number) {
  const choices = [...ruleLibrary]
    .sort((a, b) => seeded(`${seed}-${a.id}`) - seeded(`${seed}-${b.id}`))
    .slice(0, 3);
  return {
    player,
    choices,
    expiresAt: Date.now() + 30_000,
  };
}

function isBlockedByRule(
  move: { color: Color; piece: PieceSymbol; captured?: PieceSymbol; from: string },
  rules: ActiveRule[],
) {
  const side = move.color as Side;
  return rules.some((rule) => {
    if (rule.target !== side) return false;
    if (rule.targetSquare && rule.targetSquare !== move.from) return false;
    if (rule.id === "queen-customs") return move.piece === "q";
    if (rule.id === "bishop-toll") return move.piece === "b";
    if (rule.id === "rook-curfew") return move.piece === "r";
    if (rule.id === "pawn-truce") return move.piece === "p" && Boolean(move.captured);
    if (rule.id === "slow-knights") return move.piece === "n" && Boolean(move.captured);
    if (rule.id === "marked-piece") return Boolean(rule.targetSquare);
    return false;
  });
}

function tickRules(rules: ActiveRule[], sideToMove: Side) {
  return rules
    .map((rule) => {
      if (rule.kind === "permanent" || rule.target !== sideToMove || !rule.remainingTurns) return rule;
      return { ...rule, remainingTurns: rule.remainingTurns - 1 };
    })
    .filter((rule) => rule.kind === "permanent" || (rule.remainingTurns ?? 0) > 0);
}

function findRandomPieceSquare(fen: string, side: Side) {
  const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const chess = new Chess(fen);
  const candidates: string[] = [];
  chess.board().forEach((row, rowIndex) => {
    row.forEach((piece, colIndex) => {
      if (piece && piece.color === side && piece.type !== "k") {
        candidates.push(`${files[colIndex]}${8 - rowIndex}`);
      }
    });
  });
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function isPlayer(game: Doc<"games">, userId: string) {
  return game.players.w?.userId === userId || game.players.b?.userId === userId;
}

function opposite(side: Side): Side {
  return side === "w" ? "b" : "w";
}

function seeded(text: string) {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 31 + text.charCodeAt(index)) % 9973;
  }
  return value;
}
