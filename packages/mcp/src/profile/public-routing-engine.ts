/*!
 * @geoleaf/mcp — the public routing engines, and what they ask
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The plugin that computes a route calls the engine the profile names, and none by itself: a
 * public engine is someone's server, under terms the author of the map accepts by naming it.
 * What this server knows of the public ones is here: whether an address is theirs, what is said
 * before one is chosen, and the credit it asks for.
 */

import {
    type JsonObject,
    type ProfileDraft,
    isJsonObject,
    layerConfigPath,
    setValue,
    switchOff,
} from "@geoleaf/profile-kit";

import { layerConfig } from "./open-profile.js";

/** The Valhalla engine run by FOSSGIS, a German association, on donations. */
const FOSSGIS_HOST = "valhalla1.openstreetmap.de";

/** The demonstration engine of the OSRM project. */
const OSRM_HOST = "router.project-osrm.org";

/** What to know before naming the public engine — its terms, in one sentence. */
export const PUBLIC_ENGINE_TERMS = `https://${FOSSGIS_HOST} is a public Valhalla engine run by volunteers (FOSSGIS), for light use only: 10 requests a minute for the whole map, all its visitors together, no busy site, and no commercial service whose routes are an essential part. Terms: https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/`;

/**
 * The credit FOSSGIS asks for: the source, and a link to report an error of the map. Markup on
 * purpose, unlike the credits a tool receives: it is written here, and the map keeps its links.
 */
const FOSSGIS_CREDIT = {
    attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, Valhalla (FOSSGIS) · <a href="https://www.openstreetmap.org/fixthemap">Report a map error</a>',
    licence: "ODbL-1.0",
};

/** The host an address names, or `""`. */
const hostOf = (endpoint: unknown): string =>
    typeof endpoint === "string" && URL.canParse(endpoint) ? new URL(endpoint).hostname : "";

/** Whether the routing module names an engine. */
export const hasEngine = (routing: JsonObject): boolean =>
    typeof routing["endpoint"] === "string" && routing["endpoint"] !== "";

/** Whether the routing module names the public OSRM engine, which only computes car routes. */
export const isCarOnlyEngine = (routing: JsonObject): boolean =>
    hostOf(routing["endpoint"]) === OSRM_HOST;

/**
 * The draft with the route layer credited as its engine asks: the public one's credit is written
 * with its address and leaves with it. A credit written by someone else is left as it is.
 *
 * @param draft - The draft.
 * @param layer - The layer the route is drawn in.
 * @param routing - The settings of the routing module, as they will be written.
 * @returns The draft, credited.
 */
export function withEngineCredit(
    draft: ProfileDraft,
    layer: string,
    routing: JsonObject
): ProfileDraft {
    const config = layerConfigPath(layer);
    const data = layerConfig(draft, layer)["data"];
    const held = isJsonObject(data) ? data["attribution"] : undefined;
    const isOurs = held === FOSSGIS_CREDIT.attribution;
    const isPublic = hostOf(routing["endpoint"]) === FOSSGIS_HOST;
    const commands =
        isPublic && held === undefined
            ? Object.entries(FOSSGIS_CREDIT).map(([key, text]) =>
                  setValue(config, `/data/${key}`, text)
              )
            : isOurs && !isPublic
              ? Object.keys(FOSSGIS_CREDIT).map((key) => switchOff(config, `/data/${key}`))
              : [];
    return commands.reduce((d, command) => command.apply(d), draft);
}
