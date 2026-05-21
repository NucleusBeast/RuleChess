import type { RuleDefinition } from "../types";

export const rookCurfew: RuleDefinition = {
  id: "rook-curfew",
  title: "Rook Curfew",
  kind: "hinder",
  scope: "enemy",
  text: "Enemy rooks cannot move on their next turn.",
  blocksMove: (move) => move.piece === "r",
};
