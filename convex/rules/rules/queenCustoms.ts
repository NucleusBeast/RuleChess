import type { RuleDefinition } from "../types";

export const queenCustoms: RuleDefinition = {
  id: "queen-customs",
  title: "Queen Customs",
  kind: "perTurn",
  scope: "enemy",
  text: "Your opponent cannot move their queen on their next turn.",
  blocksMove: (move) => move.piece === "q",
};
