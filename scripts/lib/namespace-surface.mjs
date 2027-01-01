/*!
 * GeoLeaf — namespace surface, single source
 * © 2026 Mattieu Pottier — MIT License — https://geoleaf.dev
 */

/**
 * The ONE description of the `globalThis.GeoLeaf` surface, and the one walk that measures it.
 *
 * ## Why this file exists
 *
 * The surface used to be described in three hand-written lists that nothing related, plus a
 * fourth consumer that read one of them **by regex**:
 *
 *   1. `packages/core/__tests__/bundle-boot-contract.test.ts`  — pre-boot, built artefact
 *   2. `scripts/probe-boot-contract.mjs`                       — pre-boot, real Chromium
 *   3. `packages/core/__tests__/app/boot-golden-master.test.ts` — post-boot, Node
 *   4. `scripts/verify-host-contract-sync.cjs`                  — read (3) as TEXT
 *
 * They drifted, and the drift was invisible by construction. `requireMap` stayed in list (2)
 * for eleven days after leaving list (1) — which means the probe failed for anyone who ran it,
 * and nobody ran it. Consumer (4) was worse: its regex bounded on `];` while the array closes
 * on `].sort();`, so it swallowed everything up to the next `];` in the file and read **104
 * keys for a 103-key array**. Any string literal written after the array — a comment included —
 * became a valid namespace key, silently loosening HOST-01/HOST-02.
 *
 * Now: one array per tier, all three here, and the inclusion `MIN ⊆ IMPORT ⊆ POST` is
 * **asserted** rather than asked for in a comment. Consumer (4) reads this file's AST.
 *
 * ## The arrays are hand-written, and must stay so
 *
 * They are NOT snapshots. `vitest -u` must not be able to rubber-stamp a regression. Update by
 * hand, having read the diff — `diffSurface()` exists to make that diff readable.
 */

// ─────────────────────────────────────────────────────────────────────────────────────────────
// The walk
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Measures a namespace object's surface, WITHOUT invoking anything.
 *
 * ⚠️ **Self-sufficient on purpose — no free references, no imports, no closure.** The probe
 * ships this function into Chromium as source text (`walkNamespace.toString()` fed to
 * `new Function`), so any reference to an outer binding would throw a `ReferenceError` in the
 * page instead of measuring. `namespace-surface.selfcontained.test.js` asserts this.
 *
 * ⚠️ **Accessors are recorded by NAME and never read.** `GeoLeaf._APIController` is defined via
 * `Object.defineProperty(gl, "_APIController", { get })` (`kernel/api/controller.ts`), and
 * reading it constructs an `APIController`, whose `init()` → `_setupModuleAccess()` →
 * `_scanExistingModules()` re-reads `_APIController` **while it is still being built**. That
 * re-entrancy blew the stack in a browser for real; it is held back only by the instance
 * parking of `controller.ts`. A walk that touched `.value` — or worse, descended — would
 * replay it during the very measurement that is supposed to observe the namespace, not change
 * it. `getOwnPropertyDescriptor` does not fire the accessor; that is why it is used.
 *
 * `deep` opts into a NAMED path below depth 2 (`"Storage.Cache.Storage"`): the object at the
 * end of the path is measured like a depth-2 façade, and its members land in `members` under
 * the dotted path. An absent hop ends the path and records nothing — the caller reads it as
 * all-missing.
 *
 * ⚠️ **A hop of a `deep` path MAY be an accessor, and it is then read** — the one exception
 * to the rule above, and a deliberate one: `Storage.Cache` is a getter, and the consumer
 * reaches `Storage.Cache.Storage` through it. The exception is bounded by the caller: only
 * the closed list {@link EXPECTED_DEEP_MEMBERS} is passed as `deep`, and each path is
 * admitted there with the statement that every accessor on it is a plain field read.
 * `descend` and depth 1 still never fire an accessor.
 *
 * @param {object} root - the namespace object (`globalThis.GeoLeaf`).
 * @param {{ descend?: string[], deep?: string[] }} [opts] - `descend` opts INTO depth 2,
 *   façade by façade; `deep` opts into named dotted paths below it.
 * @returns {{ keys: string[], kinds: Record<string,string>, members: Record<string,string[]> }}
 */
export function walkNamespace(root, opts) {
    const descend = (opts && opts.descend) || [];
    const keys = Object.keys(root).sort();
    const kinds = {};
    const members = {};

    // Depth-2 member names: own enumerable keys PLUS prototype methods (a façade may be a class
    // instance), minus `constructor` and minus anything `_`-prefixed. Read by descriptor too:
    // a getter at depth 2 is recorded by name, never invoked.
    const memberNames = function (value) {
        const found = {};
        let obj = value;
        while (obj && obj !== Object.prototype && obj !== Function.prototype) {
            const own = Object.getOwnPropertyNames(obj);
            for (let i = 0; i < own.length; i++) {
                const n = own[i];
                if (n === "constructor" || n.charAt(0) === "_") continue;
                const d = Object.getOwnPropertyDescriptor(obj, n);
                if (!d || d.enumerable === false) {
                    // Prototype methods are non-enumerable — keep those, drop the rest.
                    if (obj === value) continue;
                }
                found[n] = true;
            }
            obj = Object.getPrototypeOf(obj);
        }
        return Object.keys(found).sort();
    };

    for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const d = Object.getOwnPropertyDescriptor(root, k);
        if (d && typeof d.get === "function") {
            kinds[k] = "getter";
            continue; // never.value, never d.get(), never descend
        }
        const v = d ? d.value : undefined;
        kinds[k] =
            typeof v === "function"
                ? "function"
                : v && typeof v === "object"
                  ? "object"
                  : "primitive";
        if (descend.indexOf(k) !== -1 && v && (typeof v === "object" || typeof v === "function")) {
            members[k] = memberNames(v);
        }
    }

    const deep = (opts && opts.deep) || [];
    for (let j = 0; j < deep.length; j++) {
        const hops = String(deep[j]).split(".");
        let cur = root;
        let reached = true;
        for (let h = 0; h < hops.length && reached; h++) {
            let holder = cur;
            let hd;
            while (holder && holder !== Object.prototype && holder !== Function.prototype) {
                hd = Object.getOwnPropertyDescriptor(holder, hops[h]);
                if (hd) break;
                holder = Object.getPrototypeOf(holder);
            }
            // Absent: stop here. An accessor is read — the path was named on purpose (see above).
            if (!hd) reached = false;
            else cur = typeof hd.get === "function" ? hd.get.call(cur) : hd.value;
            if (reached && !(cur && (typeof cur === "object" || typeof cur === "function"))) {
                reached = false;
            }
        }
        if (reached) members[deep[j]] = memberNames(cur);
    }
    return { keys: keys, kinds: kinds, members: members };
}

/**
 * Names what changed between an expected surface and a measured one.
 *
 * A bare `toEqual` on two 102-element arrays says "array differs at index 11". The tests keep
 * the strict equality as their final net, but assert this first so the failure NAMES the key.
 *
 * @param {string[]} expected
 * @param {string[]} actual
 * @returns {{ missing: string[], extra: string[] }} `missing` = expected but absent.
 */
export function diffSurface(expected, actual) {
    const e = new Set(expected);
    const a = new Set(actual);
    return {
        missing: expected.filter((k) => !a.has(k)).sort(),
        extra: actual.filter((k) => !e.has(k)).sort(),
    };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tier 1 — PRE-BOOT, measured on the built bundle
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The pre-boot façade surface of the built artefact.
 *
 * Distinct from the post-boot surface below. Only the post-boot one was ever frozen — which is
 * exactly how `46cd88dc` shipped "golden-master byte-identical" while having removed
 * `GeoLeaf.I18n` from this very surface.
 *
 * A key LEAVING this list is a breaking change for every eager plugin. `d3477c2f` left the
 * generalised risk explicitly open ("any eager plugin calling GeoLeaf.notify()/
 * GeoLeaf.Utils.* at top-level could suffer the same silence — NOT audited"). Freezing the
 * whole surface closes it.
 *
 * ── Baseline history ──────────────────────────────────────────────────────────────────────
 * 64 keys — the pre-boot surface as the lazy phase left it (only `globals.core.ts` ran its
 *           setups at import; the other five were lazy, and the rustine compensated).
 * 88 keys — phase A restored. Measured diff on the built bundle: +24, **-0**.
 *           Nothing was lost — this is the fix, not drift.
 * KERNEL S6: 87 keys — `_StyleUtils` removed (sole member `normalizeStyle`, no production
 *           reader). Internal `_`-prefixed surface → not a breaking change.
 * Moved here verbatim from `bundle-boot-contract.test.ts`.
 * 78 → 65 — the 13 readerless `_` keys leave the namespace.
 *
 * ── 🛑 WHAT THIS LIST DOES NOT COVER — AND IT IS NOT AN OVERSIGHT ───────────
 *
 * Its perimeter is the `globals/` chain, imported directly by the test. A member mounted
 * **elsewhere** in the graph pulled by `bundle-esm-entry.ts` is therefore INVISIBLE to
 * this oracle, whatever it does — and the oracle is an **EXACT equality**
 * (`expect(importSurface).toEqual([...IMPORT_SURFACE].sort())`, `bundle-boot-contract.test.ts`),
 * not an inclusion: such a member cannot enter it without being added HERE, by hand.
 *
 * **The complete census, measured on 2026-08-16** — every mount outside `globals/`:
 *
 *   ```bash
 *   grep -rnE "_g\.GeoLeaf\.[A-Za-z_]+\s*=" packages/core/src --include=*.ts | grep -v "/globals/"
 *   ```
 *
 *   | File                                     | Member(s)                                              | In the list?    |
 *   | ---------------------------------------- | ------------------------------------------------------ | --------------- |
 *   | `kernel/storage/facade.ts`               | `Storage`                                              | ✅ yes          |
 *   | `kernel/ui/ui-api.ts`                    | `UI`                                                   | ✅ yes          |
 *   | `utils/performance/runtime-metrics.ts`   | `getPerformanceMetrics`, `getRuntimeMetrics`, `resetRuntimeMetrics` | ❌ **no** (post-boot: ✅ since 3.20.6) |
 *
 * The pool is thus **exactly three members**, and no more — what the founding note
 * suspected without having established it. `Storage` and `UI` are mounted outside
 * `globals/` too, but they are in the list: they do not belong to the class.
 *
 * ⚠️ **TWO statements of the original note are FALSE, and correcting them changes the move.**
 *   ① "covered by the artifact tier (`bundle-boot-contract.test.ts`, 88 keys)" — no: the
 *      test names them nowhere, and its oracle is this very list. They are outside BOTH
 *      tiers.
 *   ② "mounted **unconditionally**" — no: `runtime-metrics.ts` mounts them under
 *      `if (_g.GeoLeaf) { … }`. A boot where the namespace does not exist yet does not
 *      mount them.
 *
 * ✅ **Statement ② bit (3.20.6)**: in the shipped chunk order the namespace did not exist yet,
 * and the three members existed in no bundle. They are now mounted by `app/app-namespace.ts`,
 * at IMPORT time, and frozen in this list and in `EXPECTED_FACADE_KEYS` below. The motive of the
 * decision below has FALLEN: it refused to freeze them for a visibility defect; they are now
 * documented members that exist, and an exact-equality oracle can only record them.
 *
 * **Decision (2026-08-16): write this perimeter down, do NOT extend the list.** Adding
 * them would freeze three members into a surface oracle — an irreversible commitment —
 * for a defect that is one of **visibility**, not of contract. What was missing was not
 * coverage; it was that nobody had written where the oracle stops.
 */
export const IMPORT_SURFACE = [
    "API",
    "BaseLayers",
    "Baselayers",
    "CONSTANTS",
    // `GeoLeaf.Capabilities` is set by `globals.api.ts`, hence at IMPORT time and not at
    // boot: a host can subscribe before `GeoLeaf.boot()`, which is exactly the case it
    // must cover — facts declared during boot would otherwise be inaudible to it.
    "Capabilities",
    "Config",
    "Core",
    "DOMSecurity",
    "Errors",
    "Events",
    "GeoJSON",
    "Helpers",
    "I18n",
    "Introspection",
    "LayerManager",
    "Layers",
    "Log",
    "Security",
    "Storage",
    "Sync",
    "ThemeCache",
    "UI",
    "Utils",
    "Validators",
    "_APIController",
    "_ConfigLoader",
    "_DataConverter",
    "_GeoJSONLayerConfig",
    "_GeoJSONLayerManager",
    "_GeoJSONLoader",
    "_LayerManagerControl",
    "_LayerManagerStyleSelector",
    "_LayerVisibilityManager",
    "_OfflineDetector",
    "_UIComponents",
    "_UITheme",
    "_Validators",
    "_app",
    "_registry",
    "_version",
    "boot",
    "bootInfo",
    "createMap",
    "establishBaseline",
    "events",
    "fetch",
    "get",
    "getAllMaps",
    "getHealth",
    "getMap",
    "getMetrics",
    "getModule",
    "getNamespace",
    "getPerformanceMetrics",
    "getPerformanceReport",
    "getRuntimeMetrics",
    "hasModule",
    "init",
    "loadConfig",
    "mark",
    "measure",
    "mount",
    "notify",
    "plugins",
    "post",
    "registry",
    "resetRuntimeMetrics",
    "setTheme",
    "version",
];

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tier 2 — PRE-BOOT, measured in a real browser (SUPERSET assertion)
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The floor the real browser must clear before boot.
 *
 * Asserted as a SUPERSET, not an equality: `deploy-core/init.js` legitimately mounts plugin
 * namespaces on top before boot, so the page surface is legitimately WIDER.
 *
 * ⚠️ `requireMap` was REMOVED from this list on 24/07/2026 — a correction of the
 * probe, not of the code. `GeoLeaf.requireMap` went away at S13 with `utils/general/map-helpers.ts`
 * (0 callers, 0 `global.d.ts` entry, 0 documentation) and is mounted nowhere. The artefact tier
 * had followed; this list had not. **They diverged for eleven days** although the comment then
 * sitting here required them to stay in sync — which is to say the probe failed for anyone who
 * ran it, and nobody ran it. A check never run checks nothing.
 *
 * That class of drift is now mechanised: `MIN ⊆ IMPORT ⊆ POST` is asserted, in the static tier,
 * so it cannot wait for someone to launch a browser.
 */
export const IMPORT_SURFACE_MIN = [
    "API",
    "CONSTANTS",
    "Config",
    "Core",
    "DOMSecurity",
    "Errors",
    "Helpers",
    "I18n",
    "Introspection",
    "LayerManager",
    "Log",
    "Security",
    "Storage",
    "UI",
    "Utils",
    "Validators",
    "_APIController",
    "_registry",
    "_version",
    "boot",
    "fetch",
    "get",
    "getHealth",
    "getMap",
    "loadConfig",
    "mark",
    "measure",
    "mount",
    "notify",
    "plugins",
    "post",
    "registry",
];

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tier 3 — POST-BOOT, measured under Node after a real `startApp()`
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The frozen post-boot namespace surface — the 0-regression oracle.
 *
 * **Load-bearing for four things**: the golden-master test, the `MIN ⊆ IMPORT ⊆ POST` chain,
 * and gates HOST-01/HOST-02 of `verify-host-contract-sync.cjs`, which reads this array's AST.
 * Loosen it and all four loosen with it.
 *
 * 103 → 102, `Filters` removed with the plural namespace and its route engine.
 * 102 → 89 — 13 `_` keys removed. None had a reader, and none was declared in
 *           `GeoLeafGlobal` (HOST-02 indifferent).
 * 3.20.6 — `getPerformanceMetrics`, `getRuntimeMetrics`, `resetRuntimeMetrics` enter: documented
 *           public members that NO bundle had — mounted at their module's evaluation, which the
 *           shipped chunk order runs before the namespace exists. They are now mounted by the
 *           namespace's assembly (`app/app-namespace.ts`). Not new members: promised ones, kept.
 * 3.25.0 — `Join` enters, mounted by the `join` capability's installer.
 */
export const EXPECTED_FACADE_KEYS = [
    "API",
    "BaseLayers",
    "Baselayers",
    "Branding",
    "CONSTANTS",
    // 2026-08-24 — `GeoLeaf.Capabilities`, the channel through which a capability's
    // absence becomes a FACT observable by the host. BRAND-NEW public namespace on a
    // published `3.0.0`: its shape is frozen from the first publication.
    "Capabilities",
    "Cluster",
    "Config",
    "Coordinates",
    "Core",
    "DOMSecurity",
    "Errors",
    "Events",
    "FeatureInfo",
    "Filter",
    "GeoJSON",
    "Geolocation",
    "Helpers",
    "I18n",
    "Introspection",
    // `join` capability (3.25.0) — the per-layer join reports, `getReport(layerId)`.
    "Join",
    "Labels",
    // `language-switcher` capability.
    "LanguageSwitcher",
    "LayerManager",
    "Layers",
    "Legend",
    "Log",
    // `map-access` capability.
    "MapAccess",
    "NotificationSystem",
    "Notifications",
    "PWA",
    "Permalink",
    // `profile-switcher` capability.
    "ProfileSwitcher",
    "Scale",
    "Security",
    "Share",
    "Storage",
    "Sync",
    "Taxonomy",
    "ThemeCache",
    // `theme-palette` capability.
    "ThemePalette",
    "ThemeSelector",
    "ThemeToggle",
    "UI",
    "Utils",
    "Validators",
    "_APIController",
    "_Cluster",
    "_ConfigLoader",
    "_DataConverter",
    "_GeoJSONLayerConfig",
    "_GeoJSONLayerManager",
    "_GeoJSONLoader",
    "_LabelButtonManager",
    "_LabelRenderer",
    "_LayerManagerControl",
    "_LayerManagerStyleSelector",
    "_LayerVisibilityManager",
    "_LegendControl",
    "_LegendGenerator",
    "_OfflineDetector",
    "_RasterLayer",
    "_UIComponents",
    "_UINotifications",
    "_UITheme",
    "_Validators",
    "_VectorTiles",
    "_app",
    "_registry",
    "_version",
    "boot",
    "bootInfo",
    "createMap",
    "establishBaseline",
    "events",
    "fetch",
    "get",
    "getAllMaps",
    "getHealth",
    "getMap",
    "getMetrics",
    "getModule",
    "getNamespace",
    "getPerformanceMetrics",
    "getPerformanceReport",
    "getRuntimeMetrics",
    "hasModule",
    "init",
    "loadConfig",
    "mark",
    "measure",
    "mount",
    "notify",
    "plugins",
    "post",
    "registry",
    "resetRuntimeMetrics",
    "setTheme",
    "version",
];

/**
 * Façades opted INTO depth-2 measurement.
 *
 * Every public façade, since 2026-12-29: the twenty-five that had stayed out entered at once,
 * and {@link UNFROZEN_FACADES} names the exceptions. Before that a member of `Security` or
 * `Permalink` could go without a gate saying so. The sections below keep the reasons of the
 * earlier waves, which still hold for the keys they name.
 *
 * ## Widened from 8 to 23 on 2026-08-10 — the reverse contract
 *
 * Until that date, `GeoLeaf.UI` (23 members), `Storage` (25), `Utils` (31), `plugins`
 * (17), `Legend`, `Labels`, `Taxonomy`, `Filter`, `Baselayers`, `ThemeSelector`,
 * `Introspection`, `FeatureInfo`, `LayerManager` and `events` could lose their members
 * **one by one** without any gate turning red — exactly the defect the
 * `EXPECTED_FACADE_MEMBERS` header recounts for `Events.on`. The 14 added keys close that
 * hole **for everyone**, not just for the consumer that motivated the work.
 *
 * **Two waves, two rationales, and the order matters for re-reading**:
 *   ① the 8 facades named for the internal gain (`UI`, `Legend`, `Labels`, `Storage`,
 *      `Introspection`, `Filter`, `Taxonomy`, `plugins`);
 *   ② the 6 the consumer manifest's `required.public` paths make necessary (`events`,
 *      `Baselayers`, `LayerManager`, `Utils`, `ThemeSelector`, `FeatureInfo`) — without
 *      them, CC-01 would exit `2` on 12 paths it cannot read, which CC-06 mandates rather
 *      than greening them in silence.
 *
 * **Admission criterion, applied and not assumed**: a facade only enters if `members` and
 * `membersAgain` (30 ms apart, `boot-golden-master.test.ts`) coincide. The 2026-08-10
 * measurement covered **the oracle's 92 keys**, not just the 22 candidates — measuring
 * wide is what allows stating that **zero** keys are unstable, where a measurement bounded
 * to the candidates could only have stated "none of the candidates". Explicit refusal of
 * the fallback "add it anyway and see": an intermittent test always ends up `skip`ped.
 *
 * ⚠️ **`BaseLayers` (upper case) does NOT enter, and it is no oversight.** It and
 * `Baselayers` measure the **same 11 members** — the same object under two keys. Freezing
 * both would pin the same thing twice; `Baselayers` is the one kept because it is the name
 * the downstream manifest calls. A `BaseLayers.*` path written some day will thus fall in
 * the uncovered scope, and **CC-06 will name it** instead of greening it.
 * `UNFROZEN_FACADES` carries the exception, and the golden master checks the identity.
 *
 * ⚠️ `registry`, `_registry` and `_app` are **excluded on purpose**. `GeoLeaf.registry` and
 * `GeoLeaf._registry` are the same `ModuleRegistry` instance, whose `private readonly _modules`,
 * `_initOrder` and `_initialized` (`app/module-registry.ts`) are `private` only to the
 * compiler — at runtime `Object.getOwnPropertyNames` hands them over. Freezing them would make
 * the oracle red on the first internal refactor, and the human reaction to that is to
 * rubber-stamp the baseline, which kills the oracle. (The `_`-prefix filter in `walkNamespace`
 * already drops them; this list is the second lock.)
 *
 * ⚠️ Accepted consequence of this exclusion, not to be silenced: `_app.initApp`, which
 * the downstream manifest carries as `private_tolerated`, **will never be verifiable at
 * depth 2**. The CC-02 code of `verify-consumer-contract.cjs` SAYS so, with this
 * rationale, rather than greening it.
 *
 * 🛑 **`_LabelButtonManager` is the ONLY `_` in this list, and that is a decision, not
 * an accident.** The objection written just above targets `registry` / `_registry` /
 * `_app` for a PRECISE reason — those are `ModuleRegistry` instances whose `private`
 * fields are erased at runtime, so the oracle would redden at the first internal
 * refactor. That reason does not apply here, and two measurements say so: the facade
 * returns **3 stable members** (`createButton`, `removeButtons`, `syncImmediate`), and
 * **the downstream depends on one of them** — `syncImmediate` is a `private_tolerated`
 * entry of the consumption manifest, i.e. a member some consumer calls today. A
 * member a consumer depends on is precisely what gets frozen; freezing it elsewhere would
 * be zeal, not freezing it here would be letting it go the way of the nine keys that
 * produced this work.
 *
 * 🛑 **`_GeoJSONLoader` ENTERS on 2026-09-04 — and the reasoning that kept it out was right
 * about the entry it named, and only about that one.** It read: "the downstream entry is
 * `_GeoJSONLoader._loadSingleLayer`, whose member is `_`-prefixed, so `walkNamespace` filters
 * it at depth 2 by construction — adding the facade would make NOTHING verifiable." The first
 * half still holds and always will: `memberNames` drops any `_`-prefixed name, so
 * `_loadSingleLayer` can never be measured here, and CC-02 must keep SAYING so rather than
 * greening it.
 *
 * What changed is the second half. The manifest carries a SECOND entry under the same head —
 * `loadAllLayersConfigsForLayerManager` — which is **not** `_`-prefixed and which the very
 * measurement quoted above listed as returned by the descent. "Nothing verifiable" was thus
 * true of one entry and false of the pair. Admission then rests on the same criterion as
 * `_LabelButtonManager`: the downstream depends on that member, the facade returns **2 stable
 * members** (measured twice, 2026-08-10 and 2026-09-04, identical), and it is not a
 * `ModuleRegistry` whose `private` fields are erased at runtime — so the internal-refactor
 * objection does not apply.
 *
 * ⚠️ **The measurement was made BY the oracle, not before it**: the facade was added with an
 * empty member list, and the golden master named the two. Writing a list then asking the gate
 * to agree is how a guess gets frozen as if it were a measurement.
 *
 * ⚠️ The manifest's three other `_` entries (`_LayerVisibilityManager`, `_GeoJSONLayerConfig`,
 * `_GeoJSONLayerManager`) stay out: they are named at **depth 1** by the downstream, so the
 * head oracle suffices — descending would add internal-refactor red without adding a guard.
 */
export const DEPTH2_FACADES = [
    "API",
    "Baselayers",
    "Branding",
    "CONSTANTS",
    "Capabilities",
    "Cluster",
    "Config",
    "Coordinates",
    "Core",
    "DOMSecurity",
    "Errors",
    "Events",
    "FeatureInfo",
    "Filter",
    "GeoJSON",
    "Geolocation",
    "Helpers",
    "I18n",
    "Introspection",
    "Join",
    "Labels",
    "LanguageSwitcher",
    "LayerManager",
    "Layers",
    "Legend",
    "Log",
    "MapAccess",
    "Notifications",
    "PWA",
    "Permalink",
    "ProfileSwitcher",
    "Scale",
    "Security",
    "Share",
    "Storage",
    "Sync",
    "Taxonomy",
    "ThemeCache",
    "ThemePalette",
    "ThemeSelector",
    "ThemeToggle",
    "UI",
    "Utils",
    "Validators",
    "_GeoJSONLoader",
    "_LabelButtonManager",
    "bootInfo",
    "events",
    "plugins",
];

/**
 * The public objects of the namespace whose members are NOT frozen, each with its reason.
 *
 * The golden master asserts the partition: a key that holds an object after the boot is in
 * {@link DEPTH2_FACADES}, in this table, or prefixed `_`. A façade added to the namespace
 * therefore cannot stay unfrozen by omission. A `_` key is internal by its name; it enters
 * the frozen list only when a consumer depends on one of its members.
 */
export const UNFROZEN_FACADES = {
    BaseLayers: "the same object as `Baselayers`, which is frozen (the golden master checks it)",
    registry: "a `ModuleRegistry`, whose `private` fields are plain members at runtime",
};

/**
 * Members of NAMED paths below depth 2, keyed by dotted path.
 *
 * A closed list, not a third depth: each path is admitted because a consumer calls a member
 * of it and the depth-2 oracle stops one hop short. `Storage.Cache.Storage` is the layer
 * selection the offline preparation records (`loadLayerSelection`, read back by a host to
 * keep the drawn zone). Descending one level under EVERY depth-2 façade instead would freeze
 * hundreds of internal members at once and turn the first internal refactor red.
 *
 * 🛑 **Not measured by the golden master, and that is a measured fact**: its boot does not load
 * the deferred offline engine, so `Storage._modules` is empty there and every path below reads
 * as nothing. The measurement lives in
 * `packages/core/__tests__/capabilities/offline/deep-surface.contract.test.ts`, which wires the
 * real engine entry into the real `Storage` façade and walks twice, like the golden master.
 * The first segment of each path must be in {@link EXPECTED_FACADE_KEYS} and the second in its
 * depth-2 list — the surface contract test locks both. Any other path below depth 2 stays out
 * of scope for the consumer gate.
 *
 * Accessors on the admitted paths (read by `walkNamespace`'s `deep`, see there):
 * - `Storage.Cache` — `get Cache() { return this._modules.cache; }` (`kernel/storage/facade.ts`).
 */
export const EXPECTED_DEEP_MEMBERS = {
    "Storage.Cache.Storage": [
        "clearCache",
        "deleteManifest",
        "getCacheStatus",
        "getCachedProfiles",
        "getCachedUrls",
        "getManifest",
        "loadLayerSelection",
        "loadProfileConfig",
        "saveLayerSelection",
        "saveManifest",
    ],
};

/** The dotted paths of {@link EXPECTED_DEEP_MEMBERS}, in a stable order. */
export const DEEP_PATHS = Object.keys(EXPECTED_DEEP_MEMBERS).sort();

/**
 * Depth-2 membership of the façades listed in {@link DEPTH2_FACADES}.
 *
 * 🛑 **THE COUNT IS NOT WRITTEN HERE, AND THE REASON IS THIS VERY LINE.** It used to say
 * "258 members", right above the list it counted, with a paragraph explaining that such a
 * count diverges — and it had diverged by twenty-one before anyone read it again. The
 * paragraph was right and the number was wrong, which is the whole lesson. It derives:
 *
 *     node -e 'import("./scripts/lib/namespace-surface.mjs").then(m => console.log(
 *       Object.values(m.EXPECTED_FACADE_MEMBERS).reduce((a, b) => a + b.length, 0)))'
 *
 * ⚠️ **`Utils.performanceProfiler` is absent from `Utils`, and that is by construction**:
 * it is a **non-enumerable** accessor, which `walkNamespace` records by name only when it
 * is reachable through `getOwnPropertyNames` on the prototype chain — not the case here.
 * The `PerformanceProfiler` class (capitalized) IS there. The two are not the same
 * symbol, and conflating them would lead to hand-adding a line the golden master would
 * immediately turn red as `d.missing`.
 *
 * ## Why depth 2 is where the value is
 *
 * The three tiers above freeze \`GeoLeaf.Events\`. What a plugin actually calls is
 * \`GeoLeaf.Events.on\`. Commenting out \`on\` in \`kernel/events/facade.ts\` left every
 * surface test GREEN until this list existed: the key was still there, holding an object
 * that had lost the only method anyone uses.
 *
 * ## What is NOT in here, and why
 *
 * Members prefixed \`_\` are filtered by \`walkNamespace\` itself. \`registry\` / \`_registry\` /
 * \`_app\` are excluded from \`DEPTH2_FACADES\` (a test locks that): they are the same
 * \`ModuleRegistry\` instance, whose \`private\` fields are erased at runtime and would make
 * this list red on the first internal refactor.
 *
 * Measured after a real \`startApp()\` under Node with MapLibre mocked, then measured AGAIN
 * 30 ms later — the golden master asserts the two agree. Unlike depth 1, this surface depends
 * on how far the module \`init()\`s got, and a list that shifts between two reads is the start
 * of an intermittent test. An intermittent test ends up skipped.
 */
export const EXPECTED_FACADE_MEMBERS = {
    API: [
        "APIFactoryManager",
        "APIInitializationManager",
        "APIModuleManager",
        "Controller",
        "FactoryManager",
        "InitializationManager",
        "ModuleManager",
    ],
    Baselayers: [
        "destroy",
        "getActiveId",
        "getActiveKey",
        "getActiveLayer",
        "getBaseLayers",
        "init",
        "refreshBasemap",
        "registerBaseLayer",
        "registerBaseLayers",
        "resolveSource",
        "setActive",
        "setBaseLayer",
    ],
    Branding: ["destroy", "getConfig", "hide", "init", "isEnabled", "setText", "show"],
    CONSTANTS: [
        "DEFAULT_CENTER",
        "DEFAULT_ZOOM",
        "FULLSCREEN_TRANSITION_MS",
        "GEOJSON_MAX_ZOOM_ON_FIT",
        "GEOJSON_POINT_RADIUS",
        "MAX_ZOOM_ON_FIT",
        "POI_LIGHTBOX_TRANSITION_MS",
        "POI_MARKER_SIZE",
        "POI_MAX_ZOOM",
        "POI_SIDEPANEL_DEFAULT_WIDTH",
        "POI_SWIPE_THRESHOLD",
        "ROUTE_MAX_ZOOM_ON_FIT",
        "ROUTE_WAYPOINT_RADIUS",
    ],
    Capabilities: ["declareUnavailable", "onUnavailable"],
    Cluster: ["getConfig", "isEnabled"],
    Config: [
        "clearThemesCache",
        "get",
        "getActiveProfile",
        "getActiveProfileId",
        "getActiveProfileMapping",
        "getAll",
        "getModuleConfig",
        "getSection",
        "getSource",
        "init",
        "isLoaded",
        "isProfilePoiMappingEnabled",
        "loadActiveProfileResources",
        "loadUrl",
        "set",
    ],
    Coordinates: ["destroy", "getConfig", "init", "isEnabled"],
    Core: [
        "destroy",
        "getAdapter",
        "getMap",
        "getTheme",
        "hasMap",
        "init",
        "isAttached",
        "listMaps",
        "reattach",
        "setTheme",
    ],
    DOMSecurity: [
        "SVG_ICONS",
        "clearElement",
        "clearElementFast",
        "createSVGIcon",
        "createShapesIcon",
        "getIcon",
        "setSafeHTML",
        "setTextContent",
    ],
    Errors: [
        "ConfigError",
        "DataError",
        "ErrorCodes",
        "GeoLeafError",
        "InitializationError",
        "MapError",
        "NetworkError",
        "POIError",
        "RouteError",
        "SecurityError",
        "UIError",
        "ValidationError",
        "createError",
        "createErrorByType",
        "getErrorCode",
        "isErrorType",
        "normalizeError",
        "safeErrorHandler",
        "sanitizeErrorMessage",
    ],
    Events: ["off", "on", "once"],
    FeatureInfo: [
        "canOpen",
        "close",
        "getConfig",
        "getOpenFeature",
        "isEnabled",
        "openPopup",
        "openSidePanel",
    ],
    Filter: [
        "applyFilter",
        "applyNow",
        "getActiveFilter",
        "getConfig",
        "hasActiveFilters",
        "isEnabled",
        "proximity",
        "reset",
    ],
    GeoJSON: [
        "DEFAULT_STYLES",
        "STYLE_OPERATORS",
        "calculateBounds",
        "clearFeatureFilter",
        "evaluateStyleCondition",
        "extractCoordinates",
        "filterFeatures",
        "getAllLayers",
        "getFeatureProperty",
        "getFeatures",
        "getGeometryType",
        "getLayerById",
        "getLayerConfig",
        "getLayerData",
        "hideLayer",
        "init",
        "isLineGeometry",
        "isPointGeometry",
        "isPolygonGeometry",
        "loadFromActiveProfile",
        "removeLayer",
        "setLayerStyle",
        "setWorkerUrl",
        "showLayer",
        "toggleLayer",
        "updateLayerData",
        "validateFeature",
        "validateFeatureCollection",
    ],
    Geolocation: ["getConfig", "getState", "isEnabled"],
    Helpers: [
        "addClass",
        "addEventListener",
        "addEventListeners",
        "applyCssText",
        "cancelFrame",
        "clearObject",
        "createAbortController",
        "createFragment",
        "deepClone",
        "delegateEvent",
        "getElementById",
        "hasClass",
        "isEmpty",
        "lazyExecute",
        "lazyLoadImage",
        "querySelector",
        "querySelectorAll",
        "removeClass",
        "removeElement",
        "requestFrame",
        "retryWithBackoff",
        "toggleClass",
        "wait",
    ],
    I18n: ["getActiveLang", "getLabel", "loadLang", "registerDict", "registerLang", "t"],
    Introspection: [
        "getActiveModules",
        "getAllCapabilities",
        "getCapabilitySchema",
        "getCapabilityStatus",
        "getModuleSchema",
    ],
    Join: ["classify", "getReport"],
    Labels: [
        "areLabelsEnabled",
        "destroy",
        "disableLabels",
        "enableLabels",
        "getConfig",
        "hasLabelConfig",
        "init",
        "initializeLayerLabels",
        "isEnabled",
        "refreshLabels",
        // Admitted 2026-09-04 (R3 · 0.2). The label STATE was public and its
        // CONTROL was not, so the only route to the toggle repaint was the
        // internal manager — which the shipped `docs/labels/` page taught by
        // name. Named by the oracle, not guessed: the member was written first
        // and this list was extended with what the golden master reported.
        "syncLayerControl",
        "toggleLabels",
    ],
    LanguageSwitcher: ["current", "getConfig", "isEnabled", "list", "switchTo"],
    // ⚠️ Only 2 members, and that is the measurement. A short facade is the case where
    // one is tempted to conclude "the descent read nothing": telling it apart from an
    // empty descent is exactly what the `LayerManager` key of `DEPTH2_FACADES` makes
    // verifiable.
    LayerManager: ["init", "refresh"],
    // ⚠️ Three members admitted 2026-09-04 (R3 · 0.2), named by the oracle rather
    // than guessed — the code was written first and this list extended with what
    // the golden master reported. `create` is the only route to a layer the active
    // profile does not declare; `isVisible` / `isEnabled` promote the READ of the
    // visibility state, whose WRITE side was already public on `GeoJSON`. The two
    // booleans are separate on purpose: see the contract, and the rewritten note on
    // `_LayerVisibilityManager` in `global.d.ts`.
    // `search` and `focus` admitted 2026-09-25: finding a feature by
    // reference in what the map holds, and framing then selecting it.
    // `hideFeatures` admitted 2026-09-27 (3.12.0): hiding the feature being edited
    // WITHOUT replacing the layer's filter, which the editor's direct write did.
    // `searchAll` and `reveal` admitted 2027-01-01 (4.3.0): the same gesture across every theme
    // of the profile. `search` stays synchronous and reads the map's own layers.
    Layers: [
        "addFeature",
        "clear",
        "clearVisibleSubset",
        "create",
        "focus",
        "getFeatureById",
        "getFeatureCount",
        "getFeatures",
        "getStyle",
        "getVisibilitySource",
        "getVisibleSubset",
        "hasLayer",
        "hideFeatures",
        "isEnabled",
        "isUserOverridden",
        "isVisible",
        "listLayerIds",
        "mergeFeatures",
        "patchFeature",
        "readDeclared",
        "removeFeature",
        "restyle",
        "reveal",
        "search",
        "searchAll",
        "setData",
        "setFeatureState",
        "setVisibility",
        "setVisibleSubset",
        "updateFeatureId",
    ],
    Legend: [
        "getAllLayers",
        "hideLegend",
        "hideLoadingOverlay",
        "init",
        "isLegendVisible",
        "loadLayerLegend",
        "removeLegend",
        "setLayerMuted",
        "setLayerVisibility",
        "showLoadingOverlay",
        "toggleAccordion",
    ],
    Log: [
        "debug",
        "error",
        "exportDiagnostic",
        "getEntries",
        "getLevel",
        "getLevelName",
        "info",
        "setLevel",
        "setQuietMode",
        "showSummary",
        "warn",
    ],
    MapAccess: [
        "closeList",
        "getConfig",
        "isEnabled",
        "openFeature",
        "openList",
        "pickExtent",
        "pickPoint",
        "startPointSession",
    ],
    Notifications: [
        "clearAll",
        "dismiss",
        "error",
        "getStatus",
        "info",
        "notify",
        "show",
        "success",
        "warning",
    ],
    PWA: ["applyUpdate", "init", "isInstallable", "isUpdateWaiting", "promptInstall"],
    Permalink: [
        "applyStoredState",
        "buildUrl",
        "getConfig",
        "getState",
        "init",
        "isEnabled",
        "readAndStore",
        "startSync",
        "stopSync",
    ],
    ProfileSwitcher: ["current", "getConfig", "isEnabled", "list", "switchTo"],
    Scale: ["destroy", "getConfig", "init", "isEnabled"],
    Security: [
        "containsDangerousHtml",
        "createSafeElement",
        "escapeAttribute",
        "escapeHtml",
        "parseHtmlSafely",
        "parseXml",
        "sanitizeHTML",
        "sanitizeSvgContent",
        "stripHtml",
        "validateCoordinates",
        "validateNumber",
        "validateUrl",
    ],
    Share: [
        "closeShareDialog",
        "getConfig",
        "getShareUrl",
        "isEnabled",
        "isOpen",
        "openShareDialog",
    ],
    // ⚠️ `Cache` / `cache`, `CacheManager` / `cacheManager`, `DB` / `db`: the pairs are
    // NOT census duplicates, they really are six distinct members on the facade — the
    // capitalized forms are the constructors, the lowercase ones the instances. Writing
    // them all is what makes removing either half turn red.
    Storage: [
        "Cache",
        "CacheManager",
        "DB",
        "forgetDevice",
        "OfflineDetector",
        "applyEdit",
        "cache",
        "cacheManager",
        "canQueueWrites",
        "clearAll",
        "clearConflicts",
        "close",
        "db",
        "discardQuarantined",
        "getOfflineProfiles",
        "getStats",
        "getSyncReport",
        "getSyncStatus",
        "getWriteAddressRefusal",
        "init",
        "isAvailable",
        "isOffline",
        "isPluginLoaded",
        "isProfileAvailableOffline",
        "listConflicts",
        "mayEdit",
        "prefetchVerdict",
        "preflight",
        "pullLayer",
        "pushOutbox",
        "registerForgetStep",
        "requeueAll",
        "requeueableReasons",
        "requeueQuarantined",
        "resolveOptions",
        "whenReady",
        "wireModules",
    ],
    Sync: [
        "getHandler",
        "isWriteOriginAllowed",
        "registerBeforeDrain",
        "registerHandler",
        "registerSessionReader",
        "setWriteOrigins",
    ],
    Taxonomy: [
        "ensureSprite",
        "getBindings",
        "getCategories",
        "getFieldMappings",
        "getIconVariants",
        "getIcons",
        "getLayerCategories",
        "isEnabled",
        "resolveBadgeStyle",
        "resolveMarkerPaint",
        "resolvePoiIcon",
        "resolveTitleIcon",
    ],
    ThemeCache: ["get", "invalidate", "store"],
    ThemePalette: ["get", "getConfig", "isEnabled", "list", "set"],
    ThemeSelector: [
        "destroy",
        "getCurrentTheme",
        "getOfferedThemes",
        "getPrimaryThemes",
        "getSecondaryThemes",
        "getThemes",
        "init",
        "isInitialized",
        "nextTheme",
        "previousTheme",
        "setTheme",
    ],
    ThemeToggle: ["getConfig", "isEnabled"],
    // ⚠️ `BUILD`, `VERSION` and `Notifications` are members of `UI` in the walk's sense:
    // they are not methods, but they are enumerable and their disappearance would be a
    // break for whoever reads them. The list freezes a SURFACE, not a set of calls.
    UI: [
        "BUILD",
        "Notifications",
        "VERSION",
        "applyTheme",
        "clearNotifications",
        "closeMapTool",
        "closePane",
        "closePanel",
        "destroyShell",
        "getCurrentTheme",
        "getModuleStatus",
        "getOpenMapTool",
        "getOpenPanel",
        "getOpenPanels",
        "init",
        "initAutoTheme",
        "initShell",
        "initThemeToggle",
        "isImmersive",
        "listFunctions",
        "notify",
        "openMapTool",
        "openPane",
        "openPanel",
        "registerMapTool",
        "registerPanelPane",
        "revealFunction",
        "setImmersive",
        "setMenu",
        "setPaneSize",
        "setTheme",
        "showError",
        "showInfo",
        "showNotification",
        "showSuccess",
        "showWarning",
        "toggleTheme",
    ],
    Utils: [
        "DOMSecurity",
        "ErrorLogger",
        "EventListenerManager",
        "FetchError",
        "FetchHelper",
        "Formatters",
        "ObjectUtils",
        "PerformanceProfiler",
        "ScaleUtils",
        "TimerManager",
        "applyCssText",
        "compareByOrder",
        "createElement",
        "dateFromNow",
        "debounce",
        "deepMerge",
        "ensureMap",
        "events",
        "fireMapEvent",
        "getActiveProfile",
        "getDistance",
        "getLog",
        "getNestedValue",
        "globalEventManager",
        "hasNestedPath",
        "mergeOptions",
        "poiToFeature",
        "resolveField",
        "setNestedValue",
        "throttle",
        "validateUrl",
        "wktToGeoJSON",
    ],
    Validators: [
        "validateBatch",
        "validateColor",
        "validateCoordinates",
        "validateEmail",
        "validateGeoJSON",
        "validatePhone",
        "validateRequiredFields",
        "validateUrl",
        "validateZoom",
    ],
    // The only `_` facade frozen at depth 2 — rationale written on `DEPTH2_FACADES`: the
    // downstream calls `syncImmediate`, and that is the only thing justifying a descent
    // here.
    // Admitted on 2026-09-04, on the SAME criterion as `_LabelButtonManager` below: the
    // downstream calls `loadAllLayersConfigsForLayerManager`, and a member a consumer depends
    // on is what gets frozen. Measured by the oracle itself rather than guessed — the facade
    // was added with an EMPTY list and the golden master named its two members.
    _GeoJSONLoader: ["loadAllLayersConfigsForLayerManager", "loadFromActiveProfile"],
    _LabelButtonManager: ["createButton", "removeButtons", "syncImmediate"],
    bootInfo: ["buildMessage", "detectPlugins", "show"],
    // `events` and `Events` measure the same 3 members — the same facade under two keys,
    // and both are frozen because the downstream manifest calls `events.on` /
    // `events.off` while the `GeoLeafHost` contract names `Events`. Freezing only one
    // would let the other route empty out unwitnessed.
    events: ["off", "on", "once"],
    plugins: [
        "canActivate",
        "ensureLoadedForAction",
        "getAvailableModules",
        "getInfo",
        "getLayerLoader",
        "getLazyUISlots",
        "getLoadedPlugins",
        "isLazyAction",
        "isLazyAvailable",
        "isLoaded",
        "load",
        "register",
        "registerCapability",
        "registerLayerLoader",
        "registerLazy",
        "registerLazyForAction",
        "reportPlugins",
    ],
};
