/*!
 * GeoLeaf Connector — forgetting the device
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * This plugin's part of `GeoLeaf.Storage.forgetDevice()`: no session it ever stored stays.
 *
 * 🛑 **NOT A SIGN-OUT, WHICH ENDS ONE SESSION.** The database keeps one record per API address, and
 * outlives the page: a device that served two addresses, or a page that has not called
 * `configure()` yet, left a valid token behind a report saying all was erased. So the step is
 * there from the evaluation of the plugin, needs no configuration, and empties the whole store.
 *
 * 🛑 **IT THROWS WHERE A SIGN-OUT DOES NOT.** A sign-out has nobody to tell; this step has a
 * report, read before the device changes hands.
 */

import { logout } from "./connector-api.js";
import { postSignedOutOf } from "./sign-out-channel.js";
import { clearTokens } from "./token-db.js";
import { TokenStore } from "./token-store.js";

/**
 * Ends the session in force — told to the other tabs, revoked under `"pair"` — then erases every
 * stored one, from memory and from the database. Rejects when the database refuses the erasure:
 * a token is still on the device.
 */
async function forgetSessions(): Promise<void> {
    await logout();
    TokenStore.forgetAllMemory();
    postSignedOutOf(await clearTokens());
}

/**
 * Registers {@link forgetSessions} with the core. The façade is read through a narrow shape; a
 * core that predates the member registers nothing.
 */
export function registerForgetSessions(): void {
    (
        globalThis as {
            GeoLeaf?: {
                Storage?: { registerForgetStep?: (id: string, step: () => unknown) => void };
            };
        }
    ).GeoLeaf?.Storage?.registerForgetStep?.("connector", forgetSessions);
}
