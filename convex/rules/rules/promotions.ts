import { allSquares, putPiece, transformPieces } from "../utils";
import type { RuleDefinition } from "../types";

export const treasureChest: RuleDefinition = {
  id: "treasure-chest",
  title: "Treasure Chest",
  kind: "permanent",
  scope: "self",
  text: "A random empty square gets a treasure chest. The first piece to step there promotes to a queen.",
  activate: ({ randomEmptySquare }) => ({ targetSquare: randomEmptySquare() }),
  afterMove: ({ chess, activeRule, move }) => {
    if (!move || move.to !== activeRule.targetSquare) return;
    const piece = chess.get(move.to as never);
    if (!piece || piece.type === "k") return;
    chess.remove(move.to as never);
    chess.put({ color: piece.color, type: "q" }, move.to as never);
  },
};

export const earlyPromotion: RuleDefinition = {
  id: "early-promotion",
  title: "Early Promotion",
  kind: "permanent",
  scope: "self",
  text: "Pawns promote early on the 6th rank for White or 3rd rank for Black.",
  afterMove: ({ chess, move }) => {
    if (move?.piece !== "p") return;
    if ((move.color === "w" && move.to[1] === "6") || (move.color === "b" && move.to[1] === "3")) {
      chess.remove(move.to as never);
      chess.put({ color: move.color, type: "q" }, move.to as never);
    }
  },
};

export const queensToBishops: RuleDefinition = {
  id: "queens-to-bishops",
  title: "Born-Again Bishops",
  kind: "perTurn",
  scope: "enemy",
  text: "All queens instantly transform into bishops.",
  onActivate: ({ chess }) => transformPieces(chess, "q", "b"),
};

export const hobbitBattle: RuleDefinition = {
  id: "hobbit-battle",
  title: "Hobbit Battle",
  kind: "hinder",
  scope: "enemy",
  text: "For 5 turns, only pawns can move.",
  defaultTurns: 5,
  blocksMove: (move) => move.piece !== "p",
};

export const hobbitSlaughter: RuleDefinition = {
  id: "hobbit-slaughter",
  title: "Hobbit Slaughter",
  kind: "hinder",
  scope: "enemy",
  text: "For 5 turns, only pawns are allowed to die; other pieces are immune to capture.",
  defaultTurns: 5,
  blocksMove: (move) => Boolean(move.captured && move.captured !== "p"),
};

export const draftedForBattle: RuleDefinition = {
  id: "drafted-for-battle",
  title: "Drafted for Battle",
  kind: "perTurn",
  scope: "self",
  text: "Each king swaps with a random friendly bishop or knight.",
  onActivate: ({ chess, random }) => {
    (["w", "b"] as const).forEach((side) => {
      const king = allSquares().find((square) => {
        const piece = chess.get(square);
        return piece?.color === side && piece.type === "k";
      });
      const helpers = allSquares().filter((square) => {
        const piece = chess.get(square);
        return piece?.color === side && (piece.type === "b" || piece.type === "n");
      });
      const helper = helpers[Math.floor(random(side) * helpers.length)];
      if (!king || !helper) return;
      const kingPiece = chess.get(king);
      const helperPiece = chess.get(helper as never);
      if (!kingPiece || !helperPiece || kingPiece.type !== "k") return;
      chess.remove(king);
      chess.remove(helper as never);
      chess.put(kingPiece, helper as never);
      chess.put(helperPiece, king);
    });
  },
};

export const horseRace: RuleDefinition = {
  id: "horse-race",
  title: "Horse Race",
  kind: "perTurn",
  scope: "self",
  text: "A deterministic off-board horse race awards the winner a free knight on a random empty square.",
  onActivate: ({ chess, activeRule, random, randomEmptySquare }) => {
    putPiece(chess, random("race") < 0.5 ? activeRule.owner : activeRule.target, "n", randomEmptySquare());
  },
};

export const parry: RuleDefinition = {
  id: "parry",
  title: "Parry",
  kind: "hinder",
  scope: "self",
  text: "For 4 turns, incoming captures have a deterministic rock-paper-scissors-style 33% chance to be blocked.",
  defaultTurns: 4,
  blocksMove: (move) => Boolean(move.captured && (move.from.charCodeAt(0) + move.to.charCodeAt(1)) % 3 === 0),
};
