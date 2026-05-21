import { allSquares, backwardSquare, forwardSquare, slideForward } from "../utils";
import type { RuleDefinition } from "../types";

const distance = (from: string, to: string) =>
  Math.max(Math.abs(from.charCodeAt(0) - to.charCodeAt(0)), Math.abs(Number(from[1]) - Number(to[1])));

export const noCowards: RuleDefinition = {
  id: "no-cowards",
  title: "No Cowards",
  kind: "hinder",
  scope: "enemy",
  text: "For 9 turns, pieces must move closer to the opponent's side.",
  defaultTurns: 9,
  blocksMove: (move) => Number(move.to[1]) * (move.color === "w" ? 1 : -1) <= Number(move.from[1]) * (move.color === "w" ? 1 : -1),
};

export const icePhysics: RuleDefinition = {
  id: "ice-physics",
  title: "Ice Physics",
  kind: "hinder",
  scope: "enemy",
  text: "For 7 turns, sliding pieces cannot stop early if the next square in their line is empty.",
  defaultTurns: 7,
};

export const pacManStyle: RuleDefinition = {
  id: "pac-man-style",
  title: "Pac-Man Style",
  kind: "permanent",
  scope: "self",
  text: "Wraparound movement is queued for the custom move generator; currently it acts as a visible global modifier.",
};

export const constipation: RuleDefinition = {
  id: "constipation",
  title: "Back That Up",
  kind: "hinder",
  scope: "enemy",
  text: "Bishops and knights cannot move backward; pawns slide backward one open square after each turn.",
  defaultTurns: 5,
  blocksMove: (move) => {
    if (move.piece !== "b" && move.piece !== "n") return false;
    return move.color === "w" ? Number(move.to[1]) < Number(move.from[1]) : Number(move.to[1]) > Number(move.from[1]);
  },
  afterTurn: ({ chess }) => {
    allSquares().forEach((square) => {
      const piece = chess.get(square);
      if (piece?.type !== "p") return;
      const back = backwardSquare(square, piece.color);
      if (back && !chess.get(back)) {
        chess.remove(square);
        chess.put(piece, back);
      }
    });
  },
};

export const charge: RuleDefinition = {
  id: "charge",
  title: "Charge",
  kind: "permanent",
  scope: "self",
  text: "At the end of every turn, every piece slides one square toward the enemy if open.",
  afterTurn: ({ chess }) => {
    allSquares().forEach((square) => slideForward(chess, square, false));
  },
};

export const allPiecesSlideForward: RuleDefinition = {
  id: "all-pieces-slide-forward",
  title: "All Your Pieces Slide Forward",
  kind: "perTurn",
  scope: "enemy",
  text: "Every piece rushes forward until blocked.",
  afterTurn: ({ chess }) => {
    allSquares().forEach((square) => slideForward(chess, square, true));
  },
};

export const shortStop: RuleDefinition = {
  id: "short-stop",
  title: "Short Stop",
  kind: "hinder",
  scope: "enemy",
  text: "For 5 turns, pieces can move at most one square.",
  defaultTurns: 5,
  blocksMove: (move) => distance(move.from, move.to) > 1,
};

export const tornado: RuleDefinition = {
  id: "tornado",
  title: "Tornado",
  kind: "hinder",
  scope: "enemy",
  text: "Marks an empty square. Pieces that move into it survive; pieces ending adjacent to it are pulled in if open.",
  defaultTurns: 5,
  activate: ({ randomEmptySquare }) => ({ targetSquare: randomEmptySquare() }),
  afterTurn: ({ chess, activeRule }) => {
    if (!activeRule.targetSquare || chess.get(activeRule.targetSquare as never)) return;
    const targetFile = activeRule.targetSquare[0].charCodeAt(0);
    const targetRank = Number(activeRule.targetSquare[1]);
    const nearest = allSquares()
      .filter((square) => chess.get(square)?.type !== "k")
      .sort((a, b) => Math.abs(a.charCodeAt(0) - targetFile) + Math.abs(Number(a[1]) - targetRank) - (Math.abs(b.charCodeAt(0) - targetFile) + Math.abs(Number(b[1]) - targetRank)))[0];
    const piece = nearest ? chess.get(nearest) : undefined;
    if (piece) {
      chess.remove(nearest);
      chess.put(piece, activeRule.targetSquare as never);
    }
  },
};

export { forwardSquare };
