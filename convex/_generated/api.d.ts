/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as games from "../games.js";
import type * as rules_engine from "../rules/engine.js";
import type * as rules_index from "../rules/index.js";
import type * as rules_registry from "../rules/registry.js";
import type * as rules_rules_bishopToll from "../rules/rules/bishopToll.js";
import type * as rules_rules_boardMechanics from "../rules/rules/boardMechanics.js";
import type * as rules_rules_combat from "../rules/rules/combat.js";
import type * as rules_rules_markedPiece from "../rules/rules/markedPiece.js";
import type * as rules_rules_movementPhysics from "../rules/rules/movementPhysics.js";
import type * as rules_rules_pawnTruce from "../rules/rules/pawnTruce.js";
import type * as rules_rules_promotions from "../rules/rules/promotions.js";
import type * as rules_rules_queenCustoms from "../rules/rules/queenCustoms.js";
import type * as rules_rules_rookCurfew from "../rules/rules/rookCurfew.js";
import type * as rules_rules_slowKnights from "../rules/rules/slowKnights.js";
import type * as rules_types from "../rules/types.js";
import type * as rules_utils from "../rules/utils.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  games: typeof games;
  "rules/engine": typeof rules_engine;
  "rules/index": typeof rules_index;
  "rules/registry": typeof rules_registry;
  "rules/rules/bishopToll": typeof rules_rules_bishopToll;
  "rules/rules/boardMechanics": typeof rules_rules_boardMechanics;
  "rules/rules/combat": typeof rules_rules_combat;
  "rules/rules/markedPiece": typeof rules_rules_markedPiece;
  "rules/rules/movementPhysics": typeof rules_rules_movementPhysics;
  "rules/rules/pawnTruce": typeof rules_rules_pawnTruce;
  "rules/rules/promotions": typeof rules_rules_promotions;
  "rules/rules/queenCustoms": typeof rules_rules_queenCustoms;
  "rules/rules/rookCurfew": typeof rules_rules_rookCurfew;
  "rules/rules/slowKnights": typeof rules_rules_slowKnights;
  "rules/types": typeof rules_types;
  "rules/utils": typeof rules_utils;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
