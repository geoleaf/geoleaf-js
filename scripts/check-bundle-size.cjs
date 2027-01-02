#!/usr/bin/env node
/**
 * Bundle size guard for @geoleaf/core.
 *
 * Gates on the artifact the browser actually downloads AND evaluates at boot:
 * the CDN entry `dist/geoleaf.esm.js` PLUS every chunk it imports **statically**
 * (`import …`/`export … from`). A `<script type="module">` resolves those static
 * imports synchronously before the entry finishes evaluating — so the real
 * load-time cost is the *transitive static-import closure*, not the entry alone.
 *
 * Why this rewrite (extractability audit, 2026-06-27): the
 * previous gate measured ONLY `geoleaf.esm.js` (~70 KB gz) and treated every file
 * in `dist/chunks/` as "lazy load on demand". That is FALSE for the ~10 chunks the
 * entry imports statically (route/table/legend/labels/themes/poi/geojson/layers/
 * core-utils/search are eager) — it under-counted the boot cost ~3.4× (~245 KB gz
 * real). Worse, a heavy dependency leaking into a manualChunk (e.g. chunk-core-utils)
 * would NOT grow the entry, so the old gate could not catch it. We now follow the
 * static graph from the entry and gate on the summed gzip — the true boot budget.
 *
 * Dynamic `import("./chunks/…")` edges (the genuinely lazy chunks + their tiny
 * stubs) are intentionally NOT followed: they load on demand, off the boot path.
 *
 * Multi-variant safety: `dist/chunks/` may hold chunks from several builds (with
 * different hashes). Walking the static graph from the real entry selects only the
 * chunks belonging to THIS bundle — never a blind sum of the directory.
 *
 * Note: `dist/esm/bundle-esm-entry.js` is NOT a boot metric — it is the granular
 * (preserveModules) entry for bundlers, a list of re-exports; reported for info only.
 *
 * Per-plugin budgets (Plugin Contract v1, S14): each plugin's shipped bundle
 * `packages/plugins/<name>/dist/geoleaf-<name>.plugin.js` has its own gz budget
 * (override table + default). A missing bundle is skipped with a warning. ⚠️ Do not read
 * that path as authoritative — it is DERIVED from the workspace registry
 * (`PLUGIN_BUNDLES`, see its comment); this line is prose, and it said
 * `packages/plugin-<name>/` — the pre-regrouping layout — for a while.
 *
 * Sourcemaps (perf roadmap S4, F-TOOL-3): the core build EMITS `.map` files. They are
 * not loaded at boot (devtools fetch them on demand), so they are reported and
 * soft-warned only (never hard-fail).
 *
 * ⚠️ This block said "they ARE published to npm" until 2026-08-10, and that is no longer
 * true of the JS maps. `packages/core/package.json` now carries `!dist/**\/*.js.map` in
 * `files[]`: the six JS maps are EMITTED (this gate reads them, and so does
 * `listEagerSources` below, which is the primitive behind `size:example`) but are NOT
 * SHIPPED. The two verbs came apart, and the reason is measured: the core is the only
 * publishable package without `src/` in `files[]`, so its JS maps resolved on 0 of 243
 * sources FROM INSIDE THE TARBALL — dead weight for a consumer, live instrument here.
 * `dist/geoleaf-main.min.css.map` still ships and must: it carries its 35 sources inline,
 * so it is self-contained and resolves without `src/`. Full motive recorded when the
 * core-JS-sourcemaps line settled on 2026-08-10.
 *
 * 🛑 Consequence for whoever reads a number here: this gate's figure measures the BUILD
 * OUTPUT, never the tarball. Do not quote it as "what npm ships" — `npm pack --dry-run`
 * is the only instrument that answers that question.
 *
 * Usage:
 *   node scripts/check-bundle-size.cjs            # core bundle — exits 1 on hard breach
 *   node scripts/check-bundle-size.cjs --plugins  # per-plugin bundles too
 *   require("./check-bundle-size.cjs").checkBundleSize({ log })       # from build-deploy
 *   require("./check-bundle-size.cjs").checkPluginBundles({ log })    # from build-deploy
 *
 * ## Sole size gate of the repo (2026-07-25)
 *
 * Until that date a SECOND device called itself a size gate: `benchmark.cjs --ci`, wired
 * twice (ci.yml:147, ci-local.cjs). Its three assertions were all inert — the
 * tracked baseline `.benchmark-baseline.json` dated 2026-02-27 (Leaflet era) recorded
 * `geoleaf.esm.js` at 1 928 560 B against ~948 B measured today, i.e. −99.95 % against
 * a +5 % threshold, and the two others named `geoleaf-lite.esm.js`, an artifact deleted
 * at S4. It could only ever fail if its own baseline file disappeared. Two steps under
 * one label, and no stateable rule saying which one had authority.
 *
 * ⚠️ This file is now the ONLY device that can refuse a bundle regression, and it is
 * reached THREE ways — all three must stay:
 *   1. `npm run size`                                → ci.yml step + ci-local.cjs step
 *   2. `require()` from build-deploy.cjs   → every deploy variant build
 *   3. `require()` from golden-master.cjs         → the boot snapshot (bootGz)
 * Path (1) was ADDED on that date and is not redundant with (2): before it, the budget sat
 * behind a deploy build, i.e. reachable only under `ci:local --e2e` and only at the
 * LAST step of the CI job. That blind spot is exactly what that change closed — do not
 * "simplify" the step away as already covered.
 *
 * @version 2.4.0
 */

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

// ── Boot payload budget (gzip, KB) — the REAL load-time cost ────────────
// = entry `geoleaf.esm.js` + transitive closure of statically-imported chunks.
// Anchored on the real measured eager-boot total (244.9 KB gz / 830.7 KB raw,
// 2026-06-27) with headroom: warn +10 %, fail +22 %. Margins picked to trip on a
// real regression (a heavy dep leaking into the eager path, INCLUDING via a
// manualChunk) without crying wolf on normal feature growth. Ratchet DOWN after
// each feature extraction (e.g. table → plugin ≈ −10.6 KB gz) so the gate keeps
// guarding the new, lighter boot floor.
const BOOT_FAIL_GZ_KB = 300; // HARD — exceeding fails the build
const BOOT_WARN_GZ_KB = 270; // SOFT — warning only

// ── Kernel CSS budget (gzip, KB) — added S12 ───────────────────────────
// `dist/geoleaf-main.min.css` is the single stylesheet every integrator loads
// (exposed as the `./style.css` export). Nothing measured it before: this script
// only ever looked at JS, there is no stylelint in the repo, and the
// `verify:purgecss` gate is vacuous (its safelist exempts ~everything `gl-*`).
// A CSS regression was therefore invisible — S12 found geoleaf-theme.css inlined
// TWICE (a nested @import without layer(), +5.4 KB raw) that had gone unnoticed.
// Anchored on the post-S12 measurement (17.9 KB gz) with the same intent as the
// boot budget: warn ~+17 %, fail ~+34 %. Ratchet DOWN after future purges.
const CSS_FAIL_GZ_KB = 24; // HARD
const CSS_WARN_GZ_KB = 21; // SOFT

// ── Entry-only thresholds — REMOVED (S5) ───────────────────────────────
// There used to be BUNDLE_WARN_GZ_KB = 85 / BUNDLE_FAIL_GZ_KB = 100 here, guarding the size
// of `geoleaf.esm.js` alone. Since `kernel-exports.ts` (S4) much of the entry's content moved
// into chunks, so a threshold on the entry alone could no longer be reached by a regression of
// the payload. It measured nothing while looking like a guard, which is worse than no guard:
// the next reader would have trusted it. (The FAIL constant was exported but never even
// evaluated.) The entry size is still REPORTED below, as what it is: information.
// The real budget is the boot payload — entry + its static closure — above.

// ── Sourcemap budget (gzip, KB) — perf roadmap S4 ──────
// SOFT only — never gates the build (not a boot cost). Anchored with headroom — trips on a
// sourcemap config regression (e.g. maps doubling) only.
// The CLEAN-build baseline is ~275 KB gz (8 .map files), so 900 is well
// calibrated (~3× headroom). A reading in the thousands is almost always STALE ORPHANED
// .map files, not a regression: rollup's `output.dir` overwrites same-named chunks but never
// deletes renamed/removed ones, so repeated local builds pile up orphan chunk maps in
// dist/chunks/. Clean-rebuild (`rm -rf packages/core/dist`) before trusting a high number.
const SOURCEMAP_WARN_GZ_KB = 900; // SOFT — warning only, never fails

// ── Lazy capability chunks (gzip, KB) — core 3.25.0 ────────────────────
// A capability loaded by `import()` costs nothing at boot, so the boot budget above cannot see
// it grow. What a page pays the first time it needs one is the chunk PLUS whatever its static
// closure adds to the boot closure — measured by `measureLazyChunk()`, never the chunk alone,
// so a shared module moving out of the boot chunks into the lazy one is still counted.
// Keyed by the chunk's name, as Rollup writes it before the hash (`geoleaf-<key>-<hash>.js`).
// A key whose chunk is missing from a build FAILS: a renamed chunk must not leave a mute guard.
//   - `join-engine-entry` — the attribute join (reader, papaparse, normalization, report).
//     Measured at 11.0 KB gz on 08/12/2026, of which papaparse 6.9; budget decided the same day.
//     Measured at 12.8 on 23/12/2026 (the correspondence table had entered it), then 12.2 on
//     24/12/2026 once that table's reader and the kept-table store left for chunks of their own.
//     Warning raised 12 → 13 on 26/12/2026, by decision, failure unchanged: what could leave has
//     left, and what remains is papaparse (over half of it) and the engine every join runs.
//   - `classes-entry` — class breaks for graduated styles (quantiles, natural breaks, equal
//     intervals) and their rules; never loads the join engine. Measured at 2.6 KB gz on
//     08/12/2026; budget decided the same day.
//   - `interior-point` — the pole of inaccessibility of a shape (`polylabel` and its queue),
//     loaded by a map that draws proportional symbols on polygons. Measured at 2.3 KB gz on
//     11/12/2026; budget set the same day on the `classes-entry` pattern.
const LAZY_CHUNK_BUDGETS_GZ_KB = {
    "join-engine-entry": { warn: 13, fail: 14 },
    "classes-entry": { warn: 3, fail: 4 },
    "interior-point": { warn: 3, fail: 4 },
};

const ROOT = path.resolve(__dirname, "..");
// The core through the registry, like the plugins below (:144). The two halves of this
// gate read the same repo through two different means, and only the plugins' half
// survived a move. A stale DIST does not fail the budget: `gzipKB` returns `null`, the
// measurement is skipped, and the size gate goes green without having weighed.
const CORE_DIR = require("./lib/packages.cjs").requireByDirName("core").absDir;
const DIST = path.join(CORE_DIR, "dist");
const BUNDLE_FILE = path.join(DIST, "geoleaf.esm.js"); // chunked CDN bundle — boot artifact
const BUNDLE_MAP = path.join(DIST, "geoleaf.esm.js.map"); // entry sourcemap — shipped, not booted
const CHUNKS_DIR = path.join(DIST, "chunks"); // lazy chunks (+ their .map files)
const GRANULAR_ENTRY = path.join(DIST, "esm", "bundle-esm-entry.js"); // bundler entry — info only

// ── Per-plugin budgets (gzip, KB) — Plugin Contract v1, S14 ──
//
// TWO budgets per plugin since 2026-08-02, because a plugin has TWO costs and
// one number could not express both:
//   - `boot`  — the entry AND every chunk it imports statically: what a page pays to load the
//               plugin. 🛑 It weighed the ENTRY ALONE until 22/09/2026, against the repo's own
//               rule (the boot cost is the static closure, never the entry), and that blindness
//               hid a lazy chunk that was not lazy: the editor's `manualChunks` predicate also
//               captured its own adapter module, so the entry imported the whole Terra Draw chunk
//               statically, from its first lazy-load commit on. The gate kept reading the entry.
//   - `total` — every `.js` a page can end up downloading from the plugin's `dist/`: lazy
//               chunks included, and one language file, the heaviest of the six.
// They are equal for the ten single-file plugins; they diverge for the three that split.
//
// ⚠️ WHY BOTH, and not just the total first asked for. Budgeting only the total
// would LOSE the boot signal exactly where it matters most: `print` ships 375 KB gz but
// boots on 37, so its entry could double and still sit far under any total-based fail.
// Budgeting only the entry is the original defect. Neither number alone guards.
//
// 🛑 AND THE FIRST ESTIMATE UNDERSTATED ITS OWN GISEMENT — measured 2026-08-02.
// It named `editor` (+46 KB gz of Terra Draw) as the case. There are THREE splitters,
// and `editor` is the SMALLEST of them:
//     editor          41.7 boot → 88.1 total   (+46.4, Terra Draw)
//     realtime-layer  11.6 boot → 223.4 total  (+211.8, protobuf)
//     print           37.4 boot → 375.7 total  (+338.3, jsPDF + html2canvas)
// ≈ 596 KB gz shipped and budgeted by nothing at all, not the 45.5 the line names.
//
// ANCHORING RULE, uniform and stated so it can be re-derived rather than guessed:
// warn = ceil(measured × 1.15), fail = ceil(measured × 1.30).
// The old table had no rule — its headroom ran from +1.5 % (`offline-ui`) to +217 %
// (`addpoi`), which is how the slack-budget defect happened: `addpoi` was budgeted 200/250 against 79
// measured, so it would have had to TRIPLE to warn. A guard never seen red guards nothing.
//
// ── RE-ANCHORED on the 2026-08-06 build ───────────────────────────
//
// The line above predicted it: « Ratchet DOWN after future purges — […] not minified yet,
// so their numbers WILL drop. » They did. 6.3′ turned `minify: true` on for the 13
// packages that were calling `pluginStack` without it (it is OPT-IN, and `editor` was the
// only one of fifteen to set it), and moved `offline-ui` onto the shared stack. Measured
// across every package bundle: 817 744 → 528 622 bytes gz, i.e. **−35 %**.
//
// 🛑 Why re-anchoring is NOT optional here, and why it needs its own line in the sprint:
// minifying makes every measure DROP, so no budget can fire on it. Nothing goes red, nothing
// asks to be looked at, and the table quietly becomes as slack as the one described above.
// A budget that cannot fire is indistinguishable from no budget at all — which is the exact
// defect this table was rewritten to fix four days ago.
//
// ⚠️ Two near-false-positives retired in passing, both TIGHTER than the two called out on
// 08-02 (`measure` at 0.5 KB, `offline-ui` at 0.7): `editor` sat at 47.9 against a warn of
// 48 — **0.1 KB** — and it was never touched by 6.3′, since it was the one package already
// minified. Its margin had been eaten by the addpoi merge, not by a regression.
//
// ⚠️ `realtime-layer` boot: ceil(4.5 × 1.15) = 6 and ceil(4.5 × 1.30) = 6 collide at this
// size. `fail` is lifted to 7 by hand so the two thresholds stay distinct — a warn that is
// also a fail cannot warn.
// 🛑 **RATCHET-DOWN PASS OF 2026-08-27 — eleven budgets, and it is the SAME MECHANISM as the
// minification pass above, replayed.** The minifier target moved `es2015` → `es2022` (see
// `packages/build-config/rollup.mjs` for why the old one was a circular motive), so esbuild
// stopped rewriting `async`/`await` into generator state machines: **every bundle dropped at
// once — 20.84 KB gz over the 15 plugins plus the core, −4.9 %**.
//
// That is exactly the state this table calls indistinguishable from having no budget: nothing
// reddens, nothing asks to be looked at, and every ceiling silently becomes slack. The pass was
// therefore mechanical — `ceil(×1.15)` / `ceil(×1.30)` on the clean measure, applied ONLY where
// it tightens, never where it would loosen. Four packages were already at or under their
// conforming threshold and were left alone.
//
// ⚠️ **And the measurement had to be taken on a PURGED `dist/`.** The first run of this pass
// read three copies of the jsPDF chunk, two of terra-draw and three of gtfs-rt — hashed chunks
// accumulated by successive `turbo run build --force` without a purge, which the `total` budget
// dutifully added up. It reported `print` at 653 KB against 324 and looked exactly like a
// regression. `node scripts/purge-dist.cjs` first, then the build, then the measure.
const PLUGIN_DEFAULT_GZ_KB = { boot: { warn: 40, fail: 60 }, total: { warn: 40, fail: 60 } };
const PLUGIN_BUDGETS_GZ_KB = {
    // print — entry holds the print logic only; jsPDF (+ optional html2canvas/dompurify)
    // ships in lazy chunks loaded on first PDF export. The boot budget keeps guarding the
    // re-inline regression; the total budget is what finally counts the 338 KB gz of chunks.
    print: { boot: { warn: 19, fail: 21 }, total: { warn: 286, fail: 323 } }, // 17.4 / 248.7
    // realtime-layer — protobuf decoding split into lazy chunks. Its old 100/130 budget sat
    // on an 11.6 KB entry: it could not fire either, for the same reason as addpoi.
    // Boot 5/6. It stood at 6/7 for two days, while the host runtime shipped as ONE file: the
    // live-region announcer — used by a single lazy chunk — rode in the shared chunk the entry
    // imports. The host runtime now ships one file per module and the announcer has a chunk
    // of its own: 6.5 → 5.9 KB gz at boot.
    // Then the two pushed transports (server-sent events, WebSocket) left for a chunk of their
    // own: 5.9 → 5.7. Then the polling transport, the updater and the JSON decoder left too, each
    // for its own, when the limits on a feed had to fit. The warning stays raised; what is left at
    // boot is the following of the layers, the validation and the stale tracking.
    "realtime-layer": { boot: { warn: 5, fail: 6 }, total: { warn: 41, fail: 46 } }, // 5.7 / 38.5
    // editor — Terra Draw in a lazy chunk (manualChunks), loaded on first drawing tool.
    // ⚠️ Was 48/55 against 47.9 measured — 0.1 KB from crying wolf, the tightest of the table.
    // A purge removed 337 LOC of dead read surface from `field-renderer`, which `editor`
    // is now the only package to inline — 47.9 → 47.0 boot, 94.3 → 93.4 total.
    // 🛑 22/09/2026 — the boot became the static closure, and the "lazy" chunk was not: the
    // entry imported it statically, 97.8 KB gz paid at load. The predicate fixed, the boot is
    // the entry plus its own shared chunk; the adapter moved from the vendor chunk into it,
    // hence the +1.5 KB, which was paid before too — inside the chunk. Budget NOT re-anchored:
    // the bound was set for the entry the page really pays, and it still holds.
    editor: { boot: { warn: 54, fail: 61 }, total: { warn: 108, fail: 122 } }, // 52.5 / 98.5
    // cog — geotiff.js. Minified at 6.3′: 161.8 → 99.7 KB gz.
    cog: { boot: { warn: 114, fail: 129 }, total: { warn: 114, fail: 129 } }, // 99.13
    // offline-ui (renamed from `storage` on 26/07/2026 — this key drifted for a
    // few hours and the plugin silently fell back to PLUGIN_DEFAULT_GZ_KB, see
    // assertBudgetKeysAlive() below): UI only since S14 Phase B — the offline engine
    // (IndexedDB / cache / download / sync) moved in-core (dynamic import(), out of this
    // budget). ⚠️ It was measured at 73.3 against a warn of 74 — 0.7 KB from crying wolf.
    // ⚠️ It was the LAST package on a hand-rolled rollup stack — no shared `pluginStack`, so
    // no `minify` flag to turn on. Moved onto the stack at 6.3′: 79.4 → 31.5 KB gz, −59 %.
    // Re-anchored again when `field-renderer` left its dependency list — the
    // responsive modal that came with the import went with it — 31.5 → 28.7.
    // 🛑 RE-ANCHORED UPWARD on 2026-09-27, 28.7 → 34.1, and the growth is FEATURES: corridor
    // selection, the pre-flight block, the sync band, the fetch-back into the download, the
    // write-session line. The warn had been lit on every run since 33.5 — a warn that always
    // fires cannot flag the next real rise, which is the defect this table exists to prevent.
    // Before re-anchoring, the bundle was decomposed through its sourcemap (remove a module,
    // re-gzip, read the gap). The only dead weight was one dictionary key the core shadows.
    // What was left is the six i18n dictionaries, 9.0 KB gz: since 2026-12-28 each language is a
    // file of its own, of which a page downloads one (`GeoLeaf.I18n.registerLang`).
    // 🛑 RE-ANCHORED UPWARD on 2026-10-06, 34.1 → 40.2, by decision. The growth since the last
    // anchor is features again — the quarantine block, the log export, the update banner, the
    // write-session line — and it had brought the bundle to 39.8, 0.2 KB from the warn. What
    // crossed it is 0.4 KB of labels: the cache window and the export panel wrote some forty
    // texts as literals, most of them in English, and they now go through the catalogue in six
    // languages, twelve keys being new. Decomposed through the sourcemap the same day (remove
    // a class of modules, re-gzip, read the gap): the window 18.8 KB gz, 23.0 with its style
    // sheets, the six dictionaries 12.9. Taking the window out of the boot stays a platform
    // matter, for the reason written above.
    "offline-ui": { boot: { warn: 47, fail: 53 }, total: { warn: 47, fail: 53 } }, // 40.2
    // measure — Turf. ⚠️ Was measured at 44.5 against a warn of 45: 0.5 KB from firing, on
    // no regression at all. Re-anchored like the rest.
    measure: { boot: { warn: 25, fail: 28 }, total: { warn: 25, fail: 28 } }, // 21.5
    "file-import": { boot: { warn: 20, fail: 23 }, total: { warn: 20, fail: 23 } }, // 20.1
    flatgeobuf: { boot: { warn: 15, fail: 17 }, total: { warn: 15, fail: 17 } }, // 12.48
    // geocoding: zero npm deps (native fetch) + a small copied pill-search/CSS.
    // Fail raised 8 → 8.5 on 05/12/2026, by decision: the ARIA 1.2 combobox and the count of
    // results said in the control's status line took it from 7.9 to 8.17 (the shared announcer
    // was measured at 8.6 and left out). The warn stays lit.
    // Fail raised 8.5 → 8.6 on 12/12/2026, by decision: the pill declares how far it reaches
    // into the top row (`--gl-map-search-reach`), which keeps the core's centred theme bar off
    // it from 1440 px. Measured 8.491 before, 8.502 after — nine bytes of margin, and no form
    // of the declaration fitted in them.
    geocoding: { boot: { warn: 7, fail: 8.6 }, total: { warn: 7, fail: 8.6 } }, // 8.50
    // table: zero npm deps — renderer + selection + export + the in-house OOXML (.xlsx)
    // writer inlined (rollup inlineDynamicImports).
    // Total fail raised 20 → 21 on 19/12/2026, by decision: the panel moved to `host-runtime`
    // came back with the keyboard, the focus, one panel at a time and a measured height. Total
    // ~19.1 before, 20.23 after; trimming the code gave back a few bytes. The warn stays lit.
    // Boot fail raised 20 → 21 and total fail 21 → 23 on 27/12/2026, by decision: the pin that puts
    // the panel under the map instead of over it, about 1 KB. Measured 20.3 and 22.1. Both warns
    // stay where they were, lit.
    table: { boot: { warn: 18, fail: 21 }, total: { warn: 18, fail: 23 } }, // 20.3 / 22.1
    // taxonomy + feature-info reclassified into @geoleaf/core (SR0) — no longer standalone
    // plugin bundles; their weight is counted in the core boot closure (`npm run size`).
    // connector — 🛑 RE-ANCHORED UPWARD on 2026-09-27, 8.56 → 11.06 (+29 %), and every byte of
    // the growth is session work: the security audit's hardening, renewal that survives a
    // transient outage, queue resumption scoped to its session, the host token reaching the
    // worker and the tiles, the session reader. Decomposed through the sourcemap first: no dead
    // i18n key (non-French dictionaries 0.84 KB), the only lever is the inline CSS strings,
    // which esbuild leaves verbatim — 0.19 KB gz through postcss, at the price of adopting the
    // sheet at boot instead of when the sign-in modal first opens. Not taken. Nor the shared
    // `createFocusTrap`: it is five times the size of the local trap, so it would grow this.
    // 🛑 RE-ANCHORED AGAIN on 2026-11-30, 11.06 → 17.2, as decided beforehand. 14.9 of it was
    // there before: the `"pair"` contract and the mounted form (1.5.0) had spent the margin and
    // lit the warning. The 2.3 KB since are the 1.6.0 — a refresh token presented once (its
    // mark in one transaction, the probe, what ends a session and why), a clean second
    // `configure()`, a tab kept aside of the others' session, refusals read by the host.
    // Decomposed through the sourcemap (gz, each alone): the session (`pair-session`,
    // `token-store`, `token-db`, `auth-pair-client`, `auth-client`, `session-aside`) 7.0, the form
    // and the button with their sheet 6.2, `config` 1.6, the six dictionaries 3.0 — no dead key.
    // Nothing to defer: all of it decides what a page may send before its first request, except
    // the form, whose deferral would put a network round trip before a sign-in window.
    // 🛑 RE-ANCHORED A THIRD TIME on 2026-12-08, 23 → 27, as decided with the editor: the 1.7.0
    // sign-in in two steps took it from 21.3 to 23.8, past the failure line. Decomposed (gz, each
    // alone): the window's second step 1.4, reading the challenge and the second call 0.7, the
    // windowless `signIn()` / `confirmSecondFactor()` 0.7, eight keys in six dictionaries 0.75 —
    // no dead key. Deferring the step was weighed and declined: it would split this single-file
    // package into chunks, and put a network round trip between the password and the code.
    connector: { boot: { warn: 25, fail: 27 }, total: { warn: 25, fail: 27 } }, // 23.8
    // websocket: the page loads the entry alone, `native-ws` in it. Socket.IO and MQTT are two
    // libraries in two files of their own, fetched by the map that names one of them: no map pays
    // for both, and the total adds them. Decided on 2027-01-01 with the two transports.
    websocket: { boot: { warn: 5, fail: 6 }, total: { warn: 130, fail: 140 } }, // 5.3 / 127
    // routing / navigation — the navigation module's two halves, `lazyChunks: false`,
    // hence boot = total. Measured 2026-08-21 at the first pass: 1.56 and 1.49 KB gz.
    //
    // 🛑 THESE BUDGETS SIT ON SHELLS AND THEY REDDEN AS SOON AS CODE ARRIVES — that is
    // what happened, and it is the mechanism working, not a defect. `routing` was
    // anchored at 2/3 on the first measurement (1.56 KB gz, a shell); the two adapters
    // took it to 3.59 and the ratchet bit on the next pass. RE-measured then
    // RE-anchored, never inflated in advance: the ~20/28 target the spec sheet
    // announced is an order of magnitude to replace, and writing it here would have
    // set a ceiling 13× above the real — i.e. no ceiling.
    // ⚠️ `fail` raised 5 → 6 by hand: at 3.59 KB, ceil(×1.15) and ceil(×1.30) both
    // render 5. THIRD collision of that rule in this table — `realtime-layer`,
    // `navigation`, and this one: below about 7 KB, the 15 % gap between the two
    // thresholds is smaller than the rounding that produces them.
    // ⚠️ A budget is not re-anchored at every growth, otherwise the ratchet no longer
    // ratchets: it follows. It re-anchors when it BITES. Twice so far, and the trace
    // of both is what makes the third readable: 1.56 (shell) → 3.59 (the two
    // adapters) → 8.10 (the panel, the controller, the step list, the POI entry point
    // and geolocation).
    // ⚠️ This time `ceil(×1.15)` and `ceil(×1.30)` render 10 and 11: above about 7 KB
    // the rounding rule stops colliding, which it did on the three previous entries.
    //
    // 🛑 **RE-ANCHORED 8.10 → 11.05 on 2026-08-23** — the input path came in: field,
    // typed-coordinates reader, "click on the map" mode, optional seam to geocoding.
    // The ratchet BIT to make it happen, like the three previous times on this
    // package.
    //
    // ⚠️ None of these four pieces is lazy, and that is no oversight: they are what
    // makes the panel usable, so they load exactly when it does. An asynchronous jump
    // between a panel opening and its field appearing would save nothing and add a
    // waiting state to explain.
    //
    // `ceil(×1.15)` and `ceil(×1.30)` render 13 and 15: above the ~7 KB where the
    // rounding rule collides, hence no manual raise.
    //
    // 🛑 **RE-ANCHORED 11.05 → 17.2 on 2026-12-02, decided by Mattieu** — the four dictionaries
    // es, de, it, pt (the plugin spoke French under those languages). Loaded with the entry until
    // 2026-12-28: the boot now waits for the one language it displays. The
    // ratchet bit; `ceil(×1.15)` and `ceil(×1.30)` render 20 and 23.
    //
    // 🛑 **CEILING RAISED 23 → 24 on 2026-12-22, decided by Mattieu.** The plugin sat 43 bytes
    // under 23 KB; the readability floor of the fit after a route (a route in view but a few
    // pixels long is fitted too) costs about 70 more in its shortest form. The warning stays at
    // 20 and has been showing since: the plugin is saturated, and the next addition is a
    // question to ask again, not a number to move.
    //
    // 🛑 **TOTAL RAISED 24 → 28 on 2027-01-01, decided by Mattieu**, for the GPX file of an itinerary
    // and of a circuit. The boot ceiling stays at 24: the writer is fetched at the first export, and
    // the total adds up every chunk, so loading on demand could not make the room by itself.
    routing: { boot: { warn: 20, fail: 24 }, total: { warn: 26, fail: 28 } }, // 20.7 / 27.1
    // isochrone — no npm dependency. The entry holds the Valhalla adapter, the stack and the
    // window; the IGN adapter and each language are chunks of their own. Anchored on its first
    // measure, 13.9, on a purged `dist/`; until this key existed it was weighed against the default 40/60, where it could
    // not have fired before quadrupling.
    isochrone: { boot: { warn: 16, fail: 19 }, total: { warn: 16, fail: 19 } }, // 14.7
    // studio — `lazyChunks: true`, and the split IS the plugin's weight contract: the entry
    // holds the toolbar button and the namespace, the application (window, editing model,
    // storage, stylesheet, dictionaries) is fetched on the first opening. `boot` guards that
    // contract — a static import of the application on the entry's side multiplies it by ten.
    // ⚠️ boot `fail` raised 2 → 3 by hand: at 1.0 KB the ×1.15 and ×1.30 rules collide. The entry
    // is a facade over a hashed chunk (see checkEntryReimported), which the boot walk counts.
    // ⚠️ `total` was a SHELL at its first measure (12.1), and it bit when the editing tabs arrived.
    // 🛑 **RE-ANCHORED 12.1 → 44.9 on 2026-12-08, decided by Mattieu** — the parameter forms: the
    // application chunk takes six field components of `@geoleaf/field-renderer` with the library's
    // form sheets and dictionaries (11 → 28.2), and the settings descriptor is a chunk of its own
    // (15.4), fetched when the first form opens. Six components named, not the whole catalogue:
    // the other eighteen weighed 8 KB more and are never drawn. `boot` unchanged.
    // 🛑 **RE-ANCHORED 44.9 → 62.2 on 2026-12-08, decided by Mattieu** — the data of a profile:
    // file import and the inspector, remote sources with their connection test, the basemap
    // wizard and its GetCapabilities reader (11.7 KB of code), and their labels in two languages
    // (≈ 6.5 KB of the chunk). All of it is in the application chunk, fetched on opening; the
    // descriptor (15.4) and `boot` are unchanged.
    // 🛑 **RE-ANCHORED 62.2 → 74.2 on 2026-12-09, decided by Mattieu** — layers and styles: the
    // layer and style tabs, the categorized and graduated assistants, the multiple-styles tab, the
    // live preview on the host map and the attribute-name suggestions, with their labels in two
    // languages (application chunk 46.8 → 54.7), and the descriptor grown by the element keys
    // derived from the schemas (15.4 → 18.2). `boot` unchanged.
    // 🛑 **RE-ANCHORED 74.2 → 144.8 on 2026-12-09, decided by Mattieu** — opening, validating,
    // exporting and publishing a profile: the zip reader and writer (fflate), the bundle compiler
    // shared with the deploy script, the checks, the publication and their labels in two languages
    // (application chunk 54.7 → 76.1), and the profile schemas compiled by AJV at build time, a
    // chunk of their own fetched on the first « Validate » (49.2). Descriptor and `boot` unchanged.
    // Decided at 168 and 190, one above `ceil(×1.15)` and `ceil(×1.30)` (167 and 189).
    studio: { boot: { warn: 2, fail: 3 }, total: { warn: 168, fail: 190 } }, // 1.3 / 144.8
    // ⚠️ `navigation` re-anchored 1.49 → 6.90 on 2026-08-21, and it BIT to make it
    // happen: the guidance engine landed there (projection, progression, hysteresis,
    // state machine), the three platform adapters, the maneuver UI and the camera —
    // plus `@turf/nearest-point-on-line` and `@turf/bearing`, which enter the entry
    // because projection is guidance's first move.
    //
    // 🛑 **Making it lazy INSIDE the package would be machinery without gain.** This
    // plugin is ALREADY `registerLazy`: its bundle is only fetched when the user
    // requests guidance — i.e. exactly when the engine is needed. A second
    // asynchronous jump would save nothing and add a waiting state to explain.
    //
    // ⚠️ This time `ceil(×1.15)` and `ceil(×1.30)` render 8 and 9: at 6.9 KB we are
    // just under the ~7 KB threshold where the rounding rule stops colliding — the
    // two values differ, so NO manual raise is needed here, for the first time in
    // this table on this package.
    //
    // 🛑 **RE-ANCHORED 6.90 → 9.03 on 2026-08-22, and the reason is worth more than
    // the number.** The line above says "the maneuver UI and the camera" among what
    // landed: they were NOT in. Nothing imported `ui/`, so tree-shaking removed them
    // whole — 6.90 KB measured a plugin unable to draw. Wiring the interface from
    // `startSession` brought the three files in, plus `engine/maneuver.ts`:
    // +2.13 KB gz.
    //
    // ⚠️ **The gate was thus GREEN partly BECAUSE the feature was missing.** A budget
    // measures what the bundle contains; it cannot know what it should contain, and
    // an involuntary removal reads there exactly like a successful optimization. The
    // exact counterpart of the E2E oracle that only queried the API: two green
    // instruments on the same hole, each blind on its side.
    //
    // ⚠️ `ceil(×1.15)` and `ceil(×1.30)` render 11 and 12 — well above the ~7 KB
    // where the rounding rule collides, hence no manual raise.
    //
    // 🛑 **RE-ANCHORED 9.03 → 12.36 on 2026-08-27 — and it is the SAME LESSON AS THE
    // LINE ABOVE, on the same package, five days later.** The 9.03 entry says the
    // maneuver UI and the camera "were NOT in", because nothing imported `ui/` and
    // tree-shaking removed them whole. Exactly that had ALSO happened to
    // `platform/wake-lock.ts` and `platform/voice.ts`: no production file imported
    // either, so both were shaken out, and 9.03 measured a plugin that could not keep
    // the screen awake and could not speak — while `keepScreenAwake: true` and
    // `voiceEnabled: true` sat in two profiles claiming otherwise.
    //
    // What the +3.33 KB gz actually buys: the two adapters themselves, the
    // announcement policy (`ui/announcer.ts`), the driver's arrow, the immersive seam,
    // and the manoeuvre icon masks — which had no `mask-image` at all, so the banner
    // painted a solid square.
    //
    // ⚠️ **So the warning written five days ago is now a MEASUREMENT, not a
    // hypothesis**: "the gate was GREEN partly BECAUSE the feature was missing". It
    // has been true twice on this package, and neither time could the budget see it —
    // a budget measures what a bundle CONTAINS and cannot know what it should. The
    // only instrument that found either one was counting importers.
    //
    // ⚠️ `ceil(×1.15)` and `ceil(×1.30)` render 15 and 17.
    //
    // 🛑 **RATCHETED DOWN 12.36 → 11.41 the same day, and this direction is NOT optional
    // either.** The 12.36 above was measured with 0.95 KB gz of DEAD stylesheet inside it:
    // `@geoleaf/host-runtime` injected its tooltip, modal-shell and confirm-dialog sheets at
    // module scope — a side effect rollup cannot remove — so nine plugin bundles carried
    // stylesheets whose JS had been shaken away. Making those three `*.lazy.css` and adopting
    // them at call time removed 5.05 KB gz across the fleet.
    //
    // ⚠️ **Leaving 15/17 on an 11.41 bundle would have been the defect this table names
    // twenty lines above**: "minifying makes every measure DROP, so no budget can fire on it
    // … a budget that cannot fire is indistinguishable from no budget at all". Removing waste
    // does exactly what minifying did — every measure drops at once, nothing reddens, and the
    // ceiling silently becomes 1.5× the thing it guards. `ceil(×1.15)` and `ceil(×1.30)` on
    // the clean measure render 14 and 15.
    //
    // 📌 The other fourteen were checked against the same formula in the same pass and none
    // needed moving: they are already at, or tighter than, what it prescribes.
    //
    // 🛑 RE-ANCHORED 10.52 → 14.2 on 2026-12-02, decided by Mattieu: its four dictionaries
    // es, de, it, pt, loaded with the entry like routing's. `ceil(×1.15)`, `ceil(×1.30)`: 17, 19.
    navigation: { boot: { warn: 17, fail: 19 }, total: { warn: 17, fail: 19 } }, // 14.2
    // position-share: zero npm deps — two transports, the loop, and a ten-line haversine
    // rather than a deep import into the core (PCB-01). ⚠️ Anchored the day it landed, and it
    // had to be: the default is 40/60, so a plugin measured at 4.4 sat 13× under its own
    // threshold — the budget would have passed whatever happened to it, which is the "green if
    // forgotten" case this table exists to close.
    // Re-anchored 4.4 → 5.1 on 2026-12-02 (its four dictionaries, decided by Mattieu): the warn
    // fired. `ceil(×1.15)` and `ceil(×1.30)` render 6 and 7.
    // Re-anchored 5.1 → 7.6 on 2026-12-09, decided by Mattieu: 1.2.0 adds a position source of
    // its own (`navigator.geolocation` watch), the emitter's status and its event, and the checks
    // of five profile keys — the fail fired. `ceil(×1.15)` and `ceil(×1.30)` render 9 and 10.
    "position-share": { boot: { warn: 9, fail: 10 }, total: { warn: 9, fail: 10 } }, // 7.6
    // spatial-join: zero npm deps — the point-in-polygon engine is a uniform grid of the points
    // written in the plugin (measured against a k-d tree of the points: faster, and 1.9 KB gz
    // lighter). Anchored the day it landed, at its measure: `ceil(×1.15)` and `ceil(×1.30)`.
    "spatial-join": { boot: { warn: 5, fail: 6 }, total: { warn: 5, fail: 6 } }, // 4.3
    // elevation-profile: zero npm deps — the tiles are decoded by the browser, the curve is plain
    // SVG. Both anchored at their measure the day its panel landed. The page loads the button alone:
    // `ceil(×1.15)` and `ceil(×1.30)` of 1.8 both render 3, so the fail is one step above. The total
    // counts what is fetched on first use: the computation, the panel and its six dictionaries —
    // and, since it warns, the profiles an offline preparation keeps.
    // Total fail raised 25 → 27 on 27/12/2026, by decision: the same pin as the table's. The warn
    // stays lit.
    "elevation-profile": { boot: { warn: 3, fail: 4 }, total: { warn: 22, fail: 27 } }, // 2.8 / 25.7
    // timeline: zero npm deps, one bundle, loaded only for a profile that dates a layer. Anchored the
    // day it landed, at its measure: `ceil(×1.15)` and `ceil(×1.30)`.
    timeline: { boot: { warn: 19, fail: 22 }, total: { warn: 19, fail: 22 } }, // 16.5
    // guided-tour: zero npm deps. The page loads the question of the first visit alone; the tour and
    // the texts of one language — a chunk per sub-tutorial — are fetched when it is taken. Anchored
    // the day its content landed: `ceil(×1.15)` and `ceil(×1.30)`, the boot fail one step above.
    "guided-tour": { boot: { warn: 3, fail: 4 }, total: { warn: 42, fail: 47 } }, // 2.2 / 35.9
};
// Plugins to scan — derived from package.json#workspaces, not typed
// out. The BUDGETS above stay hand-written on purpose: they are data (a measured
// threshold per plugin), whereas the list of plugins is a fact about the repo that
// can be read. Deriving the path also survives ARCHI S10 moving plugins under
// `packages/plugins/`, which the previous `path.join(ROOT, "packages", ...)`
// template would not have.
const PLUGIN_BUNDLES = require("./lib/packages.cjs")
    .plugins()
    .map((p) => ({
        name: p.pluginName,
        file: path.join(p.absDir, "dist", p.bundleFile),
    }));

// ── Default minimal logger (overridable by the caller) ──
const C = {
    reset: "\x1b[0m",
    green: "\x1b[32m",
    red: "\x1b[31m",
    yellow: "\x1b[33m",
    cyan: "\x1b[36m",
};
const defaultLog = {
    ok: (m) => console.log(`${C.green}✓${C.reset}  ${m}`),
    err: (m) => console.error(`${C.red}✗${C.reset}  ${m}`),
    info: (m) => console.log(`${C.cyan}ℹ${C.reset}  ${m}`),
    warn: (m) => console.log(`${C.yellow}⚠${C.reset}  ${m}`),
    section: (m) => console.log(`\n${C.cyan}── ${m} ──${C.reset}\n`),
};

/** Gzipped size of a file, in KB. Returns null if the file is missing. */
function gzipKB(filePath) {
    if (!fs.existsSync(filePath)) return null;
    return zlib.gzipSync(fs.readFileSync(filePath), { level: 9 }).length / 1024;
}

/** Raw size of a file, in KB. Returns null if the file is missing. */
function rawKB(filePath) {
    if (!fs.existsSync(filePath)) return null;
    return fs.statSync(filePath).size / 1024;
}

const fmt = (kb) => (kb == null ? "—" : `${kb.toFixed(1)} KB`);

/**
 * Extracts the STATIC import specifiers of a module's source.
 * Matches `… from "x"` (import/export-from) and side-effect `import "x"`.
 * Excludes dynamic `import("x")` (no `from`, and `import(` ≠ `import"`).
 * @param {string} code
 * @returns {string[]} unique specifiers
 */
function staticImportSpecifiers(code) {
    const specs = new Set();
    let m;
    const fromRe = /(?<![\w$.])from\s*["']([^"']+)["']/g;
    while ((m = fromRe.exec(code))) specs.add(m[1]);
    const sideRe = /(?<![\w$.])import\s*["']([^"']+)["']/g;
    while ((m = sideRe.exec(code))) specs.add(m[1]);
    return [...specs];
}

/**
 * Measures the REAL eager boot payload of a minified entry: the entry plus the
 * transitive closure of the chunks it imports STATICALLY, staying inside `distDir`.
 * Dynamic `import()` edges are not followed. Generalized from the default full
 * bundle to any preset output (S0) — `measureEagerBoot()` is the thin wrapper.
 * `chunkFiles` (added S4) is the chunk list the walk already computed — it used to be
 * thrown away and only its `.size` returned. `listEagerSources()` needs it to recover the
 * SOURCE paths behind the minified chunks, which is the only way to prove a capability is
 * really absent from a bundle rather than merely absent from its module registry.
 *
 * @param {string} entryFile path to the minified entry bundle
 * @param {string} distDir   dir the static closure must stay within
 * @returns {{ gz: number, raw: number, chunks: number, chunkFiles: string[] } | null} null if entry missing
 */
function measureEagerBootAt(entryFile, distDir) {
    if (!fs.existsSync(entryFile)) return null;
    const distRoot = path.resolve(distDir);
    const entry = path.resolve(entryFile);
    const visited = new Set();
    const chunks = new Set();
    const queue = [entry];
    while (queue.length) {
        const f = queue.pop();
        if (visited.has(f)) continue;
        visited.add(f);
        if (!fs.existsSync(f)) continue;
        const code = fs.readFileSync(f, "utf8");
        for (const spec of staticImportSpecifiers(code)) {
            if (!spec.startsWith(".")) continue; // skip bare/external (e.g. maplibre-gl)
            const resolved = path.resolve(path.dirname(f), spec);
            if (!resolved.startsWith(distRoot)) continue; // stay inside distDir
            if (!visited.has(resolved)) {
                queue.push(resolved);
                if (resolved !== entry) chunks.add(resolved);
            }
        }
    }
    let gz = gzipKB(entry) || 0;
    let raw = rawKB(entry) || 0;
    for (const c of chunks) {
        gz += gzipKB(c) || 0;
        raw += rawKB(c) || 0;
    }
    return { gz, raw, chunks: chunks.size, chunkFiles: [...chunks] };
}

/**
 * The SOURCE files inside a bundle's eager boot closure (S4).
 *
 * Walks the same static-import closure as {@link measureEagerBootAt}, then reads each
 * artifact's `.map` and unions its `sources` array. Minified chunks say nothing about what
 * went into them; their sourcemaps say everything.
 *
 * This is the primitive behind `size:example`, and the only honest way to check the claim
 * "capability X is not in this bundle". Checking `GeoLeaf._registry` would NOT do: a
 * capability can be absent from the registry (gated off at runtime) and still be sitting in
 * the file, downloaded on every page load. That gap is precisely the phantom saving S4 had
 * to close — the removed `lazy/{legend,labels,themes}` shells produced exactly it.
 *
 * @param {string} entryFile path to the minified entry bundle
 * @param {string} distDir   dir the static closure must stay within
 * @returns {string[] | null} source paths (as recorded in the sourcemaps), or null if the
 *   entry is missing. Empty array if the build carries no sourcemaps.
 */
function listEagerSources(entryFile, distDir) {
    const boot = measureEagerBootAt(entryFile, distDir);
    if (boot == null) return null;
    const sources = new Set();
    for (const artifact of [path.resolve(entryFile), ...boot.chunkFiles]) {
        const mapFile = `${artifact}.map`;
        if (!fs.existsSync(mapFile)) continue;
        let map;
        try {
            map = JSON.parse(fs.readFileSync(mapFile, "utf8"));
        } catch (_e) {
            continue; // unreadable map — skip, never throw from a measurement
        }
        for (const s of map.sources || []) sources.add(s.replace(/\\/g, "/"));
    }
    return [...sources];
}

/**
 * The default full-bundle eager boot payload — the hard-gated CDN metric.
 * Thin wrapper over {@link measureEagerBootAt} with the fixed full entry/dist.
 * @returns {{ gz: number, raw: number, chunks: number, chunkFiles: string[] } | null} null if entry missing
 */
function measureEagerBoot() {
    return measureEagerBootAt(BUNDLE_FILE, DIST);
}

/**
 * Generalized static-import closure from an arbitrary entry, staying inside
 * `rootDir`. Returns gzipped + raw KB of the entry plus every module it imports
 * STATICALLY (dynamic `import()` not followed). Unlike {@link measureEagerBootAt}
 * it resolves missing extensions, so it works on `preserveModules` outputs whose
 * import specifiers carry no `.js`. Consumed by `golden-master.cjs`.
 * @param {string} entryFile absolute path to the entry module
 * @param {string} rootDir   absolute dir the closure must stay within
 * @returns {{ gz: number, raw: number, modules: number } | null} null if entry missing
 */
function measureStaticClosure(entryFile, rootDir) {
    if (!fs.existsSync(entryFile)) return null;
    const root = path.resolve(rootDir);
    const entry = path.resolve(entryFile);
    const visited = new Set();
    const modules = new Set();
    const queue = [entry];
    while (queue.length) {
        const f = queue.pop();
        if (visited.has(f)) continue;
        visited.add(f);
        if (!fs.existsSync(f)) continue;
        const code = fs.readFileSync(f, "utf8");
        for (const spec of staticImportSpecifiers(code)) {
            if (!spec.startsWith(".")) continue; // skip bare/external (e.g. maplibre-gl)
            let resolved = path.resolve(path.dirname(f), spec);
            if (!fs.existsSync(resolved)) {
                if (fs.existsSync(`${resolved}.js`)) resolved = `${resolved}.js`;
                else if (fs.existsSync(path.join(resolved, "index.js")))
                    resolved = path.join(resolved, "index.js");
            }
            if (!resolved.startsWith(root)) continue; // stay inside this variant's dist
            if (!visited.has(resolved)) {
                queue.push(resolved);
                if (resolved !== entry) modules.add(resolved);
            }
        }
    }
    let gz = gzipKB(entryFile) || 0;
    let raw = rawKB(entryFile) || 0;
    for (const c of modules) {
        gz += gzipKB(c) || 0;
        raw += rawKB(c) || 0;
    }
    return { gz, raw, modules: modules.size };
}

/**
 * What loading one lazy chunk costs on top of the boot: the chunk, plus every chunk of its
 * static closure that the boot closure does not already hold.
 *
 * @param {string} key - The chunk's name before its hash (`join-engine-entry`).
 * @param {{ chunkFiles: string[] }} boot - The boot closure, from {@link measureEagerBoot}.
 * @returns {{ gz: number, files: string[] } | { missing: true } | { ambiguous: string[] }}
 */
function measureLazyChunk(key, boot) {
    const re = new RegExp(`^geoleaf-${key}-[A-Za-z0-9_-]+\\.js$`);
    const found = fs.existsSync(CHUNKS_DIR)
        ? fs.readdirSync(CHUNKS_DIR).filter((f) => re.test(f))
        : [];
    if (found.length === 0) return { missing: true };
    if (found.length > 1) return { ambiguous: found };
    const chunk = path.join(CHUNKS_DIR, found[0]);
    const closure = measureEagerBootAt(chunk, DIST);
    const atBoot = new Set([
        path.resolve(BUNDLE_FILE),
        ...boot.chunkFiles.map((f) => path.resolve(f)),
    ]);
    const extra = [chunk, ...closure.chunkFiles].filter((f) => !atBoot.has(path.resolve(f)));
    const gz = extra.reduce((sum, f) => sum + (gzipKB(f) || 0), 0);
    return { gz, files: extra.map((f) => path.basename(f)) };
}

/**
 * Checks every lazy chunk budget; logs one line per chunk.
 *
 * @param {{ chunkFiles: string[] }} boot - The boot closure.
 * @param {typeof defaultLog} log - The logger.
 * @returns {boolean} False when a chunk is over its hard budget, missing, or ambiguous.
 */
function checkLazyChunks(boot, log) {
    let ok = true;
    for (const [key, budget] of Object.entries(LAZY_CHUNK_BUDGETS_GZ_KB)) {
        const m = measureLazyChunk(key, boot);
        if ("missing" in m) {
            log.err(
                `Lazy chunk "${key}": no geoleaf-${key}-*.js in dist/chunks — renamed? Update LAZY_CHUNK_BUDGETS_GZ_KB.`
            );
            ok = false;
        } else if ("ambiguous" in m) {
            log.err(
                `Lazy chunk "${key}": ${m.ambiguous.length} candidates (${m.ambiguous.join(", ")}) — stale build output; clean-rebuild the core.`
            );
            ok = false;
        } else if (m.gz > budget.fail) {
            log.err(
                `Lazy chunk "${key}": ${m.gz.toFixed(1)} KB gz > ${budget.fail} KB gz on first load (${m.files.join(", ")}).`
            );
            ok = false;
        } else if (m.gz > budget.warn) {
            log.warn(
                `Lazy chunk "${key}": ${m.gz.toFixed(1)} KB gz > ${budget.warn} KB gz (warn) — review recent additions.`
            );
        } else {
            log.ok(`Lazy chunk "${key}": ${m.gz.toFixed(1)} / ${budget.fail} KB gz on first load.`);
        }
    }
    return ok;
}

/**
 * Gzipped + raw size of the core sourcemaps (entry map + all dist/chunks/*.map).
 * @returns {{ gz: number, raw: number, files: number } | null} null if no map found.
 */
function measureSourcemaps() {
    let gz = 0;
    let raw = 0;
    let files = 0;
    const add = (filePath) => {
        const g = gzipKB(filePath);
        if (g == null) return;
        gz += g;
        raw += rawKB(filePath);
        files += 1;
    };
    add(BUNDLE_MAP);
    if (fs.existsSync(CHUNKS_DIR)) {
        for (const name of fs.readdirSync(CHUNKS_DIR)) {
            if (name.endsWith(".map")) add(path.join(CHUNKS_DIR, name));
        }
    }
    return files === 0 ? null : { gz, raw, files };
}

/**
 * Checks the CDN bundle against the budget policy.
 * Hard gate = the eager boot payload (entry + statically-imported chunks).
 * @param {{ log?: typeof defaultLog }} [opts]
 * @returns {boolean} true if no hard budget is breached (build may proceed)
 */
function checkBundleSize(opts = {}) {
    const log = opts.log || defaultLog;
    log.section("📦 Budget bundle (@geoleaf/core)");

    const boot = measureEagerBoot();
    if (boot == null) {
        log.warn(
            `No built bundle found at ${path.relative(ROOT, BUNDLE_FILE)} — run a build first. Skipping budget check.`
        );
        return true;
    }

    const entryGz = gzipKB(BUNDLE_FILE);
    const entryRaw = rawKB(BUNDLE_FILE);
    const granularGz = gzipKB(GRANULAR_ENTRY);

    // The REAL boot cost: entry + the chunks it imports statically (the browser
    // loads them synchronously at boot). This is the hard-gated metric.
    log.info(
        `Boot payload (entry + ${boot.chunks} static chunks) : ${fmt(boot.gz)} gz / ${fmt(boot.raw)} raw — REAL load-time cost`
    );
    log.info(
        `            budget: warn > ${BOOT_WARN_GZ_KB} KB gz, fail > ${BOOT_FAIL_GZ_KB} KB gz`
    );
    log.info(
        `Entry only  geoleaf.esm.js : ${fmt(entryGz)} gz / ${fmt(entryRaw)} raw (informational, NOT a budget — the budget is the boot payload above)`
    );
    log.info(
        `Granular entry (bundlers, info only) : ${fmt(granularGz)} gz — dynamic import() chunks load on demand`
    );
    log.info("MapLibre GL JS — external peer dependency, out of bundle.");

    let ok = true;
    if (boot.gz > BOOT_FAIL_GZ_KB) {
        log.err(
            `Boot payload budget exceeded: ${boot.gz.toFixed(1)} KB gz > ${BOOT_FAIL_GZ_KB} KB gz. A heavy import likely leaked into the eager path (entry or a statically-imported chunk).`
        );
        ok = false;
    } else if (boot.gz > BOOT_WARN_GZ_KB) {
        log.warn(
            `Boot payload ${boot.gz.toFixed(1)} KB gz > ${BOOT_WARN_GZ_KB} KB gz soft threshold — review recent additions.`
        );
    } else {
        log.ok(`Boot payload within budget (${boot.gz.toFixed(1)} / ${BOOT_FAIL_GZ_KB} KB gz).`);
    }
    if (!checkLazyChunks(boot, log)) ok = false;
    // Sourcemaps — tracked, soft-warn only. EMITTED, not shipped: see the file header.
    const maps = measureSourcemaps();
    if (maps == null) {
        log.info("Sourcemaps : none found (build without sourcemap, or pre-build) — skipping.");
    } else {
        log.info(
            `Sourcemaps (.map, ${maps.files} files) : ${fmt(maps.gz)} gz / ${fmt(maps.raw)} raw — build output, NOT in the npm tarball (JS maps excluded by files[])`
        );
        log.info(
            `            budget: warn > ${SOURCEMAP_WARN_GZ_KB} KB gz (soft — never fails the build)`
        );
        if (maps.gz > SOURCEMAP_WARN_GZ_KB) {
            log.warn(
                `Sourcemaps ${maps.gz.toFixed(1)} KB gz > ${SOURCEMAP_WARN_GZ_KB} KB gz soft threshold — check the sourcemap config (a regression may have inflated them).`
            );
        } else {
            log.ok(
                `Sourcemaps within soft budget (${maps.gz.toFixed(1)} / ${SOURCEMAP_WARN_GZ_KB} KB gz).`
            );
        }
    }

    return ok;
}

/**
 * Every key of `PLUGIN_BUDGETS_GZ_KB` must name a plugin that still exists in the
 * registry. Same doctrine as `test-scope.cjs`'s `assertExclusionKeysAlive()`: a
 * dead key is always an error (a plugin was renamed or removed and the override
 * wasn't re-keyed), whereas a plugin ABSENT from this table is the normal case —
 * it just falls back to `PLUGIN_DEFAULT_GZ_KB`.
 *
 * This is exactly the failure that let `offline-ui` (renamed from `storage`)
 * fall off its real 74/86 KB budget onto the default 40/60 KB one —
 * silently, because a stale object key is not a syntax error. `fail: 60` then
 * looked like "a heavy import leaked in" when nothing had leaked at all.
 *
 * @returns {void}
 */
function assertBudgetKeysAlive() {
    const alive = new Set(PLUGIN_BUNDLES.map((p) => p.name));
    const dead = Object.keys(PLUGIN_BUDGETS_GZ_KB).filter((name) => !alive.has(name));
    if (dead.length) {
        throw new Error(
            `check-bundle-size.cjs: PLUGIN_BUDGETS_GZ_KB names a plugin that no longer exists — ` +
                `it no longer overrides anything, and the plugin it meant has silently fallen back to ` +
                `PLUGIN_DEFAULT_GZ_KB.\n` +
                dead.map((name) => `  - "${name}"`).join("\n") +
                `\nKnown plugins: ${PLUGIN_BUNDLES.map((p) => p.name).join(", ")}\n` +
                `Re-key the entry on the plugin's current name, or remove it if the override no longer applies.`
        );
    }
}

/** The chunk of one language, as `@geoleaf/build-config` names it. */
const LANG_CHUNK = /\.lang-([a-z]{2})-[\w-]+\.js$/;

/**
 * Every `.js` file a plugin ships, gzipped, in KB — entry included, lazy chunks included.
 *
 * This is the half first missing: the gate weighed `dist/<entry>.js` and nothing else,
 * so anything rollup moved into a `manualChunks` split left the budget WITHOUT A DECISION.
 * `.map` files are deliberately excluded — sourcemaps ship to npm but are never fetched by
 * a running page, and the core half of this script tracks them under their own soft budget.
 *
 * ⚠️ **One language counts, the heaviest.** A plugin ships its texts in `lang-<code>` chunks and a
 * page downloads those of one language: adding the six up would weigh a page nobody loads. No
 * language escapes the budget for it — each of them weighs at most what is counted. Most plugins
 * have one chunk per language, `guided-tour` has one per sub-tutorial: all of a language count.
 *
 * @param {string} distDir absolute path to the plugin's `dist/`
 * @returns {{ total: number, files: {name: string, gz: number}[] } | null} null if unbuilt
 */
function pluginDistWeight(distDir) {
    if (!fs.existsSync(distDir)) return null;
    const files = fs
        .readdirSync(distDir)
        .filter((f) => f.endsWith(".js"))
        .map((f) => ({ name: f, gz: gzipKB(path.join(distDir, f)) }))
        .filter((f) => f.gz != null)
        .sort((a, b) => b.gz - a.gz);
    if (!files.length) return null;
    const languages = new Map();
    let code = 0;
    for (const { name, gz } of files) {
        const language = LANG_CHUNK.exec(name)?.[1];
        if (language) languages.set(language, (languages.get(language) ?? 0) + gz);
        else code += gz;
    }
    return { total: code + Math.max(0, ...languages.values()), files };
}

/**
 * Verdict of one measurement against one { warn, fail } pair.
 * @returns {"fail"|"warn"|"ok"}
 */
function budgetVerdict(gz, budget) {
    if (gz > budget.fail) return "fail";
    if (gz > budget.warn) return "warn";
    return "ok";
}

/**
 * Marker classes of the stylesheets `@geoleaf/host-runtime` ships, and the seam that owns each.
 *
 * 🛑 **The oracle, and why it works on a MINIFIED bundle.** Each of these classes is written
 * twice when the seam is really used — once in the stylesheet, once by the JS that sets
 * `className`. Class names survive minification (they are strings the DOM must match), so the
 * COUNT separates the two states without needing a symbol table: **exactly one occurrence means
 * the stylesheet is there and its code is not** — an orphan.
 *
 * ## Why this check lives here and not with the dead-CSS gate
 *
 * `verify-purgecss` compares SOURCE stylesheets to SOURCE class names, and by that measure these
 * sheets are alive: `editor` uses all three. The waste is invisible from source because it is a
 * property of the BUNDLE — of which packages inlined a side effect they never call. This gate is
 * the one that already opens every built bundle, and it runs after the build; purgecss runs
 * before it.
 */
const HOST_RUNTIME_SHEETS = [
    { cls: "gl-form-modal-panel", sheet: "modal-shell", seam: "createModalShell" },
    { cls: "gl-form-modal-confirm", sheet: "confirm-dialog", seam: "confirmDialog" },
];

/**
 * Fails when a bundle carries a host-runtime stylesheet whose code was tree-shaken away.
 *
 * ## What this catches, measured
 *
 * On 2026-08-27, nine plugin bundles carried 5.05 KB gz of stylesheet for dialogs that were not
 * in them, adopted into `document.adoptedStyleSheets` on every page load. The cause was a
 * module-scope `import "../css/x.css"` in the seam: the build turns that into an unconditional
 * adoption, which is a side effect rollup cannot remove — so the JS went and the CSS stayed.
 *
 * ⚠️ **A unit test cannot replace this.** Under vitest the CSS injector never runs, so putting
 * the module-scope import back passes every suite in the repository — verified by mutation. The
 * defect only exists in the rollup output, so only the rollup output can testify.
 *
 * The remedy, if this ever reddens: name the sheet `*.lazy.css` (which makes
 * `csp-style-inject.mjs` emit no injection at all) and adopt it inside the function that builds
 * the DOM, through `adoptStylesheet(css, key)`. Renaming the import form alone is NOT enough —
 * `rollup-plugin-postcss` emits `export default <css>` either way and appends the injector all
 * the same.
 *
 * ⚠️ **The count runs over the plugin's WHOLE output — every `.js` of its entry's directory, the
 * corpus of the TOTAL budget — not over the entry alone.** It read the entry alone until
 * 23/09/2026: when the editor's entry became a facade that re-exports a static chunk, the check
 * read 261 bytes holding none of the plugin's code, and could no longer redden for that plugin.
 * Counting over the whole output also keeps a seam whose stylesheet and code land in different
 * chunks from reading as an orphan.
 *
 * @param {string} name - The plugin's name, for the message.
 * @param {string} file - Path to its built entry; every `.js` file of its directory is read.
 * @param {typeof defaultLog} log - Where to report.
 * @returns {boolean} true when no orphaned stylesheet is present.
 */
function checkOrphanStylesheets(name, file, log) {
    const dir = path.dirname(file);
    let src;
    try {
        src = fs
            .readdirSync(dir)
            .filter((f) => f.endsWith(".js"))
            .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
            .join("\n");
    } catch {
        return true;
    }
    const orphans = HOST_RUNTIME_SHEETS.filter(
        ({ cls }) => (src.match(new RegExp(cls, "g")) || []).length === 1
    );
    for (const { sheet, seam } of orphans) {
        log.err(
            `${name}: la feuille \`${sheet}\` de host-runtime est dans la sortie du greffon, mais \`${seam}\` n'y est pas — ` +
                `une feuille adoptée au chargement pour un composant absent. Voir checkOrphanStylesheets.`
        );
    }
    return orphans.length === 0;
}

/**
 * Fails when a plugin's output carries a module TWICE: once on its own, and once more inside
 * the built file of a library the plugin also bundles.
 *
 * ## What this catches, measured
 *
 * A workspace library that inlines its own dependencies ships them inside its built file. A
 * plugin that bundles that file AND imports one of those dependencies directly gets two copies
 * — two module scopes for code written as one (a deduplicating `Set`, a registry, a stylesheet
 * adopted "once" per key), and its bytes paid twice. The editor carried the dialog module of
 * `@geoleaf/host-runtime` that way, through the built `@geoleaf/field-renderer`: 5.4 KB of its
 * entry chunk. The remedy is `fromSource` in the plugin's rollup config
 * (`packages/build-config/rollup.mjs`), which takes the library from its sources.
 *
 * ## The oracle
 *
 * The sourcemaps, as in {@link listEagerSources}: a minified chunk says nothing of what went
 * into it. A source of the plugin's maps that is itself a built file — a `.js` with a map
 * beside it — is opened in turn; any source of THAT map the plugin's maps also name was
 * bundled twice. No package is named here: the rule reads whatever the build produced.
 *
 * ⚠️ **The budgets cannot see this.** The second copy weighed under one kilobyte gzipped, far
 * inside the margin of the boot budget — and the weight was never the defect.
 *
 * @param {string} name - The plugin's name, for the message.
 * @param {string} file - Path to its built entry; every map of its directory is read.
 * @param {typeof defaultLog} log - Where to report.
 * @returns {boolean} true when no module is bundled twice.
 */
function checkTwiceBundled(name, file, log) {
    const dir = path.dirname(file);
    /** Sources of one map, as absolute paths; empty when the map is missing or unreadable. */
    const sourcesOf = (mapFile) => {
        try {
            const map = JSON.parse(fs.readFileSync(mapFile, "utf8"));
            const base = path.resolve(path.dirname(mapFile), map.sourceRoot || "");
            return (map.sources || []).map((source) => path.resolve(base, source));
        } catch {
            return [];
        }
    };
    let maps;
    try {
        maps = fs.readdirSync(dir).filter((f) => f.endsWith(".js.map"));
    } catch {
        return true;
    }
    const carried = new Set(maps.flatMap((f) => sourcesOf(path.join(dir, f))));
    let ok = true;
    for (const built of carried) {
        if (!built.endsWith(".js") || !fs.existsSync(`${built}.map`)) continue;
        const again = sourcesOf(`${built}.map`).filter((source) => carried.has(source));
        for (const module of again) {
            ok = false;
            log.err(
                `${name}: \`${path.relative(ROOT, module)}\` est dans la sortie du greffon DEUX fois — ` +
                    `une fois seul, une fois dans \`${path.relative(ROOT, built)}\`, qui l'embarque déjà. ` +
                    `Prendre cette bibliothèque par ses sources (\`fromSource\`). Voir checkTwiceBundled.`
            );
        }
    }
    return ok;
}

/**
 * A chunk of the plugin that imports the plugin's ENTRY FILE by name. The host page loads that
 * file with a cache-busting query (`geoleaf-x.plugin.js?v=…`) and the chunk without one: two URLs,
 * so the browser runs the entry TWICE, and the second run remounts the plugin's namespace on
 * module state that never saw what the first one did — a window opened by the first copy is one
 * the second cannot close. Rollup emits that import when the entry exports no value and holds a
 * module a lazy chunk also needs; `preserveEntrySignatures: "strict"` turns the entry into a
 * facade over a hashed chunk instead.
 *
 * ⚠️ **No budget sees this, and no unit test either**: the weight barely moves, and a test
 * imports the sources, where there is one module per file. Only a browser behind the query does.
 *
 * @param {string} name - The plugin's name, for the message.
 * @param {string} file - Path to its built entry.
 * @param {typeof defaultLog} log - Where to report.
 * @returns {boolean} true when no other chunk imports the entry file.
 */
function checkEntryReimported(name, file, log) {
    const dir = path.dirname(file);
    const entry = `./${path.basename(file)}`;
    let ok = true;
    for (const chunk of fs.readdirSync(dir).filter((f) => f.endsWith(".js"))) {
        if (path.join(dir, chunk) === file) continue;
        const code = fs.readFileSync(path.join(dir, chunk), "utf8");
        if (!staticImportSpecifiers(code).includes(entry)) continue;
        ok = false;
        log.err(
            `${name}: \`${chunk}\` importe le fichier d'entrée \`${entry}\` — que la page charge avec ` +
                `un \`?v=\` : deux URL, l'entrée s'exécute deux fois. Poser ` +
                `\`preserveEntrySignatures: "strict"\` dans la config Rollup du greffon. Voir checkEntryReimported.`
        );
    }
    return ok;
}

/**
 * Checks each plugin against its per-plugin budgets — BOOT (the entry plus every chunk it
 * imports statically, walked by {@link measureEagerBootAt}; dynamic `import()` is not followed)
 * and TOTAL (every `.js` file in the entry's directory). See PLUGIN_BUDGETS_GZ_KB for why both
 * are needed. It also fails on an orphaned host-runtime stylesheet anywhere in the plugin's
 * output ({@link checkOrphanStylesheets}, over the same files as TOTAL), and on a module the
 * output carries twice ({@link checkTwiceBundled}), and on a chunk that imports the entry file
 * by name ({@link checkEntryReimported}). A plugin with no built entry is skipped
 * with a warning.
 * @param {{ log?: typeof defaultLog }} [opts]
 * @returns {boolean} true if no hard budget is breached, no orphaned stylesheet is found and
 *   no module is bundled twice nor any entry imported back (build may proceed)
 */
function checkPluginBundles(opts = {}) {
    const log = opts.log || defaultLog;
    assertBudgetKeysAlive();
    log.section(
        "📦 Budget bundle (plugins) — boot (entrée + imports statiques) + total (tout le dist/)"
    );

    let allOk = true;
    for (const { name, file } of PLUGIN_BUNDLES) {
        const budget = PLUGIN_BUDGETS_GZ_KB[name] || PLUGIN_DEFAULT_GZ_KB;
        // The same walker as the core's boot: a static edge to a chunk is not laziness,
        // whatever the chunk is called.
        const eager = measureEagerBootAt(file, path.dirname(file));
        const boot = eager ? eager.gz : null;
        if (boot == null) {
            log.warn(
                `${name}: no built bundle at ${path.relative(ROOT, file)} — run a build first. Skipping.`
            );
            continue;
        }
        const weight = pluginDistWeight(path.dirname(file));
        const total = weight ? weight.total : boot;
        const split = weight && weight.files.length > 1;

        const bootVerdict = budgetVerdict(boot, budget.boot);
        const totalVerdict = budgetVerdict(total, budget.total);
        if (bootVerdict === "fail" || totalVerdict === "fail") allOk = false;
        // A correctness check, not a budget: an orphaned stylesheet is weight the bundle should
        // not carry AT ALL, so it fails rather than warns — a warn would leave it in place.
        if (!checkOrphanStylesheets(name, file, log)) allOk = false;
        if (!checkTwiceBundled(name, file, log)) allOk = false;
        if (!checkEntryReimported(name, file, log)) allOk = false;

        // A split plugin gets its chunk list printed on breach: "the total is over" is not
        // actionable on its own — which chunk grew is.
        const detail = split
            ? ` [${weight.files.map((f) => `${f.name} ${f.gz.toFixed(1)}`).join(" · ")}]`
            : "";

        // Which chunks the entry pulls in statically — "the boot is over" is not actionable,
        // "the entry statically imports X" is.
        const staticChunks = eager.chunkFiles.length
            ? ` Statically imported: ${eager.chunkFiles.map((f) => path.basename(f)).join(", ")}.`
            : "";
        if (bootVerdict === "fail") {
            log.err(
                `${name}: boot ${boot.toFixed(1)} KB gz > ${budget.boot.fail} KB gz (fail). A heavy import likely leaked into the entry.${staticChunks}${detail}`
            );
        } else if (bootVerdict === "warn") {
            log.warn(
                `${name}: boot ${boot.toFixed(1)} KB gz > ${budget.boot.warn} KB gz (warn) — review recent additions.`
            );
        }

        // Only reported for a SPLIT plugin: on a single-file one the total IS the entry, so
        // printing it again would double every breach and make the gate look twice as loud as
        // it is. The budget still applies — `allOk` was computed above, before this guard.
        if (split && totalVerdict === "fail") {
            log.err(
                `${name}: total ${total.toFixed(1)} KB gz > ${budget.total.fail} KB gz (fail). A lazy chunk grew, or a new one appeared.${detail}`
            );
        } else if (split && totalVerdict === "warn") {
            log.warn(
                `${name}: total ${total.toFixed(1)} KB gz > ${budget.total.warn} KB gz (warn) — review the chunk list.${detail}`
            );
        }

        if (bootVerdict === "ok" && totalVerdict === "ok") {
            const totalCol = split ? ` · total ${total.toFixed(1)} / ${budget.total.fail}` : "";
            log.ok(`${name}: boot ${boot.toFixed(1)} / ${budget.boot.fail} KB gz${totalCol}`);
        }
    }
    return allOk;
}

/**
 * Checks the shipped kernel stylesheet against the CSS budget.
 * @param {{ log?: typeof defaultLog }} [opts]
 * @returns {boolean} true if the hard budget holds (build may proceed)
 */
function checkCssBundle(opts = {}) {
    const log = opts.log || defaultLog;
    log.section("🎨 Budget CSS (@geoleaf/core)");

    const file = path.join(DIST, "geoleaf-main.min.css");
    const gz = gzipKB(file);
    if (gz == null) {
        log.warn(
            `no built stylesheet at ${path.relative(ROOT, file)} — run a build first. Skipping.`
        );
        return true;
    }
    if (gz > CSS_FAIL_GZ_KB) {
        log.err(
            `geoleaf-main.min.css: ${gz.toFixed(1)} KB gz > ${CSS_FAIL_GZ_KB} KB gz (fail). ` +
                `Check for a duplicated @import (a nested one without layer() inlines its target twice).`
        );
        return false;
    }
    if (gz > CSS_WARN_GZ_KB) {
        log.warn(
            `geoleaf-main.min.css: ${gz.toFixed(1)} KB gz > ${CSS_WARN_GZ_KB} KB gz (warn) — review recent additions.`
        );
        return true;
    }
    log.ok(`geoleaf-main.min.css: ${gz.toFixed(1)} / ${CSS_FAIL_GZ_KB} KB gz`);
    return true;
}

module.exports = {
    checkBundleSize,
    checkPluginBundles,
    checkCssBundle,
    assertBudgetKeysAlive,
    // Exported for probe-gate-visibility.cjs's mutation test only — it plants a
    // dead key on this SAME object and asserts assertBudgetKeysAlive() throws, then
    // removes it. Not meant for consumption otherwise; the getter functions above
    // are the real API.
    PLUGIN_BUDGETS_GZ_KB,
    LAZY_CHUNK_BUDGETS_GZ_KB,
    measureEagerBoot,
    measureEagerBootAt,
    measureStaticClosure,
    listEagerSources,
    gzipKB,
    BOOT_FAIL_GZ_KB,
    BOOT_WARN_GZ_KB,
    CSS_FAIL_GZ_KB,
    CSS_WARN_GZ_KB,
};

// Run standalone
if (require.main === module) {
    const withPlugins = process.argv.includes("--plugins");
    const coreOk = checkBundleSize();
    const cssOk = checkCssBundle();
    const pluginsOk = withPlugins ? checkPluginBundles() : true;
    process.exitCode = coreOk && cssOk && pluginsOk ? 0 : 1;
}
