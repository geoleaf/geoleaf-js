/*!
 * @geoleaf/mcp — the address a tool may write into a profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The one check every tool runs before it writes an address into a profile. A profile is
 * published with its addresses, and each is fetched by every visitor's browser — and first by the
 * preview page, in the user's own: an address of the machine or of the local network would make
 * that browser read it. So an address is refused at write time, as the export refuses it: `https:`
 * only, no user name, no local name, no name without a domain, no internal IP — written as such or
 * spelled inside a name —, and no placeholder in the host but a leading `{s}.`.
 *
 * The address is read as text alone, never fetched here. A public name that resolves to an
 * internal address is therefore not seen: see the threat model of the server.
 */

import { checkUrl, carriesKey } from "@geoleaf/profile-kit";

import { refuse, type Outcome } from "../tool.js";
import { shownAddress } from "./fetch-contract.js";
import { publishable } from "./ip-ranges.js";

/**
 * Why an address may not be written because of where it leads, or `null`.
 *
 * @param address - The address, as the client gave it.
 * @returns The refusal `address`, the address handed back masked and without credentials under
 *   `details.address`; `null` for a public `https:` address.
 */
function localAddressRefusal(address: string): Outcome | null {
    const checked = checkUrl(address, "https");
    if (checked.ok && publishable(address)) return null;
    return refuse(
        "address",
        "the map's addresses are fetched by each visitor's browser: a public https address, without a user name, a local name or an internal IP",
        { address: shownAddress(address) }
    );
}

/**
 * Why an address may not be written because of a key it carries, or `null`.
 *
 * @param address - The address, as the client gave it.
 * @returns The refusal `key-in-address`, the address handed back without its query and its
 *   fragment — a credential by a name the mask does not know would be in them —, the key of its
 *   path masked; `null` when the kit sees none.
 */
function keyRefusal(address: string): Outcome | null {
    if (!carriesKey(address)) return null;
    return refuse(
        "key-in-address",
        "the address carries a key, which the map would publish (see details.address, query left out): use a keyless service",
        { address: shownAddress(address.split(/[?#]/)[0] ?? "") }
    );
}

/**
 * Why an address may not be written into a profile, or `null`: where it leads, then what it
 * carries.
 *
 * @param address - The address, as the client gave it.
 * @returns The refusal of {@link localAddressRefusal} or of {@link keyRefusal}, or `null`.
 */
export function addressRefusal(address: string): Outcome | null {
    return localAddressRefusal(address) ?? keyRefusal(address);
}

/** An address a browser follows out of the page's origin: by its scheme, or by the page's own. */
const ABSOLUTE = /^(?:https?|wss?):[/\\]/i;
const OF_PAGE_SCHEME = /^[/\\]{2}[^\s/\\]/;

/**
 * Every address a JSON value holds: each string a browser reads as an `http:`, `https:`, `ws:` or
 * `wss:` address, the ones that leave the scheme to the page included.
 *
 * @param value - A document of a profile, or a part of one.
 * @returns The addresses, trimmed, in the order met; `//host/…` is given as `https://host/…`.
 */
export function addressesIn(value: unknown): string[] {
    const found: string[] = [];
    const walk = (v: unknown): void => {
        if (typeof v === "string") {
            // A tab or a line break inside an address is skipped by the browser.
            const text = v.replace(/[\t\n\r]/g, "").trim();
            if (ABSOLUTE.test(text)) found.push(text);
            else if (OF_PAGE_SCHEME.test(text)) found.push(`https:${text}`);
        } else if (Array.isArray(v)) v.forEach(walk);
        else if (v !== null && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(value);
    return found;
}
