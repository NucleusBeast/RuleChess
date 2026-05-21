import { allSquares, emptySquares, pieceSquares, swapSquares } from "../utils";
import type { RuleDefinition } from "../types";

export const portal: RuleDefinition = {
  id: "portal",
  title: "Portal",
  kind: "permanent",
  scope: "self",
  text: "Two random squares become portals. At the end of each turn, their contents swap.",
  activate: ({ chess, randomEmptySquare, random }) => {
    const first = randomEmptySquare();
    const candidates = emptySquares(chess).filter((square) => square !== first);
    const second = candidates[Math.floor(random("second") * candidates.length)];
    return { targetSquare: first, targetSquare2: second ?? first };
  },
  afterTurn: ({ chess, activeRule }) => swapSquares(chess, activeRule.targetSquare, activeRule.targetSquare2),
};

export const portalStorm: RuleDefinition = {
  id: "portal-storm",
  title: "Portal Storm",
  kind: "permanent",
  scope: "enemy",
  text: "At the end of every turn, two random non-king pieces swap places.",
  afterTurn: ({ chess, random }) => {
    const pieces = pieceSquares(chess, undefined, false);
    const first = pieces[Math.floor(random("a") * pieces.length)];
    const second = pieces.filter((square) => square !== first)[Math.floor(random("b") * Math.max(1, pieces.length - 1))];
    swapSquares(chess, first, second);
  },
};

export const antiAmping: RuleDefinition = {
  id: "anti-amping",
  title: "Anti-Amping",
  kind: "perTurn",
  scope: "enemy",
  text: "A random enemy piece swaps with a random friendly piece.",
  onActivate: ({ chess, activeRule, random }) => {
    const enemy = activeRule.owner === "w" ? "b" : "w";
    const target = pieceSquares(chess, enemy, false)[Math.floor(random("enemy") * pieceSquares(chess, enemy, false).length)];
    const friendly = pieceSquares(chess, activeRule.owner, false)[Math.floor(random("friendly") * pieceSquares(chess, activeRule.owner, false).length)];
    swapSquares(chess, target, friendly);
  },
};

export const columnSwap: RuleDefinition = {
  id: "column-swap",
  title: "Column Swap",
  kind: "perTurn",
  scope: "enemy",
  text: "All pieces in two random columns swap places.",
  onActivate: ({ chess, random }) => {
    const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const a = files[Math.floor(random("file-a") * files.length)];
    const b = files.filter((file) => file !== a)[Math.floor(random("file-b") * 7)];
    for (let rank = 1; rank <= 8; rank += 1) swapSquares(chess, `${a}${rank}`, `${b}${rank}`);
  },
};

export const corporateLadder: RuleDefinition = {
  id: "corporate-ladder",
  title: "Moving Up the Corporate Ladder",
  kind: "perTurn",
  scope: "self",
  text: "Two random non-king pieces in the same column swap places.",
  onActivate: ({ chess, random }) => {
    for (const file of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
      const column = allSquares().filter((square) => square[0] === file && chess.get(square)?.type !== "k" && chess.get(square));
      if (column.length >= 2) {
        swapSquares(chess, column[0], column[Math.floor(random(file) * (column.length - 1)) + 1]);
        return;
      }
    }
  },
};

export const bottomlessPit: RuleDefinition = {
  id: "bottomless-pit",
  title: "Bottomless Pit",
  kind: "permanent",
  scope: "enemy",
  text: "A random empty square becomes a pit. Any non-king piece landing there dies.",
  activate: ({ randomEmptySquare }) => ({ targetSquare: randomEmptySquare() }),
  afterMove: ({ chess, activeRule, move }) => {
    if (move && move.to === activeRule.targetSquare) chess.remove(move.to as never);
  },
};
