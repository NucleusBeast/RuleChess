import type { Chess, Color, PieceSymbol, Square } from "chess.js";

export type RuleKind = "permanent" | "perTurn" | "hinder" | "perPiece";
export type RuleScope = "self" | "enemy";
export type Side = "w" | "b";

export type RuleCard = {
  id: string;
  title: string;
  kind: RuleKind;
  scope: RuleScope;
  text: string;
};

export type ActiveRule = RuleCard & {
  owner: Side;
  target: Side;
  createdAt: number;
  remainingTurns?: number;
  targetSquare?: string;
  targetSquare2?: string;
  payload?: string;
};

export type RuleMove = {
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  from: string;
  to: string;
};

export type RuleActivationContext = {
  chess: Chess;
  fen: string;
  owner: Side;
  target: Side;
  now: number;
  findRandomPieceSquare: (fen: string, side: Side) => string | undefined;
  randomEmptySquare: () => Square | undefined;
  randomPieceSquare: (side?: Side, includeKings?: boolean) => Square | undefined;
  random: (salt: string) => number;
};

export type RuleEffectContext = {
  chess: Chess;
  activeRule: ActiveRule;
  move?: RuleMove;
  mover?: Side;
  turnNumber: number;
  random: (salt: string) => number;
  randomEmptySquare: () => Square | undefined;
  randomPieceSquare: (side?: Side, includeKings?: boolean) => Square | undefined;
};

export type RuleDefinition = RuleCard & {
  defaultTurns?: number;
  blocksMove?: (move: RuleMove, activeRule: ActiveRule) => boolean;
  activate?: (context: RuleActivationContext) => Partial<ActiveRule>;
  onActivate?: (context: RuleEffectContext) => void;
  afterMove?: (context: RuleEffectContext) => void;
  afterTurn?: (context: RuleEffectContext) => void;
  onExpire?: (context: RuleEffectContext) => void;
};
