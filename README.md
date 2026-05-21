# Rulebreakers Chess

A Next.js chess app for playing with friends, authenticated by Clerk and synced through Convex.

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
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
NEXT_PUBLIC_CONVEX_URL=https://...convex.cloud
CLERK_JWT_ISSUER_DOMAIN=https://...clerk.accounts.dev
```

3. In Clerk, create a JWT template named `convex`.

4. Add the same issuer value to your Convex deployment:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-clerk-issuer.clerk.accounts.dev
```

5. Start Convex and Next.js together:

```bash
npm run dev:cloud
```

Or start Convex in one terminal:

```bash
npx convex dev
```

And the app in another:

```bash
npm run dev
```

The app is cloud-first. If Clerk or Convex variables are missing, it shows a setup screen instead of pretending online play is active.
The local Next.js server runs at `http://127.0.0.1:5173`.

## Adding Rules

Rules live in `convex/rules/rules`, one file per rule. To add a rule:

1. Create a new file that exports a `RuleDefinition`.
2. Add it to `convex/rules/registry.ts`.
3. Use `blocksMove` for move restrictions and `activate` for setup such as choosing a target square.

The same rule engine is imported by both the Convex backend and the Next.js client, so local preview and online games stay in sync.
