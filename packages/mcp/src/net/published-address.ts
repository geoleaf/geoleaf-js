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

/**
 * Every address a JSON value holds: each string that starts with `http:`, `https:` or `wss:`.
 *
 * @param value - A document of a profile, or a part of one.
 * @returns The addresses, trimmed, in the order met.
 */
export function addressesIn(value: unknown): string[] {
    const found: string[] = [];
    const walk = (v: unknown): void => {
        if (typeof v === "string" && /^(https?|wss):\/\//i.test(v.trim())) found.push(v.trim());
        else if (Array.isArray(v)) v.forEach(walk);
        else if (v !== null && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(value);
    return found;
}
