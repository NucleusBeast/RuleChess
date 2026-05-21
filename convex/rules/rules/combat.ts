import {
  adjacentSquares,
  explodeAdjacent,
  killPiece,
  putPiece,
  randomPieceSquare,
} from "../utils";
import type { RuleDefinition, Side } from "../types";

export const livingBomb: RuleDefinition = {
  id: "living-bomb",
  title: "Living Bomb",
  kind: "perPiece",
  scope: "self",
  text: "A random friendly non-king piece becomes a bomb. If it survives 6 turns, it destroys adjacent pieces.",
  defaultTurns: 6,
  activate: ({ randomPieceSquare }) => ({ targetSquare: randomPieceSquare(undefined, false) }),
  onExpire: ({ chess, activeRule }) => {
    if (activeRule.targetSquare && chess.get(activeRule.targetSquare as never)) explodeAdjacent(chess, activeRule.targetSquare);
    killPiece(chess, activeRule.targetSquare);
  },
};

export const gigachadAura: RuleDefinition = {
  id: "gigachad-aura",
  title: "Gigachad Aura",
  kind: "hinder",
  scope: "enemy",
  text: "After 3 turns, every non-king piece adjacent to either king dies.",
  defaultTurns: 3,
  onExpire: ({ chess }) => {
    chess.board().forEach((row, rowIndex) => {
      row.forEach((piece, colIndex) => {
        if (piece?.type === "k") {
          const file = "abcdefgh"[colIndex];
          const rank = 8 - rowIndex;
          adjacentSquares(`${file}${rank}`).forEach((square) => killPiece(chess, square));
        }
      });
    });
  },
};

export const downWithTheShip: RuleDefinition = {
  id: "down-with-the-ship",
  title: "Down with the Ship",
  kind: "permanent",
  scope: "enemy",
  text: "Any capture also kills the capturing piece.",
  afterMove: ({ chess, move }) => {
    if (move?.captured) killPiece(chess, move.to);
  },
};

export const criticalStrike: RuleDefinition = {
  id: "critical-strike",
  title: "Critical Strike",
  kind: "permanent",
  scope: "self",
  text: "Captures have a 50% chance to also kill a random adjacent enemy piece.",
  afterMove: ({ chess, move, random }) => {
    if (!move?.captured || random("coin") >= 0.5) return;
    const enemy = move.color === "w" ? "b" : "w";
    const target = adjacentSquares(move.to).find((square) => chess.get(square)?.color === enemy && chess.get(square)?.type !== "k");
    killPiece(chess, target);
  },
};

export const kamikaze: RuleDefinition = {
  id: "kamikaze",
  title: "Kamikaze",
  kind: "permanent",
  scope: "enemy",
  text: "When a piece is captured, there is a 25% chance adjacent pieces die too.",
  afterMove: ({ chess, move, random }) => {
    if (move?.captured && random("blast") < 0.25) explodeAdjacent(chess, move.to);
  },
};

export const bloodSacrifice: RuleDefinition = {
  id: "blood-sacrifice",
  title: "Blood Sacrifice",
  kind: "hinder",
  scope: "enemy",
  text: "For 3 turns, each side loses a random non-king piece at the end of every turn.",
  defaultTurns: 3,
  afterTurn: ({ chess, random }) => {
    (["w", "b"] as Side[]).forEach((side) => {
      const target = randomPieceSquare(chess, (salt) => random(`${side}:${salt}`), side, false);
      killPiece(chess, target);
    });
  },
};

export const callDownLightning: RuleDefinition = {
  id: "call-down-lightning",
  title: "Call Down Lightning",
  kind: "hinder",
  scope: "enemy",
  text: "Marks an empty square. After 3 turns, whoever attacks it kills a random enemy piece.",
  defaultTurns: 3,
  activate: ({ randomEmptySquare }) => ({ targetSquare: randomEmptySquare() }),
  onExpire: ({ chess, activeRule, random }) => {
    if (!activeRule.targetSquare) return;
    const square = activeRule.targetSquare as never;
    const whiteControls = chess.isAttacked(square, "w");
    const blackControls = chess.isAttacked(square, "b");
    const winner = whiteControls && !blackControls ? "w" : blackControls && !whiteControls ? "b" : activeRule.owner;
    const enemy = winner === "w" ? "b" : "w";
    killPiece(chess, randomPieceSquare(chess, random, enemy, false));
  },
};

export const riskItRook: RuleDefinition = {
  id: "risk-it-rook",
  title: "Risk It Rook",
  kind: "perTurn",
  scope: "self",
  text: "A 50/50 rook gamble spawns a free rook for either you or your opponent.",
  onActivate: ({ chess, activeRule, random, randomEmptySquare }) => {
    const side = random("rook-owner") < 0.5 ? activeRule.owner : activeRule.target;
    putPiece(chess, side, "r", randomEmptySquare());
  },
};

export const cornerControl: RuleDefinition = {
  id: "corner-control",
  title: "Corner Control",
  kind: "hinder",
  scope: "enemy",
  text: "After 3 turns, whoever owns more corners gets a free rook.",
  defaultTurns: 3,
  onExpire: ({ chess, randomEmptySquare }) => {
    const corners = ["a1", "a8", "h1", "h8"] as const;
    const score = { w: 0, b: 0 };
    corners.forEach((square) => {
      const piece = chess.get(square);
      if (piece) score[piece.color as Side] += 1;
    });
    if (score.w === score.b) return;
    putPiece(chess, score.w > score.b ? "w" : "b", "r", randomEmptySquare());
  },
};
