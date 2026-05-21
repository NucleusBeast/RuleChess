import type { RuleDefinition } from "../types";

export const bishopToll: RuleDefinition = {
  id: "bishop-toll",
  title: "Bishop Toll",
  kind: "perTurn",
  scope: "enemy",
  text: "Your opponent cannot move a bishop on their next turn.",
  blocksMove: (move) => move.piece === "b",
};
