/*!
 * GeoLeaf Core (offline capability) — The authentication mark of a write request
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The mark a write request carries, saying what its layer declared under `write.auth`.
 *
 * Its own module because two writers need it and one imports the other: the drain
 * (`push-engine.ts`) and the read-back of a conflict (`conflict-store.ts`).
 */

import type { WriteAuth } from "../../../contracts/sync.contract.js";

/**
 * Member of a request's `init` that carries what the layer declared under `write.auth`.
 *
 * 🛑 **A mark on the request, because the core cannot name who holds the token.** A write is
 * authenticated by whoever intercepts `fetch` — the connector plugin, or a host's own wrapper
 * — and the core imports neither. So the layer's declaration travels with the request it
 * concerns, where an interceptor reads it: `none` tells it to attach no credential, even to a
 * URL it would otherwise serve. `fetch` itself ignores a member it does not know, so with no
 * interceptor installed the mark changes nothing and reaches no server.
 *
 * ⚠️ **Written twice, and held equal by a guard.** The connector reads the same name
 * (`fetch-interceptor.ts`) and neither side may import the other;
 * `write-auth-mark.guard.test.ts` fails the day the two differ.
 */
const WRITE_AUTH_MARK = "geoleafWriteAuth";

/** A request `init` that may carry {@link WRITE_AUTH_MARK}. */
export type MarkedRequestInit = RequestInit & { geoleafWriteAuth?: WriteAuth };

/**
 * The mark of a target, as a fragment to spread into an `init` — empty when it declares none.
 *
 * ⚠️ **Every request of a write carries it, the read-back of a conflict included.** That one
 * left without it until 02/12/2026, and the connector put the session token on a layer that
 * declares `auth: "none"`.
 *
 * @param target - What the layer declared, under `write.auth`.
 * @returns The fragment to spread into the request's `init`.
 */
export function authMark(target: { auth?: WriteAuth | null }): { geoleafWriteAuth?: WriteAuth } {
    return target.auth ? { [WRITE_AUTH_MARK]: target.auth } : {};
}
