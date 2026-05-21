import { Chess, type Square } from "chess.js";
import { getRuleDefinition, ruleLibrary } from "./registry";
import type { ActiveRule, RuleCard, RuleKind, RuleMove, Side } from "./types";

export type Draft = {
  player: Side;
  choices: RuleCard[];
  expiresAt: number;
};

export type RuleApplicationResult = {
  fen: string;
  activeRules: ActiveRule[];
};

export const files = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const ranks = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
type SaltedRandom = (salt: string) => number;

export function createDraft(player: Side, seed: number, now = Date.now()): Draft {
  const choices = [...ruleLibrary]
    .sort((a, b) => seeded(`${seed}-${a.id}`) - seeded(`${seed}-${b.id}`))
    .slice(0, 3);
  return {
    player,
    choices,
    expiresAt: now + 30_000,
  };
}

export function applyRuleActivation(
  fen: string,
  activeRules: ActiveRule[],
  rule: RuleCard,
  owner: Side,
  turnNumber: number,
  now = Date.now(),
): RuleApplicationResult {
  const chess = new Chess(fen);
  const activeRule = activateRule(rule, owner, chess, turnNumber, now);
  getRuleDefinition(rule.id)?.onActivate?.(effectContext(chess, activeRule, turnNumber));
  return {
    fen: chess.fen(),
    activeRules: [...activeRules, activeRule],
  };
}

export function activateRule(rule: RuleCard, owner: Side, chessOrFen: Chess | string, seed: number, now = Date.now()): ActiveRule {
  const chess = typeof chessOrFen === "string" ? new Chess(chessOrFen) : chessOrFen;
  const target = rule.scope === "enemy" ? opposite(owner) : owner;
  const definition = getRuleDefinition(rule.id);
  const random = randomFor(`${rule.id}:${seed}:${now}`);
  return {
    ...rule,
    owner,
    target,
    createdAt: now,
    remainingTurns: defaultRemainingTurns(rule.kind, definition?.defaultTurns),
    ...definition?.activate?.({
      chess,
      fen: chess.fen(),
      owner,
      target,
      now,
      findRandomPieceSquare,
      randomEmptySquare: () => randomEmptySquare(chess, random),
      randomPieceSquare: (side, includeKings) => randomPieceSquare(chess, random, side, includeKings),
      random,
    }),
  };
}

export function isBlockedByRule(move: RuleMove, rules: ActiveRule[]) {
  const side = move.color as Side;
  return rules.some((rule) => {
    if (rule.target !== side) return false;
    if (rule.targetSquare && rule.id === "marked-piece" && rule.targetSquare !== move.from) return false;
    return Boolean(getRuleDefinition(rule.id)?.blocksMove?.(move, rule));
  });
}

export function applyAfterMoveEffects(
  fen: string,
  rules: ActiveRule[],
  move: RuleMove,
  mover: Side,
  turnNumber: number,
): RuleApplicationResult {
  const chess = new Chess(fen);
  for (const rule of rules) {
    getRuleDefinition(rule.id)?.afterMove?.(effectContext(chess, rule, turnNumber, move, mover));
  }
  return {
    fen: chess.fen(),
    activeRules: rules,
  };
}

export function tickRules(fen: string, rules: ActiveRule[], sideToMove: Side, turnNumber: number): RuleApplicationResult {
  const chess = new Chess(fen);
  const nextRules: ActiveRule[] = [];

  for (const rule of rules) {
    getRuleDefinition(rule.id)?.afterTurn?.(effectContext(chess, rule, turnNumber));
    if (rule.kind === "permanent" || rule.target !== sideToMove || !rule.remainingTurns) {
      nextRules.push(rule);
      continue;
    }

    const nextRule = { ...rule, remainingTurns: rule.remainingTurns - 1 };
    if ((nextRule.remainingTurns ?? 0) <= 0) {
      getRuleDefinition(rule.id)?.onExpire?.(effectContext(chess, rule, turnNumber));
    } else {
      nextRules.push(nextRule);
    }
  }

  return {
    fen: chess.fen(),
    activeRules: nextRules,
  };
}

export function kindLabel(kind: RuleKind) {
  return {
    permanent: "Permanent",
    perTurn: "One turn",
    hinder: "Hinder",
    perPiece: "Per piece",
  }[kind];
}

export function opposite(side: Side): Side {
  return side === "w" ? "b" : "w";
}

export function movesUntilDraft(turnCount: number) {
  const remainder = turnCount % 3;
  return remainder === 0 ? 3 : 3 - remainder;
}

export function adjacentSquares(square: string) {
  const fileIndex = files.indexOf(square[0] as (typeof files)[number]);
  const rankIndex = ranks.indexOf(square[1] as (typeof ranks)[number]);
  const adjacent: Square[] = [];
  for (let fileDelta = -1; fileDelta <= 1; fileDelta += 1) {
    for (let rankDelta = -1; rankDelta <= 1; rankDelta += 1) {
      if (fileDelta === 0 && rankDelta === 0) continue;
      const file = files[fileIndex + fileDelta];
      const rank = ranks[rankIndex + rankDelta];
      if (file && rank) adjacent.push(`${file}${rank}` as Square);
    }
  }
  return adjacent;
}

export function killPiece(chess: Chess, square?: string) {
  if (!square) return false;
  const piece = chess.get(square as Square);
  if (!piece || piece.type === "k") return false;
  chess.remove(square as Square);
  return true;
}

export function explodeAdjacent(chess: Chess, square?: string) {
  if (!square) return;
  adjacentSquares(square).forEach((adjacent) => killPiece(chess, adjacent));
}

export function randomEmptySquare(chess: Chess, random: SaltedRandom = () => Math.random()) {
  return pick(emptySquares(chess), random("empty")) as Square | undefined;
}

export function randomPieceSquare(chess: Chess, random: SaltedRandom = () => Math.random(), side?: Side, includeKings = false) {
  return pick(pieceSquares(chess, side, includeKings), random(`piece:${side ?? "all"}:${includeKings}`)) as Square | undefined;
}

export function emptySquares(chess: Chess) {
  return allSquares().filter((square) => !chess.get(square));
}

export function pieceSquares(chess: Chess, side?: Side, includeKings = false) {
  return allSquares().filter((square) => {
    const piece = chess.get(square);
    return piece && (!side || piece.color === side) && (includeKings || piece.type !== "k");
  });
}

export function swapSquares(chess: Chess, squareA?: string, squareB?: string) {
  if (!squareA || !squareB || squareA === squareB) return;
  const a = squareA as Square;
  const b = squareB as Square;
  const pieceA = chess.get(a);
  const pieceB = chess.get(b);
  if (pieceA?.type === "k" || pieceB?.type === "k") return;
  chess.remove(a);
  chess.remove(b);
  if (pieceA) chess.put(pieceA, b);
  if (pieceB) chess.put(pieceB, a);
}

export function putPiece(chess: Chess, side: Side, type: "n" | "r" | "q" | "b", square?: string) {
  if (!square || chess.get(square as Square)) return;
  chess.put({ color: side, type }, square as Square);
}

export function transformPieces(chess: Chess, from: "q" | "p", to: "q" | "b", side?: Side) {
  allSquares().forEach((square) => {
    const piece = chess.get(square);
    if (piece && piece.type === from && (!side || piece.color === side)) {
      chess.remove(square);
      chess.put({ color: piece.color, type: to }, square);
    }
  });
}

export function slideForward(chess: Chess, square: Square, rush: boolean) {
  const piece = chess.get(square);
  if (!piece) return;
  let current = square;
  let next = forwardSquare(current, piece.color as Side);
  while (next && !chess.get(next)) {
    chess.remove(current);
    chess.put(piece, next);
    current = next;
    if (!rush) break;
    next = forwardSquare(current, piece.color as Side);
  }
}

export function forwardSquare(square: string, side: Side) {
  const file = square[0];
  const rank = Number(square[1]) + (side === "w" ? 1 : -1);
  if (rank < 1 || rank > 8) return undefined;
  return `${file}${rank}` as Square;
}

export function backwardSquare(square: string, side: Side) {
  const file = square[0];
  const rank = Number(square[1]) + (side === "w" ? -1 : 1);
  if (rank < 1 || rank > 8) return undefined;
  return `${file}${rank}` as Square;
}

export function allSquares() {
  return files.flatMap((file) => ranks.map((rank) => `${file}${rank}` as Square));
}

export function randomFor(seed: string) {
  return (salt: string) => {
    const text = `${seed}:${salt}`;
    let value = 0;
    for (let index = 0; index < text.length; index += 1) {
      value = (value * 31 + text.charCodeAt(index)) % 9973;
    }
    return value / 9973;
  };
}

function effectContext(
  chess: Chess,
  activeRule: ActiveRule,
  turnNumber: number,
  move?: RuleMove,
  mover?: Side,
) {
  const random = randomFor(`${activeRule.id}:${activeRule.createdAt}:${turnNumber}:${move?.from ?? ""}:${move?.to ?? ""}`);
  return {
    chess,
    activeRule,
    move,
    mover,
    turnNumber,
    random,
    randomEmptySquare: () => randomEmptySquare(chess, random),
    randomPieceSquare: (side?: Side, includeKings?: boolean) => randomPieceSquare(chess, random, side, includeKings),
  };
}

function defaultRemainingTurns(kind: RuleKind, configured?: number) {
  if (kind === "permanent") return undefined;
  if (configured) return configured;
  if (kind === "perPiece") return 2;
  return 1;
}

function findRandomPieceSquare(fen: string, side: Side) {
  const chess = new Chess(fen);
  return randomPieceSquare(chess, () => Math.random(), side, false);
}

function pick<T>(items: T[], roll: number) {
  if (items.length === 0) return undefined;
  return items[Math.floor(roll * items.length) % items.length];
}

function seeded(text: string) {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 31 + text.charCodeAt(index)) % 9973;
  }
  return value;
}
