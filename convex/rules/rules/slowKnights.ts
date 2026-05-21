import type { RuleDefinition } from "../types";

export const slowKnights: RuleDefinition = {
  id: "slow-knights",
  title: "Slow Knights",
  kind: "permanent",
  scope: "enemy",
  text: "Enemy knights cannot capture for the rest of the game.",
  blocksMove: (move) => move.piece === "n" && Boolean(move.captured),
};
