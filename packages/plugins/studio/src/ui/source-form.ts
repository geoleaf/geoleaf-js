/*!
 * @geoleaf-plugins/studio — declaring a remote source, and testing it first
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The second way to give a layer its data: an address instead of a file. The form names the
 * family the map will read, checks the address as it is typed (`https:` only, `wss:` for a
 * WebSocket feed), tests it from this page on request, and declares it. A GeoJSON source takes
 * two complements here: a `mapping` block for a third-party JSON, and a realtime feed.
 */

import { createEl } from "@geoleaf/host-runtime";

import type { RealtimeDecl } from "../domain/commands/source.js";
import type { JsonObject } from "../domain/json.js";
import { type SourceDecl, readsGeoJson, sourceKindOf } from "../domain/source.js";
import { checkUrl } from "../domain/url-policy.js";
import type { Notice } from "../services/import.js";

import type { ImportReport } from "./data-tab.js";
import { labelWith, textEl as text } from "./dom.js";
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
    | { readonly type: "refuse"; readonly reason: Notice };

/** What the source form shows. */
interface SourceFormView {
    readonly layerId: string;
    readonly config: JsonObject;
    readonly report: ImportReport | null;
    readonly busy: boolean;
}

/** The remote families, in the order the form offers them. */
const KINDS = ["httpsFile", "dataUrl", "ogcApi", "vectorTiles", "flatgeobuf", "inline"] as const;
type RemoteKind = (typeof KINDS)[number];

/** Optional fields, by the kinds that show them. */
const EXTRA: ReadonlyArray<readonly [field: string, kinds: readonly RemoteKind[]]> = [
    ["collectionId", ["ogcApi"]],
    ["layerName", ["vectorTiles"]],
    ["mapping", ["httpsFile", "dataUrl"]],
    ["itemsPath", ["httpsFile", "dataUrl"]],
];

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
    const outcome = outcomeList(`${id}-outcome`, view.report);
    tieTo(url.input, outcome, view.report);
    const sync = (): void => {
        const k = kind.input.value as RemoteKind;
        url.row.hidden = k === "inline";
        for (const [name, kinds] of EXTRA) {
            const extra = extras.get(name);
            if (extra) extra.row.hidden = !kinds.includes(k);
        }
    };
    kind.input.addEventListener("change", sync);
    sync();
    const read = (): SourceDecl | Notice => readDecl(kind.input.value as RemoteKind, url, extras);
    const test = button("studio.source.test", view.busy, () => {
        const decl = read();
        act("kind" in decl ? { type: "test", decl } : { type: "refuse", reason: decl });
    });
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const decl = read();
        if (!("kind" in decl)) return act({ type: "refuse", reason: decl });
        const address = "url" in decl ? decl.url : "tilesUrl" in decl ? decl.tilesUrl : "";
        act({ type: "declare", decl, warnings: keyWarnings(address) });
    });
    const declare = button("studio.source.declare", view.busy, () => undefined, "submit");
    form.append(kind.row, url.row, ...[...extras.values()].map((f) => f.row), test, declare);
    if (view.busy) form.setAttribute("aria-busy", "true");
    panel.append(form, outcome);
    if (current && readsGeoJson(current)) renderRealtime(panel, id, act);
}

function readDecl(kind: RemoteKind, url: Field, extras: Map<string, Field>): SourceDecl | Notice {
    if (kind === "inline") return { kind: "inline" };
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
            const mapping = name
                ? { name, ...(opt("itemsPath") ? { itemsPath: opt("itemsPath") } : {}) }
                : undefined;
            return { kind, url: checked.url, ...(mapping ? { mapping } : {}) };
        }
    }
}

const FEEDS = ["polling", "sse", "websocket"] as const;

/** The realtime complement: a feed that updates the features the source loaded. */
function renderRealtime(panel: HTMLElement, id: string, act: (action: SourceAction) => void): void {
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
        if (!checked.ok) return act({ type: "refuse", reason: { key: checked.reason } });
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
    panel.append(form);
}
