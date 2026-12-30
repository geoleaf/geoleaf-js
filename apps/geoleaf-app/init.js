// @ts-check
/**
 * GeoLeaf — Initialization script of the deployable application.
 *
 * Registers the lazy plugin slots and bootstraps GeoLeaf. This is the SINGLE source of the
 * deploy variants: `build-deploy.cjs` strips the `GEOLEAF-DEPLOY:GATED-BLOCK` sections from
 * it per variant, so a block's placement is load-bearing (see APP-07).
 *
 * Extracted from inline scripts for CSP compliance (no 'unsafe-inline').
 */

// PWA — the Service Worker is registered by GeoLeaf's `pwa` capability (gated on
// modules.pwa.enabled), not here, so a core-only page honours the opt-in gate.

// Lazy-load table / print / measure / isochrone / editor on first use, and each plugin of a gated
// block below that the variant keeps. Bundles are NOT loaded at boot; `registerLazyForAction`
// declares what the plugin offers, so the menu shows its buttons at once.
//
// 🛑 EVERY FUNCTION BELOW DECLARES `modules.<id>.showButton` AS `profileKey`, WITH THE OLDER
// `ui.show*` FLAG, WHERE ONE EXISTS, AS `legacyProfileKey` — NEVER THE LEGACY KEY ALONE. The pair
// mirrors what the owning package declares in its own `entry.ts`: this file draws the button when
// the plugin is lazy, `entry.ts` when an integrator loads the bundle eagerly, and a profile cannot
// tell which one it is talking to. SLOT-01 checks that the two agree.
(function () {
    const gl = /** @type {GeoLeafAtBoot | undefined} */ (window.GeoLeaf);
    if (!gl?.plugins || !gl?.registry || !gl?.I18n) return;

    // The names of the buttons below, and the page's own words. A `labelKey` is read when the
    // button is drawn, before the plugin and its language file are there, so the application
    // carries them — but no text is written in this file. `scripts/build-deploy.cjs` reads each
    // `labelKey` below in the `src/lang/` of the plugin that owns it, writes one file per
    // language, and replaces the next line by their declaration; the page downloads one.
    // Served from the sources, the line stays a comment and each button is named by its raw key.
    //
    // 🛑 ONE line, exactly once, and BEFORE the boot: the build throws on anything else (APP-14).
    // __GEOLEAF_APP_LANGS__

    // ── Table ─────────────────────────────────────────────────────────────────
    gl.plugins.registerLazy("table", () => import("./dist/geoleaf-table.plugin.js"));
    gl.plugins.registerLazyForAction("table", "table", {
        // Hidden when the profile sets `modules.table.enabled: false` — what `enabled`
        // governs for this plugin (`APP_SHELL.md`, the table of `enabled` per plugin).
        gateOnModuleEnabled: true,
        functions: [
            {
                id: "table.panel",
                labelKey: "table.toolbar.button",
                icon: "table",
                kind: "bottom",
                zone: "bottom",
                order: 20,
                action: "table",
                profileKey: "modules.table.showButton",
            },
        ],
    });

    // ── Print ─────────────────────────────────────────────────────────────────
    gl.plugins.registerLazy("print", () => import("./dist/geoleaf-print.plugin.js"));
    gl.plugins.registerLazyForAction("print", "print", {
        // Gated on `modules.print.enabled` — this plugin's `entry.ts` carries the
        // SAME `!== false`. Opt-in: `position-share` does not gate, and
        // the shipped profiles prove why (`position-share` is `enabled: false`
        // there with `showButton: true` — the button IS the emission switch).
        // `geocoding` has no lazy slot at all (see its block below).
        gateOnModuleEnabled: true,
        functions: [
            {
                id: "print.panel",
                labelKey: "print.toolbar.button",
                icon: "print",
                kind: "panel",
                zone: "share",
                order: 30,
                action: "print",
                profileKey: "modules.print.showButton",
                legacyProfileKey: "ui.showPrint",
            },
        ],
    });

    // ── Measure ───────────────────────────────────────────────────────────────
    gl.plugins.registerLazy("measure", () => import("./dist/geoleaf-measure.plugin.js"));
    gl.plugins.registerLazyForAction("measure", "measure", {
        gateOnModuleEnabled: true,
        functions: [
            {
                id: "measure.tool",
                labelKey: "measure.toolbar.button",
                icon: "measure",
                kind: "tool",
                zone: "analyze",
                order: 10,
                action: "measure",
                profileKey: "modules.measure.showButton",
                legacyProfileKey: "ui.showMeasure",
            },
        ],
    });

    // ── Isochrone ─────────────────────────────────────────────────────────────
    // No `legacyProfileKey`: the plugin was born after the `ui.show*` flags, and its `entry.ts`
    // declares `modules.isochrone.showButton` alone. Gated on `modules.isochrone.enabled`, as its
    // `entry.ts` withholds the slot on the same key.
    gl.plugins.registerLazy("isochrone", () => import("./dist/geoleaf-isochrone.plugin.js"));
    gl.plugins.registerLazyForAction("isochrone", "isochrone", {
        // Hidden when the profile sets `modules.isochrone.enabled: false` — what `enabled`
        // governs for this plugin (`APP_SHELL.md`, the table of `enabled` per plugin).
        gateOnModuleEnabled: true,
        functions: [
            {
                id: "isochrone.tool",
                labelKey: "isochrone.toolbar.button",
                icon: "clock",
                kind: "tool",
                zone: "analyze",
                order: 20,
                action: "isochrone",
                profileKey: "modules.isochrone.showButton",
            },
        ],
    });

    // ─── GEOLEAF-DEPLOY:GATED-BLOCK editor ─── START ────────────────────────────
    // 🛑 FUNCTIONAL MARKER — `build-deploy.cjs` strips this block on any variant built with
    // `includeEditor: false`. Without it the slots below stay registered on a variant that
    // does not ship the bundle: `isLazyAvailable()` returns true (it probes no file), the
    // button gets painted, and the click leaves on a 404.
    // ⚠️ EVERY `editor` REGISTRATION MUST LIVE BETWEEN THESE TWO MARKERS — APP-07 checks it.
    // ── Editor ────────────────────────────────────────────────────────────────
    gl.plugins.registerLazy("editor", () => import("./dist/geoleaf-editor.plugin.js"));
    gl.plugins.registerLazyForAction("editor", "editor", {
        gateOnModuleEnabled: true,
        functions: [
            {
                id: "editor.draw",
                labelKey: "editor.menu.draw",
                icon: "draw",
                kind: "tool",
                zone: "edit",
                order: 10,
                action: "editor",
                profileKey: "modules.editor.showButton",
                legacyProfileKey: "ui.showEditor",
            },
        ],
    });

    // Session export button. It must be declared HERE: the menu is composed at boot while the
    // plugin is lazy, so registering it from the package produces no button at all.
    gl.plugins.registerLazyForAction("editor-export-session", "editor", {
        gateOnModuleEnabled: true,
        functions: [
            {
                id: "editor.export",
                labelKey: "editor.export.session",
                icon: "export",
                kind: "action",
                zone: "share",
                order: 40,
                action: "editor-export-session",
                profileKey: "modules.editor.showExport",
            },
        ],
    });
    // ─── GEOLEAF-DEPLOY:GATED-BLOCK editor ─── END ──────────────────────────────
    // ─── GEOLEAF-DEPLOY:GATED-BLOCK studio ─── START ────────────────────────────
    // 🛑 FUNCTIONAL MARKER — `build-deploy.cjs` strips this block on every variant but the
    // workstation one (`includeStudio`, `WORKSTATION_ONLY_FLAGS`): the profile editor is a
    // workstation tool, never part of a deliverable. Checked by APP-07.
    // No `legacyProfileKey`: the plugin was born after the `ui.show*` flags.
    gl.plugins.registerLazy("studio", () => import("./dist/geoleaf-studio.plugin.js"));
    gl.plugins.registerLazyForAction("studio", "studio", {
        // Hidden when the profile sets `modules.studio.enabled: false`, as its `entry.ts`
        // withholds the slot on the same key.
        gateOnModuleEnabled: true,
        functions: [
            {
                id: "studio.panel",
                labelKey: "studio.toolbar.button",
                icon: "studio",
                kind: "panel",
                zone: "share",
                order: 70,
                action: "studio",
                profileKey: "modules.studio.showButton",
            },
        ],
    });
    // ─── GEOLEAF-DEPLOY:GATED-BLOCK studio ─── END ──────────────────────────────

    // 🛑 A LAZY PLUGIN EXECUTES NOTHING UNTIL IT IS LOADED — including its `addEventListener`.
    // `realtime-layer` subscribes to `geoleaf:app:ready` AT IMPORT TIME, so a bare
    // `registerLazy` would leave it permanently mute, with no error and no trace. Each
    // registration below therefore names WHAT loads it.
    // ⚠️ `offline-ui` is not in this list — it stays eager, see the comment in index.html.

    // ── Pure APIs — no listener, no slot: the consumer calls `plugins.load(id)` then the API.
    // ─── GEOLEAF-DEPLOY:GATED-BLOCK cog ─── START ──────────────────────────────
    // 🛑 FUNCTIONAL MARKER — `build-deploy.cjs` strips this block when `includeCog: false`.
    // Without it `isLazyAvailable("cog")` returns true on a variant that ships no bundle, and
    // the first `plugins.load("cog")` leaves on a 404. Checked by APP-07.
    gl.plugins.registerLazy("cog", () => import("./dist/geoleaf-cog.plugin.js"));
    // ─── GEOLEAF-DEPLOY:GATED-BLOCK cog ─── END ────────────────────────────────
    gl.plugins.registerLazy("file-import", () => import("./dist/geoleaf-file-import.plugin.js"));
    gl.plugins.registerLazy("websocket", () => import("./dist/geoleaf-websocket.plugin.js"));

    // ── Declarative layer — loaded by the core's `ensurePluginLoaded` seam when a profile
    // names the plugin. Without that seam the layer would be skipped at 0 feature, and the
    // only signal would be a `warn`.
    gl.plugins.registerLazy("flatgeobuf", () => import("./dist/geoleaf-flatgeobuf.plugin.js"));

    // ── Geocoding ─────────────────────────────────────────────────────────────
    gl.plugins.registerLazy("geocoding", () => import("./dist/geoleaf-geocoding.plugin.js"));
    // 🛑 NO lazy slot for geocoding, and it is not an omission. Its control mounts on
    // `geoleaf:map:ready`, so the plugin only works PRELOADED — `beforeBoot` does it when the
    // profile sets `enabled: true`, and the plugin then declares its own slot. A lazy slot was
    // therefore drawn only when the plugin had NOT been preloaded, i.e. exactly when it could do
    // nothing: the click downloaded the bundle and opened nothing.

    // ── Position share ────────────────────────────────────────────────────────
    gl.plugins.registerLazy(
        "position-share",
        () => import("./dist/geoleaf-position-share.plugin.js")
    );
    gl.plugins.registerLazyForAction("position-share", "position-share", {
        // Not offered without the geolocation capability: there would be no position to share.
        requiresCapability: "geolocation",
        functions: [
            {
                id: "position-share.panel",
                labelKey: "position-share.menu.panel",
                icon: "broadcast",
                kind: "panel",
                zone: "share",
                order: 50,
                action: "position-share",
                profileKey: "modules.position-share.showButton",
            },
        ],
    });

    // ── Profile-dependent — preloaded by `beforeBoot`, below ───────────────────
    gl.plugins.registerLazy(
        "realtime-layer",
        () => import("./dist/geoleaf-realtime-layer.plugin.js")
    );
    gl.plugins.registerLazy("connector", () => import("./dist/geoleaf-connector.plugin.js"));
    gl.plugins.registerLazy("spatial-join", () => import("./dist/geoleaf-spatial-join.plugin.js"));
    gl.plugins.registerLazy("timeline", () => import("./dist/geoleaf-timeline.plugin.js"));

    // ── navigation — LAZY, and WITHOUT a menu entry ────────────────────────────────────
    //
    // 🛑 No `registerLazyForAction` here, deliberately. Guidance has nothing to
    // follow while no route exists: a button would be a control that
    // does nothing most of the time, and the plugin declares none for exactly
    // that reason. The entry point lives where the route
    // lives — in `routing`'s panel, which is loaded EAGER and thus always knows
    // when to offer the button.
    //
    // ⚠️ `routing` tests availability with `isLazyAvailable`, NEVER `isLoaded`: a
    // lazy plugin only enters the registry after its load, and the only gesture
    // that would load it is precisely this button. Gating on `isLoaded` would
    // hide the entry point behind the condition it serves to satisfy.
    //
    // LAZY is the exact counterpart of routing being eager. Guidance is only ever entered AFTER
    // a route exists — from an interface already drawn by a plugin already loaded — so the guard
    // that forces routing to load early does not apply, and this is the heavier of the two. It
    // declares `requires: ["routing"]`, which the eager tag in index.html satisfies before this
    // resolver is ever called. Registered ONCE: a second `registerLazy` of the same name
    // replaces the first, and a change made to one of two copies would silently not apply.
    //
    // 🛑 OUTSIDE every GATED-BLOCK, and the placement is the point: `deploy-core` ships
    // `routing` and `navigation`, and a registration inside the editor block is stripped
    // from it with that block — the variant then serves a bundle nothing asks for
    // (DEPLOY-SERVER-CONTRACT, SC-07). Seen on 16/10/2026, when the copy kept was the one
    // inside the block.
    gl.plugins.registerLazy("navigation", () => import("./dist/geoleaf-navigation.plugin.js"));
})();

// ── DEV-ONLY — Connector bootstrap (auth) ───────────────────────────────────
// `window.GEOLEAF_DEV_CONNECTOR = { baseUrl, getToken }` is set — if at all — by
// connector.local.js, loaded by a tag that only exists in `deploy-local`. It attaches the
// bearer on authenticated reads and `editor` writes against the dev backend. Template:
// connector.local.example.js. In production a real login flow (Connector `auth.endpoint`)
// issues the token to the authenticated user.
//
// 🛑 THIS FILE IMPORTS NOTHING, AND THAT IS DELIBERATE. Containment is STRUCTURAL: a shipped
// variant has neither the file nor the tag that loads it, so this test is false there by
// construction. A hostname guard would only bound EXECUTION — a secret is READ, not run.
// ⚠️ Do NOT spell the loader's import specifier out in a comment: APP-06 matches specifiers
// on RAW TEXT, without distinguishing code from comment, and it is right to do so.
if (window.GEOLEAF_DEV_CONNECTOR) {
    // `connector` is lazy, so `GeoLeaf.Connector` is undefined here: load, then configure.
    // Guarding on `GeoLeaf?.Connector?.configure` instead would skip the configuration in
    // silence, and the dev would see authenticated reads fail with nothing saying why.
    try {
        await GeoLeaf.plugins.load("connector");
        await GeoLeaf.Connector.configure(window.GEOLEAF_DEV_CONNECTOR);
    } catch (e) {
        console.warn("[GeoLeaf] Connector dev config failed:", e);
    }
}

// Isochrone engine of the local workstation — its address and key, given at RUNTIME, never by a
// profile (a profile is a served file). Same containment as the block above: only `deploy-local`
// sets the object. Unlike `connector`, nothing is loaded here: the plugin stays lazy, and the
// settings reach `configure()` the moment its bundle mounts — `geoleaf:plugin:loaded` fires once
// the namespace exists.
// 🛑 The object carries a key: it is never logged. A refusal is logged by the plugin, which names
// the field and never its value.
if (window.GEOLEAF_DEV_ISOCHRONE) {
    document.addEventListener("geoleaf:plugin:loaded", (e) => {
        if (/** @type {CustomEvent<{ name?: string }>} */ (e).detail?.name !== "isochrone") return;
        if (GeoLeaf.Isochrone?.configure(window.GEOLEAF_DEV_ISOCHRONE) !== true) {
            console.warn("[GeoLeaf] Isochrone dev config not applied — see the warning above.");
        }
    });
}

// The routing engine of the local workstation, on the same terms as the isochrone engine above.
// ⚠️ Called directly, unlike the block above: `routing` has an eager tag in index.html, so it is
// mounted before this module runs and its `geoleaf:plugin:loaded` has already fired.
if (window.GEOLEAF_DEV_ROUTING && GeoLeaf.Routing?.configure(window.GEOLEAF_DEV_ROUTING) !== true) {
    console.warn("[GeoLeaf] Routing dev config not applied — see the warning above.");
}

// ── Preloading the plugins THE PROFILE requires ─────────────────────────────
// `beforeBoot` is the only point of the cycle that runs AFTER the profile config is loaded and
// merged and BEFORE the map is created — so after `geoleaf:profile:loaded`, which the profile
// load dispatches, and before `geoleaf:map:ready` and `geoleaf:app:ready`, the signals these
// plugins subscribe to AT IMPORT TIME. Loading them later would achieve nothing: the listener
// would be attached after the event.

/**
 * The id a config node names for itself, else the one of the node that holds it.
 *
 * @param {ConfigNode} n A config node.
 * @param {string | undefined} ownerId The id of the nearest node above that names one.
 * @returns {string | undefined}
 */
function _ownIdOr(n, ownerId) {
    return typeof n.id === "string" ? n.id : ownerId;
}

/**
 * Warns when a `realtime` block carries an `enabled` that is not a boolean (the string `"true"`).
 * Such a block keeps `realtime-layer` unloaded, so the warning the plugin gives for it would never
 * leave: it is given here, in the plugin's words.
 *
 * @param {PluginBlock | null | undefined} rt The `realtime` value found in the profile.
 * @param {string | undefined} id The id of the layer that carries it.
 */
function _warnNonBooleanRealtime(rt, id) {
    if (!rt || typeof rt !== "object" || rt.enabled === undefined) return;
    if (typeof rt.enabled === "boolean") return;
    console.warn(
        `[GeoLeaf] "${id}": data.realtime.enabled must be a boolean, got ${JSON.stringify(rt.enabled)} — the layer is not started.`
    );
}

/**
 * Reads, on one config node, the blocks of the plugins that must be preloaded when enabled.
 *
 * @param {ConfigNode} n A config node.
 * @param {{ websocket: boolean, geocoding: boolean, positionShare: boolean, spatialJoin: boolean, timeline: boolean, table: boolean }} out
 *   The needs being collected, set in place.
 */
function _readPluginBlocks(n, out) {
    // `geocoding` is in the same class as `realtime-layer`: its `entry.ts` subscribes to
    // `geoleaf:map:ready` at import time and mounts its control only there. Left out of
    // this scan it is loaded by nobody, and a profile enabling it gets a map with no
    // search bar and no error. Loading it after the fact repairs nothing.
    const gc = n.geocoding;
    if (gc && typeof gc === "object" && gc.enabled === true) out.geocoding = true;
    // `position-share` in `auto` mode emits from the boot: its watch request and its first
    // emission wait for `geoleaf:app:ready`, which a bundle loaded on the first click never
    // hears — `auto` never started. Its `websocket` transport needs the channel plugin too.
    const ps = n["position-share"];
    if (ps && typeof ps === "object" && ps.enabled === true && ps.mode === "auto") {
        out.positionShare = true;
        if (ps.transport === "websocket") out.websocket = true;
    }
    // `spatial-join` computes on the layers as they load: it starts on `geoleaf:app:ready`,
    // so only a preload catches its first run. `enabled` defaults to true in the plugin.
    const sj = n["spatial-join"];
    if (sj && typeof sj === "object" && sj.enabled !== false && Array.isArray(sj.joins)) {
        if (sj.joins.length > 0) out.spatialJoin = true;
    }
    // `timeline` is declared by the layers and the basemaps, in their `time` block: its bar
    // stands on the map from the start, so no click would ever load it.
    if (n.time && typeof n.time === "object" && !Array.isArray(n.time)) out.timeline = true;
}

/**
 * Whether the profile opens the table by itself. The plugin loads on its first click otherwise.
 *
 * @param {ConfigNode} n A config node.
 * @returns {boolean}
 */
function _tableStartsOpen(n) {
    const tb = n.table;
    return !!tb && typeof tb === "object" && tb.enabled !== false && tb.defaultVisible === true;
}

/**
 * Walks the merged profile config and reports what the plugins need to find in it.
 *
 * 🛑 The walk is deliberate, not paranoia: a flag written at `ui.showCredentialButton` in a
 * profile source lives at `ui.ui.showCredentialButton` once merged. A hard-coded path would
 * return false forever, the plugin would never load, and the feature would vanish with no
 * error — indistinguishable from a plugin legitimately not required. We look for the KEY.
 *
 * A `realtime.enabled` that is not a boolean is warned about here (`console.warn`), since the
 * plugin that would say it is not loaded for it.
 *
 * @param {unknown} node The merged profile config handed over by `beforeBoot`.
 * @returns {{ realtime: boolean, websocket: boolean, credentialButton: boolean, geocoding: boolean, positionShare: boolean, spatialJoin: boolean, timeline: boolean, table: boolean }}
 */
function _scanProfileNeeds(node) {
    const out = {
        realtime: false,
        websocket: false,
        credentialButton: false,
        geocoding: false,
        positionShare: false,
        spatialJoin: false,
        timeline: false,
        table: false,
    };
    const seen = new Set();
    /** @type {(n: ConfigNode | null | undefined, ownerId?: string) => void} */
    const walk = (n, ownerId) => {
        if (!n || typeof n !== "object" || seen.has(n)) return;
        seen.add(n);
        const id = _ownIdOr(n, ownerId);
        const rt = n.realtime;
        _warnNonBooleanRealtime(rt, id);
        if (rt && typeof rt === "object" && rt.enabled === true) {
            out.realtime = true;
            if (rt.source === "websocket") out.websocket = true;
        }
        if (n.showCredentialButton === true) out.credentialButton = true;
        _readPluginBlocks(n, out);
        if (_tableStartsOpen(n)) out.table = true;
        for (const v of Object.values(n)) {
            if (v && typeof v === "object") walk(/** @type {ConfigNode} */ (v), id);
        }
    };
    walk(/** @type {ConfigNode} */ (node));
    return out;
}

// The page's own words: the skip link, the level-one heading and the <title>.
//
// The shell owns these three, not the core: they are the PAGE, and an integrator mounting the
// map in a page of their own writes them there. `index.html` carries French starting values
// (like its `lang`); once the boot has resolved the language and the profile, they are replaced.
// The title is the profile's display title, "GeoLeaf" when it declares none — the same reading
// as the map canvas's name (`maplibre-locale.ts`), so the page and the map name the same thing.
(function () {
    const gl = /** @type {GeoLeafAtBoot | undefined} */ (window.GeoLeaf);
    if (!gl?.I18n || !gl?.Config) return;
    const profileTitle = () => {
        const profile = gl.Config.getActiveProfile?.() ?? {};
        for (const v of [profile.displayLabel, profile.label]) {
            if (typeof v === "string" && v.trim() !== "") return v.trim();
        }
        return null;
    };
    document.addEventListener(
        "geoleaf:app:ready",
        () => {
            const skip = document.querySelector(".gl-skip-link");
            if (skip) skip.textContent = gl.I18n.getLabel("app.skip_to_map");
            const title = profileTitle();
            if (!title) return;
            const heading = document.getElementById("gl-app-title");
            if (heading) heading.textContent = title;
            // i18n-neutral: the profile's own title and the product name, never translated
            document.title = `${title} — GeoLeaf`;
        },
        { once: true }
    );
})();

// The GeoJSON worker's URL, with its content token.
//
// The core finds its worker by itself — `geojson-worker.js`, next to the bundle — and asks for
// it under that one name, build after build. The folder it lives in is served `immutable` for a
// year (`SERVEUR.md` §8): a visitor would keep a worker for a year, facing a core that moved on.
// `scripts/build-deploy.cjs` replaces the line below, in each variant, by a call to
// `GeoLeaf.GeoJSON.setWorkerUrl()` carrying the worker's URL and the token of its content.
// Served from the sources, the line stays a comment and the worker keeps its default URL.
//
// 🛑 ONE line, exactly once, and BEFORE the boot: the build throws on anything else (APP-13).
// __GEOLEAF_WORKER_URL__
GeoLeaf.boot({
    beforeBoot: async ({ config }) => {
        const needs = _scanProfileNeeds(config);
        const needed = [];
        if (needs.realtime) needed.push("realtime-layer");
        // `websocket` is only useful to `realtime-layer`, and only for `source: "websocket"`.
        if (needs.websocket) needed.push("websocket");
        // `connector` self-boots in UI-only mode on this flag — the condition its own
        // `entry.ts` reads, not a rule reinvented here.
        if (needs.credentialButton) needed.push("connector");
        if (needs.geocoding) needed.push("geocoding");
        if (needs.positionShare) needed.push("position-share");
        if (needs.spatialJoin) needed.push("spatial-join");
        if (needs.timeline) needed.push("timeline");
        if (needs.table) needed.push("table");

        // `Promise.all` rather than a sequential loop: these loads are independent and sit on
        // the boot path, so serialising them would add one round-trip per plugin.
        await Promise.all(
            needed.map((id) =>
                GeoLeaf.plugins.load(id).catch((e) => {
                    // A plugin the profile requires but cannot be found is a deployment error,
                    // not a reason to abandon the boot: the map must still render. But it is
                    // SAID — a silent catch here would recreate what this whole block fights.
                    console.error(`[GeoLeaf] plugin required by the profile not loaded: ${id}`, e);
                })
            )
        );
    },
});
// The boot has begun and the library watches it: `boot-guard.js` stands down. Without this line
// it would announce a failure over an application that starts.
document.getElementById("gl-loader")?.setAttribute("data-gl-boot", "started");
