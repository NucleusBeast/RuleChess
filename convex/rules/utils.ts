import { Chess, type Square } from "chess.js";
import type { Side } from "./types";

export const files = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const ranks = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
type SaltedRandom = (salt: string) => number;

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

function pick<T>(items: T[], roll: number) {
  if (items.length === 0) return undefined;
  return items[Math.floor(roll * items.length) % items.length];
}
