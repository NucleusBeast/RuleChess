"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SignInButton,
  UserButton,
  useUser,
} from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import clsx from "clsx";
import { api } from "../convex/_generated/api";
import {
  applyAfterMoveEffects,
  applyRuleActivation,
  createDraft,
  isBlockedByRule,
  kindLabel,
  movesUntilDraft,
  tickRules,
  type ActiveRule,
  type Draft,
  type Side,
} from "../convex/rules";
import {
  AlertTriangle,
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

type Toast = {
  id: number;
  tone: "error" | "info";
  message: string;
};

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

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
  resetRequest?: {
    requestedBy: string;
    requestedBySide: Side;
    requestedAt: number;
  };
  lastMove?: string;
  winner?: Side;
};

const startingFen = new Chess().fen();
const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
const ranks = ["8", "7", "6", "5", "4", "3", "2", "1"];

function App({ cloudEnabled }: { cloudEnabled: boolean }) {
  const [localName] = useState(() => `Guest ${Math.floor(1000 + Math.random() * 8999)}`);
  const [showLocalDemo, setShowLocalDemo] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, tone: Toast["tone"] = "error") => {
    const id = Date.now();
    setToasts((current) => [...current, { id, message, tone }].slice(-3));
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4200);
  }, []);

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
            <CloudAuthSlot />
          ) : (
            <span className="demoPill">Setup needed</span>
          )}
        </div>
      </header>

      {cloudEnabled ? (
        <CloudLobby showToast={showToast} />
      ) : showLocalDemo ? (
        <LocalRoom name={localName} showToast={showToast} />
      ) : (
        <CloudSetup onUseDemo={() => setShowLocalDemo(true)} />
      )}
      <ToastStack onDismiss={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))} toasts={toasts} />
    </div>
  );
}

function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: Toast[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="toastStack" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => (
        <button
          className={`toast toast-${toast.tone}`}
          key={toast.id}
          type="button"
          onClick={() => onDismiss(toast.id)}
        >
          <AlertTriangle size={18} />
          <span>{toast.message}</span>
        </button>
      ))}
    </div>
  );
}

function CloudAuthSlot() {
  const { isSignedIn } = useUser();

  if (isSignedIn) {
    return <UserButton />;
  }

  return (
    <SignInButton mode="modal">
      <button className="iconTextButton" type="button">
        <Shield size={18} />
        Sign in
      </button>
    </SignInButton>
  );
}

function CloudSetup({ onUseDemo }: { onUseDemo: () => void }) {
  return (
    <main className="signedOutPane setupPane">
      <div>
        <p className="eyebrow">Online mode is not configured</p>
        <h2>Add Clerk keys to enable login and realtime friend games.</h2>
      </div>
      <div className="setupSteps">
        <p>
          Required in <code>.env.local</code>:
        </p>
        <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...</code>
        <code>NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud</code>
        <code>CLERK_JWT_ISSUER_DOMAIN=https://your-clerk-issuer.clerk.accounts.dev</code>
        <p>
          Also create a Clerk JWT template named <code>convex</code>, then run <code>npx convex dev</code>.
        </p>
      </div>
      <button className="secondaryButton" type="button" onClick={onUseDemo}>
        Use local demo anyway
      </button>
    </main>
  );
}

function CloudLobby({ showToast }: { showToast: (message: string, tone?: Toast["tone"]) => void }) {
  const { user } = useUser();
  const [joinCode, setJoinCode] = useState("");
  const [activeCode, setActiveCode] = useState("");
  const games = useQuery(api.games.myGames, user ? {} : "skip");
  const createGame = useMutation(api.games.createGame);
  const joinGame = useMutation(api.games.joinGame);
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
    return <CloudRoom joinCode={activeCode} name={name} onLeave={() => setActiveCode("")} showToast={showToast} />;
  }

  return (
    <main className="lobbyGrid">
      <section className="controlBand">
        <button
          className="primaryButton"
          type="button"
          onClick={async () => {
            try {
              setActiveCode(String(await createGame({ name })));
            } catch (error) {
              showToast(errorMessage(error));
            }
          }}
        >
          <Plus size={18} />
          New match
        </button>
        <form
          className="joinForm"
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              const code = String(await joinGame({ joinCode: joinCode.trim().toUpperCase(), name }));
              setActiveCode(code);
            } catch (error) {
              showToast(errorMessage(error));
            }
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
  showToast,
}: {
  joinCode: string;
  name: string;
  onLeave: () => void;
  showToast: (message: string, tone?: Toast["tone"]) => void;
}) {
  const game = useQuery(api.games.getGame, { joinCode });
  const { user } = useUser();
  const move = useMutation(api.games.move);
  const chooseRule = useMutation(api.games.chooseRule);
  const resetGame = useMutation(api.games.resetGame);
  const confirmReset = useMutation(api.games.confirmReset);

  if (!game) {
    return <main className="signedOutPane"><p>Loading room {joinCode}...</p></main>;
  }

  return (
    <GameRoom
      game={game}
      name={name}
      currentUserId={user?.id}
      onChooseRule={(ruleId) => chooseRule({ joinCode, ruleId })}
      onResolveReset={(accept) => confirmReset({ joinCode, accept })}
      onLeave={onLeave}
      onMove={(from, to, promotion) => move({ joinCode, from, to, promotion })}
      onReset={() => resetGame({ joinCode })}
      showToast={showToast}
    />
  );
}

function LocalRoom({ name, showToast }: { name: string; showToast: (message: string, tone?: Toast["tone"]) => void }) {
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
      currentUserId={undefined}
      onChooseRule={choose}
      onMove={applyMove}
      onReset={() => setGame(newLocalGame())}
      showToast={showToast}
    />
  );
}

function GameRoom({
  game,
  name,
  currentUserId,
  onMove,
  onChooseRule,
  onReset,
  onResolveReset,
  onLeave,
  showToast,
}: {
  game: GameDoc;
  name: string;
  currentUserId?: string;
  onMove: (from: string, to: string, promotion?: string) => Promise<unknown> | unknown;
  onChooseRule: (ruleId?: string) => Promise<unknown> | unknown;
  onReset: () => Promise<unknown> | unknown;
  onResolveReset?: (accept: boolean) => Promise<unknown> | unknown;
  onLeave?: () => void;
  showToast: (message: string, tone?: Toast["tone"]) => void;
}) {
  const chess = useMemo(() => new Chess(game.fen), [game.fen]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const sound = useSoundFx(soundOn);
  const turn = chess.turn() as Side;
  const mySide = currentUserId ? sideForUser(game, currentUserId) : turn;
  const isMyTurn = !currentUserId || game.players[turn]?.userId === currentUserId;
  const canMovePieces = isMyTurn && game.status === "playing" && !game.pendingDraft;
  const resetPendingByMe = Boolean(currentUserId && game.resetRequest?.requestedBy === currentUserId);
  const shouldAnswerReset = Boolean(
    currentUserId && game.resetRequest && game.resetRequest.requestedBy !== currentUserId && onResolveReset,
  );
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
      void Promise.resolve(onChooseRule(undefined)).catch((error) => showToast(errorMessage(error)));
    }
  }, [game.pendingDraft, now, onChooseRule, showToast]);

  const legalTargets = selected
    ? getLegalTargets(chess, selected, game.activeRules).map((move) => move.to)
    : [];

  const statusText = chess.isCheckmate()
    ? `${turn === "w" ? "Black" : "White"} wins by checkmate`
    : chess.isDraw()
      ? "Draw"
      : chess.inCheck()
        ? `${turn === "w" ? "White" : "Black"} is in check`
        : isMyTurn
          ? "Your turn"
          : `${turn === "w" ? "White" : "Black"} to move`;

  return (
    <main className="gameLayout">
      {shouldAnswerReset && game.resetRequest && (
        <ResetRequestToast
          requestedBy={game.resetRequest.requestedBySide}
          onResolve={(accept) => {
            void Promise.resolve(onResolveReset?.(accept)).catch((error) => showToast(errorMessage(error)));
          }}
        />
      )}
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
          canMovePieces={canMovePieces}
          chess={chess}
          legalTargets={legalTargets}
          onSquareClick={(square) => {
            if (!canMovePieces) return;
            if (selected && legalTargets.includes(square)) {
              const playedMove = getLegalTargets(chess, selected, game.activeRules).find((move) => move.to === square);
              sound(playedMove?.captured ? "capture" : "move");
              void Promise.resolve(onMove(selected, square, "q")).catch((error) => showToast(errorMessage(error)));
              setSelected(null);
              return;
            }
            const piece = chess.get(square);
            setSelected(piece && piece.color === mySide && piece.color === turn ? square : null);
          }}
          selected={selected}
        />
      </section>

      <aside className="sidePanel">
        <section className={clsx("statusBand", isMyTurn ? "myTurn" : "theirTurn")}>
          <div>
            <p className="eyebrow">Match state</p>
            <h2>{statusText}</h2>
            <p className="muted">
              Viewing as {name}
              {mySide ? ` · ${mySide === "w" ? "White" : "Black"}` : ""}
            </p>
          </div>
          <button
            className="iconButton"
            disabled={Boolean(game.resetRequest)}
            title={resetPendingByMe ? "Waiting for opponent" : game.resetRequest ? "Reset request pending" : "Reset board"}
            type="button"
            onClick={() => {
              void Promise.resolve(onReset()).catch((error) => showToast(errorMessage(error)));
            }}
          >
            <RefreshCcw size={18} />
          </button>
        </section>
        {resetPendingByMe && <p className="pendingResetText">Waiting for the other player to confirm reset.</p>}

        <section className="playersBand">
          <PlayerPlate side="w" player={game.players.w} active={turn === "w"} mine={mySide === "w"} turns={game.turnCounts.w} />
          <PlayerPlate side="b" player={game.players.b} active={turn === "b"} mine={mySide === "b"} turns={game.turnCounts.b} />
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
                  onClick={() => {
                    void Promise.resolve(onChooseRule(rule.id)).catch((error) => showToast(errorMessage(error)));
                  }}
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
  canMovePieces,
  onSquareClick,
}: {
  chess: Chess;
  selected: Square | null;
  legalTargets: string[];
  activeRules: ActiveRule[];
  canMovePieces: boolean;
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
                  disabled: !canMovePieces,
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
  mine,
  turns,
}: {
  side: Side;
  player?: Player;
  active: boolean;
  mine: boolean;
  turns: number;
}) {
  return (
    <div className={clsx("playerPlate", { active, mine })}>
      <div className="sideToken">{side === "w" ? "W" : "B"}</div>
      <div>
        <strong>{player?.name ?? "Waiting"}</strong>
        <small>
          {active ? "To move" : `${turns} turns played`}
          {mine ? " · You" : ""}
        </small>
      </div>
      {active && <Flag size={16} />}
    </div>
  );
}

function ResetRequestToast({
  requestedBy,
  onResolve,
}: {
  requestedBy: Side;
  onResolve: (accept: boolean) => void;
}) {
  return (
    <div className="resetRequestToast" role="alertdialog" aria-modal="false">
      <div>
        <p className="eyebrow">Reset request</p>
        <strong>{requestedBy === "w" ? "White" : "Black"} wants to reset the board.</strong>
      </div>
      <div className="resetActions">
        <button className="secondaryButton" type="button" onClick={() => onResolve(false)}>
          Deny
        </button>
        <button className="primaryButton" type="button" onClick={() => onResolve(true)}>
          Confirm
        </button>
      </div>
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
  const turnNumber = nextCounts.w + nextCounts.b;
  const afterMove = applyAfterMoveEffects(
    chess.fen(),
    game.activeRules,
    {
      color: move.color,
      piece: move.piece,
      captured: move.captured,
      from: move.from,
      to: move.to,
    },
    side,
    turnNumber,
  );
  const afterTicks = tickRules(afterMove.fen, afterMove.activeRules, side, turnNumber);
  const nextGame: GameDoc = {
    ...game,
    fen: afterTicks.fen,
    turnCounts: nextCounts,
    activeRules: afterTicks.activeRules,
    pendingDraft: undefined,
    lastMove: `${move.from}-${move.to}`,
    status: chess.isGameOver() ? "finished" : "playing",
    winner: chess.isCheckmate() ? side : undefined,
  };

  if (nextCounts[side] > 0 && nextCounts[side] % 3 === 0 && !new Chess(afterTicks.fen).isGameOver()) {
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
  const activated = applyRuleActivation(game.fen, game.activeRules, chosen, owner, game.turnCounts.w + game.turnCounts.b);
  return {
    ...game,
    fen: activated.fen,
    activeRules: activated.activeRules,
    pendingDraft: undefined,
  };
}

function getLegalTargets(chess: Chess, square: Square, rules: ActiveRule[]) {
  return chess.moves({ square, verbose: true }).filter((move) => !isBlockedByRule(move, rules));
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

function errorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string") return error;
  return "Something went wrong. Please try again.";
}

function sideForUser(game: GameDoc, userId: string): Side | undefined {
  if (game.players.w?.userId === userId) return "w";
  if (game.players.b?.userId === userId) return "b";
  return undefined;
}

export default App;
