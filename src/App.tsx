import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SignedIn,
  SignedOut,
  SignInButton,
  UserButton,
  useUser,
} from "@clerk/clerk-react";
import { useMutation, useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import clsx from "clsx";
import {
  BadgeCheck,
  Clock3,
  Copy,
  Crown,
  Flag,
  Hourglass,
  Plus,
  RefreshCcw,
  Shield,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";

type RuleKind = "permanent" | "perTurn" | "hinder" | "perPiece";
type RuleScope = "self" | "enemy";
type Side = "w" | "b";

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

type RuleCard = {
  id: string;
  title: string;
  kind: RuleKind;
  scope: RuleScope;
  text: string;
};

type ActiveRule = RuleCard & {
  owner: Side;
  target: Side;
  createdAt: number;
  remainingTurns?: number;
  targetSquare?: string;
};

type Draft = {
  player: Side;
  choices: RuleCard[];
  expiresAt: number;
};

type Player = {
  userId: string;
  name: string;
};

type GameDoc = {
  _id?: string;
  joinCode: string;
  fen: string;
  players: {
    w?: Player;
    b?: Player;
  };
  status: "waiting" | "playing" | "finished";
  turnCounts: {
    w: number;
    b: number;
  };
  activeRules: ActiveRule[];
  pendingDraft?: Draft;
  lastMove?: string;
  winner?: Side;
};

const startingFen = new Chess().fen();
const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
const ranks = ["8", "7", "6", "5", "4", "3", "2", "1"];

const ruleLibrary: RuleCard[] = [
  {
    id: "queen-customs",
    title: "Queen Customs",
    kind: "perTurn",
    scope: "enemy",
    text: "Your opponent cannot move their queen on their next turn.",
  },
  {
    id: "bishop-toll",
    title: "Bishop Toll",
    kind: "perTurn",
    scope: "enemy",
    text: "Your opponent cannot move a bishop on their next turn.",
  },
  {
    id: "pawn-truce",
    title: "Pawn Truce",
    kind: "permanent",
    scope: "enemy",
    text: "Enemy pawns may still move, but they cannot capture for the rest of the game.",
  },
  {
    id: "slow-knights",
    title: "Slow Knights",
    kind: "permanent",
    scope: "enemy",
    text: "Enemy knights cannot capture for the rest of the game.",
  },
  {
    id: "marked-piece",
    title: "Marked Piece",
    kind: "perPiece",
    scope: "enemy",
    text: "A random enemy non-king piece is frozen for two of that player's turns.",
  },
  {
    id: "rook-curfew",
    title: "Rook Curfew",
    kind: "hinder",
    scope: "enemy",
    text: "Enemy rooks cannot move on their next turn.",
  },
];

const fn = {
  getGame: makeFunctionReference<"query", { joinCode: string }, GameDoc | null>("games:getGame"),
  myGames: makeFunctionReference<"query", Record<string, never>, GameDoc[]>("games:myGames"),
  createGame: makeFunctionReference<"mutation", { name: string }, string>("games:createGame"),
  joinGame: makeFunctionReference<"mutation", { joinCode: string; name: string }, string>("games:joinGame"),
  move: makeFunctionReference<
    "mutation",
    { joinCode: string; from: string; to: string; promotion?: string },
    null
  >("games:move"),
  chooseRule: makeFunctionReference<
    "mutation",
    { joinCode: string; ruleId?: string },
    null
  >("games:chooseRule"),
  resetGame: makeFunctionReference<"mutation", { joinCode: string }, null>("games:resetGame"),
};

function App({ cloudEnabled }: { cloudEnabled: boolean }) {
  const [localName] = useState(() => `Guest ${Math.floor(1000 + Math.random() * 8999)}`);

  return (
    <div className="appShell">
      <header className="topbar">
        <div className="brandMark" aria-hidden>
          <Crown size={22} />
        </div>
        <div>
          <p className="eyebrow">Variant chess room</p>
          <h1>Rulebreakers Chess</h1>
        </div>
        <div className="authSlot">
          {cloudEnabled ? (
            <>
              <SignedOut>
                <SignInButton mode="modal">
                  <button className="iconTextButton" type="button">
                    <Shield size={18} />
                    Sign in
                  </button>
                </SignInButton>
              </SignedOut>
              <SignedIn>
                <UserButton />
              </SignedIn>
            </>
          ) : (
            <span className="demoPill">Local demo</span>
          )}
        </div>
      </header>

      {cloudEnabled ? <CloudLobby /> : <LocalRoom name={localName} />}
    </div>
  );
}

function CloudLobby() {
  const { user } = useUser();
  const [joinCode, setJoinCode] = useState("");
  const [activeCode, setActiveCode] = useState("");
  const games = useQuery(fn.myGames, user ? {} : "skip");
  const createGame = useMutation(fn.createGame);
  const joinGame = useMutation(fn.joinGame);
  const name = user?.fullName || user?.username || "Player";

  if (!user) {
    return (
      <main className="signedOutPane">
        <div>
          <p className="eyebrow">Realtime rooms need identity</p>
          <h2>Sign in to create a game, invite a friend, and sync rules through Convex.</h2>
        </div>
        <SignInButton mode="modal">
          <button className="primaryButton" type="button">
            <Shield size={18} />
            Continue with Clerk
          </button>
        </SignInButton>
      </main>
    );
  }

  if (activeCode) {
    return <CloudRoom joinCode={activeCode} name={name} onLeave={() => setActiveCode("")} />;
  }

  return (
    <main className="lobbyGrid">
      <section className="controlBand">
        <button
          className="primaryButton"
          type="button"
          onClick={async () => setActiveCode(await createGame({ name }))}
        >
          <Plus size={18} />
          New match
        </button>
        <form
          className="joinForm"
          onSubmit={async (event) => {
            event.preventDefault();
            const code = await joinGame({ joinCode: joinCode.trim().toUpperCase(), name });
            setActiveCode(code);
          }}
        >
          <input
            aria-label="Join code"
            maxLength={6}
            onChange={(event) => setJoinCode(event.target.value)}
            placeholder="ROOM42"
            value={joinCode}
          />
          <button className="secondaryButton" type="submit">
            <Users size={18} />
            Join
          </button>
        </form>
      </section>

      <section className="matchList">
        <h2>Your rooms</h2>
        <div className="listStack">
          {(games ?? []).map((game) => (
            <button
              className="roomRow"
              key={game.joinCode}
              type="button"
              onClick={() => setActiveCode(game.joinCode)}
            >
              <span>{game.joinCode}</span>
              <small>{game.status}</small>
            </button>
          ))}
          {games?.length === 0 && <p className="muted">No rooms yet. Start one and send the code.</p>}
        </div>
      </section>
    </main>
  );
}

function CloudRoom({
  joinCode,
  name,
  onLeave,
}: {
  joinCode: string;
  name: string;
  onLeave: () => void;
}) {
  const game = useQuery(fn.getGame, { joinCode });
  const move = useMutation(fn.move);
  const chooseRule = useMutation(fn.chooseRule);
  const resetGame = useMutation(fn.resetGame);

  if (!game) {
    return <main className="signedOutPane"><p>Loading room {joinCode}...</p></main>;
  }

  return (
    <GameRoom
      game={game}
      name={name}
      onChooseRule={(ruleId) => chooseRule({ joinCode, ruleId })}
      onLeave={onLeave}
      onMove={(from, to, promotion) => move({ joinCode, from, to, promotion })}
      onReset={() => resetGame({ joinCode })}
    />
  );
}

function LocalRoom({ name }: { name: string }) {
  const [game, setGame] = useState<GameDoc>(() => newLocalGame());

  const applyMove = (from: string, to: string, promotion = "q") => {
    setGame((current) => advanceGame(current, from, to, promotion));
  };

  const choose = (ruleId?: string) => {
    setGame((current) => applyRuleChoice(current, ruleId));
  };

  return (
    <GameRoom
      game={game}
      name={name}
      onChooseRule={choose}
      onMove={applyMove}
      onReset={() => setGame(newLocalGame())}
    />
  );
}

function GameRoom({
  game,
  name,
  onMove,
  onChooseRule,
  onReset,
  onLeave,
}: {
  game: GameDoc;
  name: string;
  onMove: (from: string, to: string, promotion?: string) => Promise<unknown> | unknown;
  onChooseRule: (ruleId?: string) => Promise<unknown> | unknown;
  onReset: () => Promise<unknown> | unknown;
  onLeave?: () => void;
}) {
  const chess = useMemo(() => new Chess(game.fen), [game.fen]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const sound = useSoundFx(soundOn);
  const turn = chess.turn() as Side;
  const draftSeconds = game.pendingDraft
    ? Math.max(0, Math.ceil((game.pendingDraft.expiresAt - now) / 1000))
    : null;
  const whiteDraftIn = movesUntilDraft(game.turnCounts.w);
  const blackDraftIn = movesUntilDraft(game.turnCounts.b);
  const draftKey = game.pendingDraft ? `${game.joinCode}-${game.pendingDraft.player}-${game.pendingDraft.expiresAt}` : "";
  const lastMoveKey = `${game.fen}-${game.lastMove ?? ""}`;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (draftKey) sound("rule");
  }, [draftKey, sound]);

  useEffect(() => {
    if (game.lastMove) sound("turn");
  }, [lastMoveKey, game.lastMove, sound]);

  useEffect(() => {
    if (game.pendingDraft && game.pendingDraft.expiresAt <= now) {
      void onChooseRule(undefined);
    }
  }, [game.pendingDraft, now, onChooseRule]);

  const legalTargets = selected
    ? getLegalTargets(chess, selected, game.activeRules).map((move) => move.to)
    : [];

  const statusText = chess.isCheckmate()
    ? `${turn === "w" ? "Black" : "White"} wins by checkmate`
    : chess.isDraw()
      ? "Draw"
      : chess.inCheck()
        ? `${turn === "w" ? "White" : "Black"} is in check`
        : `${turn === "w" ? "White" : "Black"} to move`;

  return (
    <main className="gameLayout">
      <section className="boardPanel">
        <div className="roomStrip">
          <div>
            <p className="eyebrow">Room code</p>
            <strong>{game.joinCode}</strong>
          </div>
          <button
            className="iconButton"
            title="Copy room code"
            type="button"
            onClick={() => navigator.clipboard?.writeText(game.joinCode)}
          >
            <Copy size={18} />
          </button>
          <button
            className="iconButton"
            title={soundOn ? "Mute sounds" : "Enable sounds"}
            type="button"
            onClick={() => setSoundOn((value) => !value)}
          >
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          {onLeave && (
            <button className="ghostButton" type="button" onClick={onLeave}>
              Lobby
            </button>
          )}
        </div>

        <ChessBoard
          activeRules={game.activeRules}
          chess={chess}
          legalTargets={legalTargets}
          onSquareClick={(square) => {
            if (selected && legalTargets.includes(square)) {
              const playedMove = getLegalTargets(chess, selected, game.activeRules).find((move) => move.to === square);
              sound(playedMove?.captured ? "capture" : "move");
              void onMove(selected, square, "q");
              setSelected(null);
              return;
            }
            const piece = chess.get(square);
            setSelected(piece?.color === turn ? square : null);
          }}
          selected={selected}
        />
      </section>

      <aside className="sidePanel">
        <section className="statusBand">
          <div>
            <p className="eyebrow">Match state</p>
            <h2>{statusText}</h2>
            <p className="muted">Viewing as {name}</p>
          </div>
          <button className="iconButton" title="Reset board" type="button" onClick={() => onReset()}>
            <RefreshCcw size={18} />
          </button>
        </section>

        <section className="playersBand">
          <PlayerPlate side="w" player={game.players.w} active={turn === "w"} turns={game.turnCounts.w} />
          <PlayerPlate side="b" player={game.players.b} active={turn === "b"} turns={game.turnCounts.b} />
        </section>

        <section className="ruleCountdown">
          <Clock3 size={18} />
          <div>
            <p className="eyebrow">Next rule draft</p>
            <strong>
              White {whiteDraftIn} move{whiteDraftIn === 1 ? "" : "s"} away · Black {blackDraftIn} move
              {blackDraftIn === 1 ? "" : "s"} away
            </strong>
          </div>
        </section>

        {game.pendingDraft && (
          <section className="draftPanel">
            <div className="draftHeader">
              <div>
                <p className="eyebrow">Rule choice</p>
                <h2>{game.pendingDraft.player === "w" ? "White" : "Black"} chooses</h2>
              </div>
              <span className="timerPill">
                <Hourglass size={15} />
                {draftSeconds}s
              </span>
            </div>
            <div className="ruleChoices">
              {game.pendingDraft.choices.map((rule) => (
                <button
                  className="ruleCard choice"
                  key={rule.id}
                  type="button"
                  onClick={() => onChooseRule(rule.id)}
                >
                  <span>{kindLabel(rule.kind)}</span>
                  <strong>{rule.title}</strong>
                  <small>{rule.text}</small>
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="sectionTitle">
            <BadgeCheck size={18} />
            <h2>Active rules</h2>
          </div>
          <div className="activeRules">
            {game.activeRules.map((rule) => (
              <article className="ruleCard" key={`${rule.id}-${rule.createdAt}-${rule.targetSquare ?? ""}`}>
                <span>{kindLabel(rule.kind)} · hits {rule.target === "w" ? "White" : "Black"}</span>
                <strong>{rule.title}</strong>
                <small>
                  {rule.text}
                  {rule.targetSquare ? ` Target: ${rule.targetSquare}.` : ""}
                  {rule.remainingTurns ? ` ${rule.remainingTurns} turn(s) left.` : ""}
                </small>
              </article>
            ))}
            {game.activeRules.length === 0 && <p className="muted">No chaos yet. Three turns will fix that.</p>}
          </div>
        </section>
      </aside>
    </main>
  );
}

function ChessBoard({
  chess,
  selected,
  legalTargets,
  activeRules,
  onSquareClick,
}: {
  chess: Chess;
  selected: Square | null;
  legalTargets: string[];
  activeRules: ActiveRule[];
  onSquareClick: (square: Square) => void;
}) {
  const frozen = new Set(activeRules.map((rule) => rule.targetSquare).filter(Boolean));

  return (
    <div className="boardWrap">
      <div className="chessBoard">
        {ranks.flatMap((rank) =>
          files.map((file) => {
            const square = `${file}${rank}` as Square;
            const piece = chess.get(square);
            const dark = (files.indexOf(file) + ranks.indexOf(rank)) % 2 === 1;
            return (
              <button
                className={clsx("square", dark ? "dark" : "light", {
                  selected: selected === square,
                  legal: legalTargets.includes(square),
                  frozen: frozen.has(square),
                })}
                key={square}
                type="button"
                onClick={() => onSquareClick(square)}
              >
                <span className="coord">{file === "a" ? rank : ""}</span>
                <span className={clsx("piece", piece?.color)}>{piece ? pieceGlyph(piece.type, piece.color) : ""}</span>
                <span className="fileCoord">{rank === "1" ? file : ""}</span>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}

function PlayerPlate({
  side,
  player,
  active,
  turns,
}: {
  side: Side;
  player?: Player;
  active: boolean;
  turns: number;
}) {
  return (
    <div className={clsx("playerPlate", { active })}>
      <div className="sideToken">{side === "w" ? "W" : "B"}</div>
      <div>
        <strong>{player?.name ?? "Waiting"}</strong>
        <small>{turns} turns played</small>
      </div>
      {active && <Flag size={16} />}
    </div>
  );
}

type SoundKind = "move" | "capture" | "turn" | "rule";

function useSoundFx(enabled: boolean) {
  const audio = useRef<AudioContext | null>(null);

  return useCallback(
    (kind: SoundKind) => {
      if (!enabled) return;
      const AudioCtor = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioCtor) return;

      const ctx = audio.current ?? new AudioCtor();
      audio.current = ctx;
      const start = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, start);
      master.gain.exponentialRampToValueAtTime(kind === "capture" ? 0.18 : 0.12, start + 0.012);
      master.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      master.connect(ctx.destination);

      const tones: Record<SoundKind, number[]> = {
        move: [330, 420],
        capture: [160, 96],
        turn: [520],
        rule: [392, 523, 659],
      };

      tones[kind].forEach((frequency, index) => {
        const offset = index * 0.055;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = kind === "rule" ? "triangle" : "sine";
        oscillator.frequency.setValueAtTime(frequency, start + offset);
        gain.gain.setValueAtTime(0.001, start + offset);
        gain.gain.exponentialRampToValueAtTime(0.8, start + offset + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, start + offset + 0.16);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(start + offset);
        oscillator.stop(start + offset + 0.18);
      });
    },
    [audio, enabled],
  );
}

function newLocalGame(): GameDoc {
  return {
    joinCode: "LOCAL",
    fen: startingFen,
    players: {
      w: { userId: "local-white", name: "White seat" },
      b: { userId: "local-black", name: "Black seat" },
    },
    status: "playing",
    turnCounts: { w: 0, b: 0 },
    activeRules: [],
  };
}

function advanceGame(game: GameDoc, from: string, to: string, promotion = "q"): GameDoc {
  if (game.pendingDraft) return game;
  const chess = new Chess(game.fen);
  const side = chess.turn() as Side;
  const move = chess.move({ from, to, promotion });
  if (!move || isBlockedByRule(move, game.activeRules)) return game;

  const nextCounts = { ...game.turnCounts, [side]: game.turnCounts[side] + 1 };
  const nextRules = tickRules(game.activeRules, side);
  const nextGame: GameDoc = {
    ...game,
    fen: chess.fen(),
    turnCounts: nextCounts,
    activeRules: nextRules,
    pendingDraft: undefined,
    lastMove: `${move.from}-${move.to}`,
    status: chess.isGameOver() ? "finished" : "playing",
    winner: chess.isCheckmate() ? side : undefined,
  };

  if (nextCounts[side] > 0 && nextCounts[side] % 3 === 0 && !chess.isGameOver()) {
    nextGame.pendingDraft = createDraft(side, nextCounts.w + nextCounts.b);
  }
  return nextGame;
}

function applyRuleChoice(game: GameDoc, ruleId?: string): GameDoc {
  if (!game.pendingDraft) return game;
  const chosen =
    game.pendingDraft.choices.find((rule) => rule.id === ruleId) ??
    game.pendingDraft.choices[Math.floor(Math.random() * game.pendingDraft.choices.length)];
  const owner = game.pendingDraft.player;
  const target = chosen.scope === "enemy" ? opposite(owner) : owner;
  return {
    ...game,
    activeRules: [
      ...game.activeRules,
      {
        ...chosen,
        owner,
        target,
        createdAt: Date.now(),
        remainingTurns: chosen.kind === "permanent" ? undefined : chosen.kind === "perPiece" ? 2 : 1,
        targetSquare: chosen.kind === "perPiece" ? findRandomPieceSquare(game.fen, target) : undefined,
      },
    ],
    pendingDraft: undefined,
  };
}

function createDraft(player: Side, seed: number): Draft {
  const choices = [...ruleLibrary]
    .sort((a, b) => seeded(`${seed}-${a.id}`) - seeded(`${seed}-${b.id}`))
    .slice(0, 3);
  return {
    player,
    choices,
    expiresAt: Date.now() + 30_000,
  };
}

function getLegalTargets(chess: Chess, square: Square, rules: ActiveRule[]) {
  return chess.moves({ square, verbose: true }).filter((move) => !isBlockedByRule(move, rules));
}

function isBlockedByRule(
  move: { color: Color; piece: PieceSymbol; captured?: PieceSymbol; from: string },
  rules: ActiveRule[],
) {
  const side = move.color as Side;
  return rules.some((rule) => {
    if (rule.target !== side) return false;
    if (rule.targetSquare && rule.targetSquare !== move.from) return false;
    if (rule.id === "queen-customs") return move.piece === "q";
    if (rule.id === "bishop-toll") return move.piece === "b";
    if (rule.id === "rook-curfew") return move.piece === "r";
    if (rule.id === "pawn-truce") return move.piece === "p" && Boolean(move.captured);
    if (rule.id === "slow-knights") return move.piece === "n" && Boolean(move.captured);
    if (rule.id === "marked-piece") return Boolean(rule.targetSquare);
    return false;
  });
}

function tickRules(rules: ActiveRule[], sideToMove: Side) {
  return rules
    .map((rule) => {
      if (rule.kind === "permanent" || rule.target !== sideToMove || !rule.remainingTurns) return rule;
      return { ...rule, remainingTurns: rule.remainingTurns - 1 };
    })
    .filter((rule) => rule.kind === "permanent" || (rule.remainingTurns ?? 0) > 0);
}

function findRandomPieceSquare(fen: string, side: Side) {
  const chess = new Chess(fen);
  const candidates: string[] = [];
  chess.board().forEach((row, rowIndex) => {
    row.forEach((piece, colIndex) => {
      if (piece && piece.color === side && piece.type !== "k") {
        candidates.push(`${files[colIndex]}${8 - rowIndex}`);
      }
    });
  });
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function pieceGlyph(type: PieceSymbol, color: Color) {
  const glyphs: Record<string, string> = {
    wp: "♙",
    wn: "♘",
    wb: "♗",
    wr: "♖",
    wq: "♕",
    wk: "♔",
    bp: "♟",
    bn: "♞",
    bb: "♝",
    br: "♜",
    bq: "♛",
    bk: "♚",
  };
  return glyphs[`${color}${type}`];
}

function kindLabel(kind: RuleKind) {
  return {
    permanent: "Permanent",
    perTurn: "One turn",
    hinder: "Hinder",
    perPiece: "Per piece",
  }[kind];
}

function opposite(side: Side): Side {
  return side === "w" ? "b" : "w";
}

function movesUntilDraft(turnCount: number) {
  const remainder = turnCount % 3;
  return remainder === 0 ? 3 : 3 - remainder;
}

function seeded(text: string) {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 31 + text.charCodeAt(index)) % 9973;
  }
  return value;
}

export default App;
