/*!
 * @geoleaf-plugins/studio — declaring a remote source, and testing it first
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The second way to give a layer its data: an address instead of a file. The form names the
 * family the map will read, checks the address when it is tested or declared (`https:` only,
 * `wss:` for a WebSocket feed), tests it from this page on request, and declares it. A GeoJSON source takes
 * two complements here: a `mapping` block for a third-party JSON, and a realtime feed. An image
 * is a family too: its fields are the raster form's, and declaring it turns the layer into one.
 */

import { createEl } from "@geoleaf/host-runtime";

import type { RealtimeDecl } from "../domain/commands/source.js";
import type { JsonObject } from "../domain/json.js";
import { isIdentifier } from "../domain/paths.js";
import { type JsonObject as Json, isJsonObject } from "../domain/json.js";
import { type SourceDecl, readsGeoJson, sourceKindOf } from "../domain/source.js";
import { checkUrl } from "../domain/url-policy.js";
import type { Notice } from "../services/import.js";

import type { ImportReport } from "./data-tab.js";
import { labelWith, textEl as text } from "./dom.js";
import { rasterFields } from "./raster-form.js";
import type { ReadService } from "./service-picks.js";
import {
    button,
    type Field,
    field,
    keyWarnings,
    outcomeList,
    select,
    tieTo,
    translated,
} from "./form-parts.js";

/** What the source form asks for. */
export type SourceAction =
    | { readonly type: "test"; readonly decl: SourceDecl }
    | { readonly type: "declare"; readonly decl: SourceDecl; readonly warnings: Notice[] }
    | { readonly type: "realtime"; readonly realtime: RealtimeDecl | null }
    /** Read a WMS or WMTS service's capabilities, for a raster source to pick from. */
    | { readonly type: "read"; readonly url: string; readonly kind: "wms" | "wmts" }
    | {
          readonly type: "refuse";
          readonly reason: Notice;
          /** The form that refused, when it is the realtime one. */
          readonly in?: "realtime";
      };

/** What the source form shows. */
interface SourceFormView {
    readonly layerId: string;
    readonly config: JsonObject;
    readonly report: ImportReport | null;
    /** The outcome of the realtime form, said under it. */
    readonly realtimeReport?: ImportReport | null;
    readonly busy: boolean;
    /** The service last read for this layer's raster source. */
    readonly rasterService?: ReadService | null;
}

/** The remote families, in the order the form offers them. */
const KINDS = [
    "httpsFile",
    "dataUrl",
    "ogcApi",
    "vectorTiles",
    "flatgeobuf",
    "raster",
    "inline",
] as const;
type RemoteKind = (typeof KINDS)[number];

/** Optional fields, by the kinds that show them. */
const EXTRA: ReadonlyArray<readonly [field: string, kinds: readonly RemoteKind[]]> = [
    ["collectionId", ["ogcApi"]],
    ["layerName", ["vectorTiles"]],
    ["mapping", ["httpsFile", "dataUrl"]],
    ["itemsPath", ["httpsFile", "dataUrl"]],
];

/** Whether the report says the source was just declared. */
function declared(report: ImportReport | null): boolean {
    const key = report?.notices[0]?.key;
    return key === "studio.source.declared" || key === "studio.source.unchanged";
}

/**
 * Adds the source form, and the realtime form under a GeoJSON source, to the Data tab.
 *
 * @param panel - The Data tab.
 * @param view - What to show.
 * @param act - Runs what the form asks for.
 */
export function renderSourceForm(
    panel: HTMLElement,
    view: SourceFormView,
    act: (action: SourceAction) => void
): void {
    const id = `gl-studio-src-${view.layerId}`;
    const form = createEl("form", "gl-studio-form gl-studio-source-form", { id });
    form.append(text("h3", "gl-studio-subtitle", labelWith("studio.source.title")));
    const kind = select(
        `${id}-kind`,
        "studio.source.kind",
        translated(KINDS, "studio.source.option.")
    );
    const current = sourceKindOf(view.config);
    if (current && (KINDS as readonly string[]).includes(current)) kind.input.value = current;
    const url = field(`${id}-url`, "studio.source.url", "url");
    const extras = new Map(
        EXTRA.map(([name]) => [name, field(`${id}-${name}`, `studio.source.${name}`, "text")])
    );
    const data = isJsonObject(view.config.data) ? view.config.data : {};
    const raster = rasterFields(
        {
            id,
            service: view.rasterService ?? null,
            current: isJsonObject(data.raster) ? (data.raster as Json) : null,
            busy: view.busy,
        },
        (address, kindRead) => act({ type: "read", url: address, kind: kindRead }),
        (reason) => act({ type: "refuse", reason })
    );
    // A service just read reopens the form on the raster family, its lists to pick from.
    if (view.rasterService) kind.input.value = "raster";
    const outcome = outcomeList(`${id}-outcome`, view.report);
    tieTo(url.input, outcome, view.report);
    if (declared(view.report)) {
        // Declared: the address now shows masked as the current source — kept here, a key would
        // stay in clear on a shared screen. The fields start empty again.
        const rasterInputs = raster.box.querySelectorAll<HTMLInputElement>("input[data-keep]");
        for (const input of [
            url.input,
            ...[...extras.values()].map((f) => f.input),
            ...rasterInputs,
        ]) {
            input.removeAttribute("data-keep");
        }
    }
    const sync = (): void => {
        const k = kind.input.value as RemoteKind;
        url.row.hidden = k === "inline" || k === "raster";
        raster.box.hidden = k !== "raster";
        for (const [name, kinds] of EXTRA) {
            const extra = extras.get(name);
            if (extra) extra.row.hidden = !kinds.includes(k);
        }
    };
    kind.input.addEventListener("change", sync);
    sync();
    const read = (): SourceDecl | Notice =>
        kind.input.value === "raster"
            ? raster.read()
            : readDecl(kind.input.value as RemoteKind, url, extras);
    const test = button("studio.source.test", view.busy, () => {
        const decl = read();
        act("kind" in decl ? { type: "test", decl } : { type: "refuse", reason: decl });
    });
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const decl = read();
        if (!("kind" in decl)) return act({ type: "refuse", reason: decl });
        const address = addressOf(decl);
        act({ type: "declare", decl, warnings: keyWarnings(address) });
    });
    const declare = button("studio.source.declare", view.busy, () => undefined, "submit");
    form.append(
        kind.row,
        url.row,
        raster.box,
        ...[...extras.values()].map((f) => f.row),
        test,
        declare
    );
    if (view.busy) form.setAttribute("aria-busy", "true");
    panel.append(form, outcome);
    if (current && readsGeoJson(current)) {
        renderRealtime(panel, id, view.realtimeReport ?? null, act);
    }
}

/** The address a source names, judged for a key it would publish. */
function addressOf(decl: SourceDecl): string {
    if (decl.kind === "raster") {
        const { url, getCapabilitiesUrl } = decl.raster;
        return typeof url === "string"
            ? url
            : typeof getCapabilitiesUrl === "string"
              ? getCapabilitiesUrl
              : "";
    }
    return "url" in decl ? (decl.url ?? "") : "tilesUrl" in decl ? decl.tilesUrl : "";
}

function readDecl(kind: RemoteKind, url: Field, extras: Map<string, Field>): SourceDecl | Notice {
    if (kind === "inline") return { kind: "inline" };
    if (kind === "raster") return { key: "studio.raster.kind" };
    const checked = checkUrl(url.input.value, "https");
    if (!checked.ok) return { key: checked.reason };
    const opt = (name: string): string => extras.get(name)?.input.value.trim() ?? "";
    switch (kind) {
        case "ogcApi":
            return {
                kind,
                url: checked.url,
                ...(opt("collectionId") ? { collectionId: opt("collectionId") } : {}),
            };
        case "vectorTiles":
            return {
                kind,
                tilesUrl: checked.url,
                ...(opt("layerName") ? { layerName: opt("layerName") } : {}),
            };
        case "flatgeobuf":
            return { kind, url: checked.url };
        default: {
            const name = opt("mapping");
            // The block's name becomes a key of the mapping file: refused here, by the message
            // every identifier of the studio gets, rather than thrown by the command.
            if (name && !isIdentifier(name)) return { key: "studio.id.invalid" };
            const mapping = name
                ? { name, ...(opt("itemsPath") ? { itemsPath: opt("itemsPath") } : {}) }
                : undefined;
            return { kind, url: checked.url, ...(mapping ? { mapping } : {}) };
        }
    }
}

const FEEDS = ["polling", "sse", "websocket"] as const;

/** The realtime complement: a feed that updates the features the source loaded. */
function renderRealtime(
    panel: HTMLElement,
    id: string,
    report: ImportReport | null,
    act: (action: SourceAction) => void
): void {
    const form = createEl("form", "gl-studio-form gl-studio-source-form", { id: `${id}-rt` });
    form.append(text("h3", "gl-studio-subtitle", labelWith("studio.realtime.title")));
    const feed = select(
        `${id}-rt-source`,
        "studio.realtime.source",
        translated(FEEDS, "studio.realtime.feed.")
    );
    const url = field(`${id}-rt-url`, "studio.realtime.url", "url");
    const every = field(`${id}-rt-every`, "studio.realtime.every", "number");
    every.input.setAttribute("min", "1");
    feed.input.addEventListener("change", () => {
        every.row.hidden = feed.input.value !== "polling";
    });
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const source = feed.input.value as RealtimeDecl["source"];
        const checked = checkUrl(url.input.value, source === "websocket" ? "websocket" : "https");
        if (!checked.ok) {
            return act({ type: "refuse", reason: { key: checked.reason }, in: "realtime" });
        }
        const seconds = Number(every.input.value);
        const intervalMs =
            source === "polling" && seconds >= 1 ? { intervalMs: Math.round(seconds * 1000) } : {};
        act({ type: "realtime", realtime: { source, url: checked.url, ...intervalMs } });
    });
    const remove = button("studio.realtime.remove", false, () =>
        act({ type: "realtime", realtime: null })
    );
    const apply = button("studio.realtime.apply", false, () => undefined, "submit");
    form.append(feed.row, url.row, every.row, apply, remove);
    const outcome = outcomeList(`${id}-rt-outcome`, report);
    tieTo(url.input, outcome, report);
    panel.append(form, outcome);
}
