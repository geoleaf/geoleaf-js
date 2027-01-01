/*!
 * @geoleaf/mcp — the preview page
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The script of the preview page, in the user's browser. It opens its session with the code in
 * its URL, boots GeoLeaf on the profile the server holds, then listens to the server: reload on a
 * new profile, answer what the map draws, restyle a layer, capture the map.
 *
 * Every message from the server is checked by shape before it is acted on, and every text the
 * page shows goes through `textContent`. The session secret the opening code earns is kept in this
 * script's memory only and sent as an `Authorization` header, never as a cookie — a browser would
 * send a cookie of `127.0.0.1` to every other local server — nor in a URL. A page reloaded by hand
 * has lost it, and says so: a new opening link is needed.
 */

/** The parts of the GeoLeaf namespace this page uses. */
interface GeoLeafHost {
    readonly _version?: string;
    readonly plugins: {
        registerLazy(id: string, loader: () => Promise<unknown>): void;
        load(id: string): Promise<unknown>;
    };
    mount(
        target: HTMLElement,
        options: Record<string, unknown>
    ): { readonly ready: Promise<unknown> };
    readonly Introspection: { getActiveModules(): ReadonlyArray<{ id?: string; name?: string }> };
    readonly Layers: {
        listLayerIds(): string[];
        getFeatureCount(id: string): number;
        getFeatures(id: string): unknown[];
        isVisible(id: string): boolean;
    };
    readonly GeoJSON: {
        setLayerStyle(id: string, style: Record<string, unknown>): boolean;
        setWorkerUrl(url: string): void;
    };
    readonly Core: { getMap(): { getNativeMap?(): NativeMap | undefined } | null };
    /** The core's log record, secrets redacted: what it refused without raising. */
    readonly Log?: { getEntries?(): ReadonlyArray<{ level?: unknown; message?: unknown }> };
    readonly Baselayers?: { getActiveKey?(): string | null };
}

declare global {
    interface Window {
        /** Set by the core's bundle once imported. */
        GeoLeaf?: GeoLeafHost;
    }
}

/** The parts of MapLibre's map this page uses. */
interface NativeMap {
    getCanvas(): HTMLCanvasElement;
    once(event: "render" | "idle", listener: () => void): void;
    loaded(): boolean;
    triggerRepaint(): void;
    getBounds(): { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number };
    getStyle(): { layers?: unknown[] } | undefined;
}

/** The longest a capture waits for the basemap's tiles: the channel answers within 15 s. */
const SETTLE_MS = 8_000;

/**
 * Waits until the map has every tile it shows, or `SETTLE_MS` — a map that never settles (a tile
 * server down) is still captured.
 *
 * @returns Whether it settled.
 */
function settled(map: NativeMap): Promise<boolean> {
    if (map.loaded()) return Promise.resolve(true);
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), SETTLE_MS);
        map.once("idle", () => {
            clearTimeout(timer);
            resolve(true);
        });
    });
}

/** What the server holds for the page to boot. */
interface ShownProfile {
    readonly id: string;
    readonly revision: number;
    readonly profile: Record<string, unknown>;
    readonly bundle: Record<string, unknown>;
    readonly needs: readonly string[];
    readonly served: readonly string[];
    /** `/s/<key>`: the page's folder that carries the session's data key. */
    readonly dataBase: string;
}

/** A summary of a `geoleaf:join:report`. */
interface JoinSummary {
    readonly layerId: string;
    readonly status: string;
    readonly cause?: string;
    readonly joined: number;
    readonly featuresWithoutRow: number;
    readonly sampleWithoutRow: string[];
}

/** Where the page loads the engine and the core from: the server's closed list of files. */
const ENGINE_URL = "/engine/maplibre-gl.mjs";
const CORE_URL = "/core/geoleaf.esm.js";
// The core looks for its worker next to a `<script>` named after it; loaded by `import()`, it has
// none to find, so the page names the worker's address itself.
const WORKER_URL = "/core/geojson-worker.js";

const MAX_ERRORS = 50;
const MAX_TEXT = 2000;
/** The longest error kept: the server quotes less. */
const MAX_ERROR_TEXT = 500;
/** The longest join key reported: the server's schema keeps no more. */
const MAX_KEY = 200;
/** The join keys reported per join. */
const MAX_SAMPLE = 10;

const state = {
    revision: 0,
    phase: "booting" as "booting" | "ready" | "failed",
    failure: undefined as { reason: string; message: string } | undefined,
    errors: [] as string[],
    joins: new Map<string, JoinSummary>(),
    /** The origins the page's policy refused a request to. */
    blocked: new Set<string>(),
};

/** The most refused origins reported. */
const MAX_BLOCKED = 20;

const isFrench = navigator.language.toLowerCase().startsWith("fr");
const WORDS = {
    waiting: isFrench
        ? "En attente d'un profil : demandez à votre IA de l'afficher."
        : "Waiting for a profile: ask your AI to show one.",
    spent: isFrench
        ? "Ce lien d'ouverture a déjà servi. Demandez à votre IA un nouveau lien (show_profile)."
        : "This opening link was already used. Ask your AI for a new one (show_profile).",
    reopen: isFrench
        ? "Cet aperçu a été rechargé ou ouvert sans son lien : il n'est plus relié à votre IA. Demandez-lui de rouvrir l'aperçu (show_profile), puis ouvrez le nouveau lien."
        : "This preview was reloaded or opened without its link: it is no longer linked to your AI. Ask it to open the preview again (show_profile), then open the new link.",
    replaced: isFrench
        ? "Un aperçu plus récent est ouvert ailleurs : celui-ci n'est plus relié à votre IA. Vous pouvez fermer cet onglet."
        : "A newer preview is open elsewhere: this one is no longer linked to your AI. You may close this tab.",
    silent: isFrench
        ? "Cet aperçu n'a pas répondu à temps : il n'est plus relié à votre IA. Demandez-lui de rouvrir l'aperçu (show_profile), puis ouvrez le nouveau lien."
        : "This preview did not answer in time: it is no longer linked to your AI. Ask it to open the preview again (show_profile), then open the new link.",
    lost: isFrench
        ? "Le serveur GeoLeaf ne répond plus : l'aperçu n'est plus relié à votre IA."
        : "The GeoLeaf server stopped answering: the preview is no longer linked to your AI.",
    failed: isFrench ? "Le profil n'a pas pu démarrer : " : "The profile could not start: ",
};

function banner(text: string | null, tone: "info" | "error" = "info"): void {
    const el = document.getElementById("gl-preview-banner");
    if (el === null) return;
    el.hidden = text === null;
    el.textContent = text ?? "";
    el.classList.toggle("gl-preview-banner--error", tone === "error");
}

/** The page's folder under its data key, once known: kept out of what the page reports. */
let dataBase: string | null = null;

/** An error as the page reports it: the data key masked, cut. */
function masked(text: string): string {
    // An error may quote an address under the data key; the model never needs the key.
    const shown = dataBase === null ? text : text.split(dataBase).join("/s/…");
    return shown.slice(0, MAX_ERROR_TEXT);
}

function noteError(text: string): void {
    if (state.errors.length < MAX_ERRORS) state.errors.push(masked(text));
}

/**
 * The errors the core logged without raising — a layer the engine refused, a basemap that failed —
 * which no event carries. Its record is already redacted; the data key is masked here as well.
 */
function loggedErrors(gl: GeoLeafHost): string[] {
    return logEntries(gl)
        .filter((e) => e.level === "error" && typeof e.message === "string")
        .map((e) => masked(e.message as string));
}

/** The core's log record, or nothing when it cannot be read. */
function logEntries(gl: GeoLeafHost): ReadonlyArray<{ level?: unknown; message?: unknown }> {
    try {
        return gl.Log?.getEntries?.() ?? [];
    } catch {
        return [];
    }
}

/** Every error met, the page's first, without repeats, at most `MAX_ERRORS`. */
function allErrors(gl: GeoLeafHost): string[] {
    return [...new Set([...state.errors, ...loggedErrors(gl)])].slice(0, MAX_ERRORS);
}

/**
 * The basemap the map holds: its key, and how many layers its style draws — none, with a key, is a
 * style that never loaded. `null` where it cannot be read.
 */
function basemapOf(gl: GeoLeafHost): { active: string | null; styleLayers: number | null } {
    return { active: activeBasemap(gl), styleLayers: styleLayerCount(gl) };
}

/** The active basemap's key, or `null`. */
function activeBasemap(gl: GeoLeafHost): string | null {
    try {
        const key = gl.Baselayers?.getActiveKey?.();
        return typeof key === "string" ? key.slice(0, 200) : null;
    } catch {
        return null;
    }
}

/** How many layers the map's style holds, or `null` when it cannot be read. */
function styleLayerCount(gl: GeoLeafHost): number | null {
    try {
        const layers = engineOf(gl)?.getStyle()?.layers;
        return Array.isArray(layers) ? layers.length : null;
    } catch {
        // The engine throws while a style document is still loading.
        return null;
    }
}

function isObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The session secret, once the opening code is traded: in memory only, never stored. */
let session: string | null = null;

/**
 * A request to the server, carrying the session secret as a header. No cookie goes with it
 * (`credentials: "omit"`): the preview sets none, and the page sends none.
 */
function call(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (session !== null) headers.set("authorization", `Bearer ${session}`);
    return fetch(path, { ...init, headers, credentials: "omit", cache: "no-store" });
}

async function post(path: string, body: unknown): Promise<Response> {
    return call(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    });
}

/**
 * Trades the opening code of the URL for the session secret, and takes the code off the URL.
 *
 * @returns True once opened, false when the code was refused, `null` when the URL holds none —
 *   a page reloaded by hand, whose secret went with the old document.
 */
async function openSession(): Promise<boolean | null> {
    const match = /^#open=([A-Za-z0-9_-]{1,64})$/.exec(location.hash);
    if (match === null) return null;
    history.replaceState(null, "", location.pathname);
    const res = await post("/_preview/open", { code: match[1] });
    if (!res.ok) return false;
    const body: unknown = await res.json().catch(() => null);
    if (!isObject(body) || typeof body.session !== "string") return false;
    session = body.session;
    return true;
}

/**
 * Reloads the page on a new revision, with the opening code the server sent for it: the reloaded
 * document opens its own session, the secret of this one going away with it.
 */
function reopen(code: string): void {
    const target = `/#open=${code}`;
    if (location.pathname === "/") {
        // Only the fragment would change: that is no reload.
        history.replaceState(null, "", target);
        location.reload();
    } else location.replace(target);
}

async function loadProfile(): Promise<ShownProfile | "none" | "no-session"> {
    const res = await call("/_preview/profile");
    if (res.status === 403) return "no-session";
    if (!res.ok) return "none";
    const body: unknown = await res.json();
    if (!isObject(body) || typeof body.id !== "string" || typeof body.revision !== "number") {
        return "none";
    }
    return isShownProfile(body) ? body : "none";
}

/** True when the server's answer has the shape the page boots. */
function isShownProfile(
    body: Record<string, unknown>
): body is Record<string, unknown> & ShownProfile {
    const strings = (v: unknown): boolean =>
        Array.isArray(v) && v.every((x) => typeof x === "string");
    return (
        isObject(body.profile) &&
        isObject(body.bundle) &&
        strings(body.needs) &&
        strings(body.served) &&
        typeof body.dataBase === "string" &&
        /^\/s\/[A-Za-z0-9_-]{1,64}$/.test(body.dataBase)
    );
}

function watchEvents(): void {
    document.addEventListener("geoleaf:profile:failed", (e) => {
        const detail = (
            e as CustomEvent<{ failures?: Array<{ resource?: string; message?: string }> }>
        ).detail;
        for (const f of detail.failures ?? [])
            noteError(`${f.resource ?? "?"}: ${f.message ?? ""}`);
    });
    document.addEventListener("geoleaf:module:failed", (e) => {
        const detail = (e as CustomEvent<{ module?: string; message?: string }>).detail;
        noteError(`module ${detail.module ?? "?"}: ${detail.message ?? ""}`);
    });
    document.addEventListener("geoleaf:plugin:failed", (e) => {
        noteError(`plugin: ${JSON.stringify((e as CustomEvent).detail).slice(0, 500)}`);
    });
    document.addEventListener("geoleaf:join:report", (e) => {
        const r = (e as CustomEvent<Record<string, unknown>>).detail;
        const without = isObject(r.featuresWithoutRow) ? r.featuresWithoutRow : {};
        state.joins.set(String(r.layerId), {
            layerId: String(r.layerId),
            status: String(r.status),
            ...(typeof r.cause === "string" ? { cause: r.cause } : {}),
            joined: Number(r.joined) || 0,
            featuresWithoutRow: Number(without.count) || 0,
            // A join key is the data's: a long one is cut here, and again by the server.
            sampleWithoutRow: Array.isArray(without.sample)
                ? without.sample.slice(0, MAX_SAMPLE).map((k) => String(k).slice(0, MAX_KEY))
                : [],
        });
    });
    window.addEventListener("error", (e) => noteError(`script: ${e.message}`));
    // A request the policy refused: a host the profile does not declare — a redirection, a
    // style's own tiles. Only its origin is kept: a path may carry what the data wrote.
    document.addEventListener("securitypolicyviolation", (e) => {
        if (state.blocked.size >= MAX_BLOCKED) return;
        try {
            state.blocked.add(new URL(e.blockedURI).origin.slice(0, 300));
        } catch {
            // An inline script, a data address: no host to name.
        }
    });
}

async function boot(gl: GeoLeafHost, shown: ShownProfile, engine: unknown): Promise<void> {
    state.revision = shown.revision;
    gl.GeoJSON.setWorkerUrl(WORKER_URL);
    for (const id of shown.served) {
        gl.plugins.registerLazy(id, () => import(`/plugins/${id}/geoleaf-${id}.plugin.js`));
    }
    const container = document.getElementById("geoleaf-map");
    if (container === null) return;
    const handle = gl.mount(container, {
        maplibregl: engine,
        profile: shown.id,
        config: {
            data: {
                activeProfile: shown.id,
                // The profile's files are read under the data key: the core's reads carry no
                // header, and the key in the path stands for the session there.
                profilesBasePath: `${shown.dataBase}/profiles`,
                profileBundle: { profile: shown.profile, bundle: shown.bundle },
            },
        },
        // One after the other, in the order given: a plugin may refuse to load before another.
        beforeBoot: async () => {
            for (const id of shown.needs) await gl.plugins.load(id);
        },
    });
    try {
        await handle.ready;
        state.phase = "ready";
        banner(null);
        await post("/_preview/reply", { type: "status", revision: shown.revision, state: "ready" });
    } catch (err) {
        const reason = isObject(err) && typeof err.reason === "string" ? err.reason : "internal";
        const message = (err instanceof Error ? err.message : String(err)).slice(0, MAX_TEXT);
        state.phase = "failed";
        state.failure = { reason: reason.slice(0, 64), message };
        banner(WORDS.failed + message, "error");
        await post("/_preview/reply", {
            type: "status",
            revision: shown.revision,
            state: "failed",
            reason: reason.slice(0, 64),
            message,
        });
    }
}

/**
 * The engine itself, for what the map adapter does not offer: a WebGL canvas is readable only
 * inside the frame that drew it (no `render` event nor repaint on the adapter), and the view's
 * bounds are read in the engine's terms.
 */
function engineOf(gl: GeoLeafHost): NativeMap | undefined {
    return gl.Core.getMap()?.getNativeMap?.();
}

/** The most features read to count those in view: past it, the count is not given. */
const IN_VIEW_SCAN = 50_000;

/** Grows `box` ([west, south, east, north]) by every position of a GeoJSON coordinates array. */
function extend(box: number[], coordinates: unknown): void {
    if (!Array.isArray(coordinates)) return;
    const [x, y] = coordinates as unknown[];
    if (typeof x === "number" && typeof y === "number") {
        box[0] = Math.min(box[0] ?? x, x);
        box[1] = Math.min(box[1] ?? y, y);
        box[2] = Math.max(box[2] ?? x, x);
        box[3] = Math.max(box[3] ?? y, y);
        return;
    }
    for (const c of coordinates) extend(box, c);
}

/**
 * How many of a layer's features have an extent that meets the map's view: none, while the layer
 * holds some, is a service that served another area — a WFS asked without its bounds answers with
 * the first features of the whole country. `null` when it cannot be counted.
 */
function countInView(gl: GeoLeafHost, id: string): number | null {
    const map = engineOf(gl);
    if (map === undefined) return null;
    const features = gl.Layers.getFeatures(id);
    if (!Array.isArray(features) || features.length > IN_VIEW_SCAN) return null;
    const view = map.getBounds();
    const [w, s, e, n] = [view.getWest(), view.getSouth(), view.getEast(), view.getNorth()];
    if (e - w >= 360) return features.length;
    let count = 0;
    for (const feature of features) {
        const geometry = isObject(feature) ? feature["geometry"] : undefined;
        const box: number[] = [];
        if (isObject(geometry)) extend(box, geometry["coordinates"]);
        if (box.length < 4) continue;
        const [bw = 0, bs = 0, be = 0, bn = 0] = box;
        if (be >= w && bw <= e && bn >= s && bs <= n) count++;
    }
    return count;
}

/** The `inView` field of a layer, or nothing when it cannot be counted. */
function inViewOf(gl: GeoLeafHost, id: string): { inView?: number } {
    const count = countInView(gl, id);
    return count === null ? {} : { inView: count };
}

function diagnose(gl: GeoLeafHost): Record<string, unknown> {
    const ids = state.phase === "failed" ? [] : gl.Layers.listLayerIds();
    return {
        revision: state.revision,
        state: state.phase,
        ...(state.failure !== undefined ? { failure: state.failure } : {}),
        layers: ids.slice(0, 500).map((id) => ({
            id: id.slice(0, 200),
            features: Number.isInteger(gl.Layers.getFeatureCount(id))
                ? gl.Layers.getFeatureCount(id)
                : null,
            visible: gl.Layers.isVisible(id) === true,
            ...inViewOf(gl, id),
        })),
        joins: [...state.joins.values()].slice(0, 500),
        errors: allErrors(gl),
        // A hidden tab gets no animation frame: its style cannot load until it is shown.
        hidden: document.hidden === true,
        basemap: basemapOf(gl),
        blocked: [...state.blocked],
    };
}

/**
 * Captures the map once its tiles have arrived, in the frame it is drawn — the canvas keeps no
 * buffer between frames. Taken too early, the basemap was missing and the model said so.
 */
async function capture(gl: GeoLeafHost, maxWidth: number): Promise<Record<string, unknown>> {
    const map = engineOf(gl);
    if (map === undefined) throw new Error("no map to capture");
    const isComplete = await settled(map);
    return new Promise((resolve, reject) => {
        map.once("render", () => {
            try {
                const source = map.getCanvas();
                const scale = Math.min(1, maxWidth / source.width);
                const out = document.createElement("canvas");
                out.width = Math.max(1, Math.round(source.width * scale));
                out.height = Math.max(1, Math.round(source.height * scale));
                const ctx = out.getContext("2d");
                if (ctx === null) throw new Error("no 2D context to capture into");
                // The map's canvas is transparent where no layer draws: a JPEG would turn that
                // black, which reads as a dark basemap. Paint the page's background first.
                ctx.fillStyle = getComputedStyle(source).backgroundColor || "#ffffff";
                if (ctx.fillStyle === "rgba(0, 0, 0, 0)") ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, out.width, out.height);
                ctx.drawImage(source, 0, 0, out.width, out.height);
                resolve({
                    image: out.toDataURL("image/jpeg", 0.8),
                    width: out.width,
                    height: out.height,
                    settled: isComplete,
                });
            } catch (err) {
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        });
        map.triggerRepaint();
    });
}

async function answer(gl: GeoLeafHost, message: Record<string, unknown>): Promise<void> {
    const requestId = message.requestId;
    if (typeof requestId !== "number") return;
    try {
        let result: unknown;
        if (message.type === "introspect") {
            result = {
                version: (gl._version ?? "").slice(0, 64),
                modules: gl.Introspection.getActiveModules()
                    .map((m) => String(m.id ?? m.name ?? ""))
                    .slice(0, 200),
            };
        } else if (message.type === "diagnose") {
            result = diagnose(gl);
        } else if (message.type === "capture" && typeof message.maxWidth === "number") {
            result = await capture(gl, message.maxWidth);
        } else if (
            message.type === "patch-layer" &&
            typeof message.layerId === "string" &&
            isObject(message.style)
        ) {
            result = { applied: gl.GeoJSON.setLayerStyle(message.layerId, message.style) === true };
        } else {
            throw new Error("unknown request");
        }
        await post("/_preview/reply", { type: "reply", requestId, ok: true, result });
    } catch (err) {
        const error = (err instanceof Error ? err.message : String(err)).slice(0, MAX_TEXT);
        await post("/_preview/reply", { type: "reply", requestId, ok: false, error });
    }
}

/** Reads the server's stream of events: one JSON message per `data:` line. */
async function listen(gl: GeoLeafHost): Promise<void> {
    const res = await call("/_preview/events");
    if (res.status === 409) {
        banner(WORDS.replaced, "error");
        return;
    }
    if (!res.ok || res.body === null) {
        banner(WORDS.lost, "error");
        return;
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
        const { done: isDone, value } = await reader.read();
        if (isDone) break;
        buffer += value;
        let cut = buffer.indexOf("\n\n");
        while (cut >= 0) {
            const block = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 2);
            cut = buffer.indexOf("\n\n");
            if (!block.startsWith("data: ")) continue;
            let message: unknown;
            try {
                message = JSON.parse(block.slice(6));
            } catch {
                continue;
            }
            if (!isObject(message)) continue;
            if (
                message.type === "apply-profile" &&
                typeof message.revision === "number" &&
                typeof message.open === "string" &&
                /^[A-Za-z0-9_-]{1,64}$/.test(message.open)
            ) {
                // The reload drops the core's permalink from the fragment, which would restore the
                // old view over the profile's: a new revision starts on the view it declares.
                reopen(message.open);
                return;
            }
            if (message.type === "unlinked") {
                // The server let go of this page, and its stream closes next: say why, rather
                // than that the server is gone.
                banner(message.reason === "timeout" ? WORDS.silent : WORDS.replaced, "error");
                return;
            }
            void answer(gl, message);
        }
    }
    banner(WORDS.lost, "error");
}

/**
 * Tells the server the page goes away — a reload, a closed tab — so that a tool asking it fails at
 * once. `keepalive` lets the request outlive the document, and carries the header, unlike a beacon.
 */
function sayLeaving(): void {
    if (session === null) return;
    void call("/_preview/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "leaving" }),
        keepalive: true,
    }).catch(() => undefined);
}

/**
 * Answers « no » to the question the guided tour asks at a first visit: every opening of the
 * preview is one, and the question would stand over the map in every capture. The tour stays in
 * the settings of a profile whose menu lists it.
 */
function declineTour(): void {
    try {
        localStorage.setItem("gl-guided-tour", JSON.stringify({ hasAnswered: true, seen: [] }));
    } catch {
        // No storage: the question shows, and « later » closes it.
    }
}

async function main(): Promise<void> {
    const isOpened = await openSession();
    if (isOpened !== true) {
        banner(isOpened === false ? WORDS.spent : WORDS.reopen, "error");
        return;
    }
    const shown = await loadProfile();
    if (shown === "no-session") {
        banner(WORDS.reopen, "error");
        return;
    }
    if (shown !== "none") {
        // An address relative to the page (a join table) now resolves under the data key, which
        // the core's reads without credentials carry in place of the session secret.
        dataBase = shown.dataBase;
        history.replaceState(null, "", `${shown.dataBase}/`);
    }
    window.addEventListener("pagehide", sayLeaving);
    const engine: unknown = await import(ENGINE_URL);
    await import(CORE_URL);
    const gl = window.GeoLeaf;
    if (gl === undefined) return;
    declineTour();
    watchEvents();
    if (shown === "none") banner(WORDS.waiting);
    else void boot(gl, shown, engine);
    await listen(gl);
}

void main();

// A module: its global declarations above stay its own.
export {};
