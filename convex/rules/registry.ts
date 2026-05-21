import { bishopToll } from "./rules/bishopToll";
import {
  antiAmping,
  bottomlessPit,
  columnSwap,
  corporateLadder,
  portal,
  portalStorm,
} from "./rules/boardMechanics";
import {
  bloodSacrifice,
  callDownLightning,
  cornerControl,
  criticalStrike,
  downWithTheShip,
  gigachadAura,
  kamikaze,
  livingBomb,
  riskItRook,
} from "./rules/combat";
import { markedPiece } from "./rules/markedPiece";
import {
  allPiecesSlideForward,
  charge,
  constipation,
  icePhysics,
  noCowards,
  pacManStyle,
  shortStop,
  tornado,
} from "./rules/movementPhysics";
import { pawnTruce } from "./rules/pawnTruce";
import {
  draftedForBattle,
  earlyPromotion,
  hobbitBattle,
  hobbitSlaughter,
  horseRace,
  parry,
  queensToBishops,
  treasureChest,
} from "./rules/promotions";
import { queenCustoms } from "./rules/queenCustoms";
import { rookCurfew } from "./rules/rookCurfew";
import { slowKnights } from "./rules/slowKnights";
import type { RuleDefinition } from "./types";

export const ruleDefinitions = [
  queenCustoms,
  bishopToll,
  pawnTruce,
  slowKnights,
  markedPiece,
  rookCurfew,
  livingBomb,
  gigachadAura,
  downWithTheShip,
  criticalStrike,
  kamikaze,
  bloodSacrifice,
  callDownLightning,
  noCowards,
  icePhysics,
  pacManStyle,
  constipation,
  charge,
  allPiecesSlideForward,
  shortStop,
  tornado,
  portal,
  portalStorm,
  antiAmping,
  columnSwap,
  corporateLadder,
  bottomlessPit,
  treasureChest,
  earlyPromotion,
  queensToBishops,
  hobbitBattle,
  hobbitSlaughter,
  draftedForBattle,
  horseRace,
  parry,
  riskItRook,
  cornerControl,
] satisfies RuleDefinition[];

export const ruleLibrary = ruleDefinitions.map((rule) => ({
  id: rule.id,
  title: rule.title,
  kind: rule.kind,
  scope: rule.scope,
  text: rule.text,
}));

export function getRuleDefinition(ruleId: string) {
  return ruleDefinitions.find((rule) => rule.id === ruleId);
}
