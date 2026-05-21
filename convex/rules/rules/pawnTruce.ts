import type { RuleDefinition } from "../types";

export const pawnTruce: RuleDefinition = {
  id: "pawn-truce",
  title: "Pawn Truce",
  kind: "permanent",
  scope: "enemy",
  text: "Enemy pawns may still move, but they cannot capture for the rest of the game.",
  blocksMove: (move) => move.piece === "p" && Boolean(move.captured),
};
