import type { RuleDefinition } from "../types";

export const markedPiece: RuleDefinition = {
  id: "marked-piece",
  title: "Marked Piece",
  kind: "perPiece",
  scope: "enemy",
  text: "A random enemy non-king piece is frozen for two of that player's turns.",
  activate: ({ fen, target, findRandomPieceSquare }) => ({
    targetSquare: findRandomPieceSquare(fen, target),
  }),
  blocksMove: (_move, activeRule) => Boolean(activeRule.targetSquare),
};
