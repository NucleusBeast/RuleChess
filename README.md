# Rulebreakers Chess

A Vite + React chess app for playing with friends, authenticated by Clerk and synced through Convex.

## What is built

- Clerk sign-in gate for realtime rooms.
- Convex database schema and game mutations for room creation, joining, moves, resets, active rules, and timed rule drafts.
- Standard chess legality through `chess.js`.
- Variant rules every 3 turns per player.
- A 30-second rule draft timer. If the timer expires, a random offered rule is applied.
- Both players can see active rules and each player's countdown to their next rule draft.
- Local demo mode when environment variables are missing, so the UI is still playable without cloud setup.

## Setup

1. Copy `.env.example` to `.env.local`.
2. Add your Clerk publishable key and Convex deployment URL:

```bash
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
VITE_CONVEX_URL=https://...convex.cloud
CLERK_JWT_ISSUER_DOMAIN=https://...clerk.accounts.dev
```

3. Start Convex in one terminal:

```bash
npx convex dev
```

4. Start the app:

```bash
npm run dev
```

The app falls back to a local demo room until both `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_CONVEX_URL` are present.
