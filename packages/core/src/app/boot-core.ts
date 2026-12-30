/*!
 * GeoLeaf Core – App / Boot core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Preset-parameterised boot sequence (presets build, S3).
 *
 * `bootWithPreset()` is the former body of `boot.ts#startApp`, generalised over a
 * {@link PresetManifest} instead of hard-wiring the shipped one. It is the single runtime
 * entry every bundle entry calls: an entry embarks its capabilities by importing their
 * `install.ts` (through its manifest), then boots with that manifest.
 *
 * The sequence is UNCHANGED — this is a move, not a rewrite:
 *
 * ```
 *   loadConfig()                        → baseCfg (pre-merge)
 *   Pass 1  registerPresetDeclarations  (declaration + facade globals, ungated)
 *   Pass 2  registerPresetModules       (every lifecycle module, each wrapping its gate)
 *   loadActiveProfileResources()        → effectiveCfg (profile merged in)
 *   beforeBoot hook                     (auth gate; throwing aborts)
 *   registry.init(adapter, effectiveCfg, { onModuleError })
 * ```
 *
 * Everything that belongs to **module-eval** — the `?perf=1` latch, the kernel module
 * registrations, `GeoLeaf._registry`, the `GeoLeaf.boot()` facade — lives in
 * `boot-install.ts#installBoot()` (S4). This module owns the *sequence* only, and receives
 * its collaborators through {@link BootContext} rather than reaching for globals: that is
 * what makes the boot directly testable without standing up the whole `GeoLeaf.*` namespace.
 *
 * ⛔ **Do not move Pass 2 below `loadActiveProfileResources()`.** That ordering is
 * load-bearing — it is the zone an earlier sprint had to revert — and the reason has not
 * gone away: a module de-registered at Pass 2 is a module the topo-sort never sees, so a
 * capability gated late in its own lifecycle would vanish rather than stay inert.
 *
 * ⚠ What HAS changed (socle-init 9.2) is what Pass 2 reads: **nothing**. It used to evaluate
 * each gate against `toCapConfig(baseCfg)` — the pre-merge config — which is why a profile
 * could not switch a capability on: at that instant its key did not exist yet, and
 * `enableWhenAbsent ?? false` answered for it. Pass 2 now registers every module and lets
 * each one evaluate its own gate inside `init()`, which runs on `effectiveCfg` below. The
 * pass did not move; a condition was removed from it.
 *
 * That this is safe rests on a property worth naming, because it is not obvious from here:
 * `loadActiveProfileResources()` returns the **same config object**, enriched under
 * `profiles.<id>` — never a replacement (`kernel/config/profile.ts`, all three return
 * paths). So `effectiveCfg ⊇ baseCfg`, and reading the gate later can only ever see more.
 */

import { MaplibreAdapter } from "../adapters/maplibre/maplibre-adapter.js";
import { CapabilityRegistry } from "../kernel/api/capability-registry.js";
import { declareConfiguredAbsences } from "../kernel/api/configured-absences.js";
import {
    getProfileLoadReport,
    resetProfileLoadReport,
    type ProfileLoadReport,
} from "../kernel/config/profile-load-report.js";
import {
    abortBoot,
    beginBoot,
    failBoot,
    noteModuleFailure,
    noteProfileFailures,
    pauseWatchdog,
    resumeWatchdog,
    setBootPhase,
    SignalledBootFailure,
} from "./boot-failure.js";
import { hideBootVeil, releaseThemelessReveal, showBootVeil } from "./init-reveal.js";
import { events } from "../utils/general/event-listener-manager.js";
import { resetAppReady } from "../kernel/shared/app-ready.js";
import { ensureLiveRegions } from "../kernel/shared/live-announcer.js";
import { wasDestroyed } from "../kernel/map/facade.js";
import type { IMapAdapter } from "../contracts/map-adapter.contract.js";
import { registerPresetDeclarations, registerPresetModules } from "../presets/apply-preset.js";
import { PROFILE_STORAGE_KEY, SELECTED_PROFILE_STORAGE_KEY } from "../kernel/shared/index.js";
import type { ModuleInitFailure } from "../contracts/core-module.contract.js";
import type { PresetManifest } from "../contracts/preset.contract.js";
import type { ModuleRegistry } from "./module-registry.js";
import type { AppNamespace, BootOptions, BootRun } from "./app-types.js";
import { asFn, member, perfWindow } from "./app-types.js";
import { asObject } from "../utils/general/type-guards.js";
import { getLabel, loadLang } from "../utils/i18n/i18n.js";
import { notifyPrimitive } from "../utils/notify/notify.primitive.js";
import { httpStatusOf } from "../utils/errors/errors.js";
import type { IGeoLeafConfig } from "../contracts/config.contract.js";

/**
 * Collaborators `bootWithPreset` needs, injected rather than read off globals.
 * `boot-install.ts#installBoot()` creates these collaborators once, at module-eval, and its
 * `_app.startApp` hands them over on every boot.
 */
interface BootContext {
    /** The global `GeoLeaf` namespace (already populated by the B1→B11 chain). */
    GeoLeaf: GeoLeafGlobal;
    /** The `GeoLeaf._app` namespace (logger, profiles path, double-boot guard). */
    app: AppNamespace;
    /** The kernel module registry — the sole runtime orchestrator. */
    registry: ModuleRegistry;
}

/** Minimal logger surface consumed by {@link _resolveSelectedProfile}. */
interface ProfileResolutionLog {
    log(...args: unknown[]): void;
    warn(...args: unknown[]): void;
}

/** What {@link _resolveSelectedProfile} answers. */
interface SelectedProfile {
    readonly id: string | null;
    /** Read in the browser's storage: a choice the deployment may have outlived. */
    readonly remembered: boolean;
}

/** Profile ids reach a fetch path — a forged one must never get through. */
const PROFILE_ID_RE = /^[a-zA-Z0-9_-]{1,50}$/;

/**
 * Resolves which profile to boot, in four ranks:
 *
 *   0. `options.profile` — the integrator's word, handed to `boot()` or `mount()`. It wins over
 *      both stores: the stored choice belongs to the standalone application's profile switcher,
 *      and an integrator passing a configuration must not see a choice made one day on the same
 *      origin override it. The one-shot store below is still consumed, so that it does not
 *      decide the NEXT load either.
 *   1. `sessionStorage['gl-selected-profile']` — **one-shot** (read then removed).
 *      The pre-existing contract: `e2e/08-realtime` and `e2e/16-flatgeobuf` write it to
 *      force a profile for a single load without leaving a durable preference behind.
 *      Stays on top so that contract keeps holding.
 *   2. `localStorage['gl-profile']` — **durable**, the `profile-switcher` capability's
 *      persistence. Not consumed: it is the user's standing choice.
 *   3. `null` → `data.activeProfile` from the JSON, applied downstream by `loadConfig`.
 *
 * The option and both stores take the same format guard: the stores are user-writable, and the
 * option reaches a fetch path just the same.
 *
 * NB — this is a self-contained lookup, not a boot STEP: unlike the B1→B11 sequence
 * (whose value is its ordering, and whose extraction was reverted twice), it carries no
 * position constraint. Its result is a value, assigned where it is needed.
 *
 * @param AppLog - Where a refused value is named.
 * @param options - The boot options, when the caller passed any — `profile` is read here.
 * @returns The profile to load — `id: null` falls back to the configured default — and whether
 *   the browser remembered it, as opposed to the integrator asking for it.
 */
function _resolveSelectedProfile(
    AppLog: ProfileResolutionLog,
    options?: BootOptions
): SelectedProfile {
    const isValid = (v: string | null): boolean => !!v && PROFILE_ID_RE.test(v);
    const requested: unknown = options?.profile;

    let chosen: string | null = null;
    if (requested !== undefined) {
        if (typeof requested === "string" && isValid(requested)) {
            AppLog.log("Profile requested by the boot options:", requested);
            chosen = requested;
        } else {
            AppLog.warn(
                "Boot option `profile` rejected (invalid format):",
                String(requested).substring(0, 20)
            );
        }
    }

    try {
        const raw = sessionStorage.getItem(SELECTED_PROFILE_STORAGE_KEY);
        sessionStorage.removeItem(SELECTED_PROFILE_STORAGE_KEY);
        if (!chosen && isValid(raw)) {
            AppLog.log("Profile selected from sessionStorage:", raw);
            return { id: raw, remembered: true };
        }
        if (!chosen && raw) {
            AppLog.warn("sessionStorage profile rejected (invalid format):", raw.substring(0, 20));
        }
    } catch (e) {
        AppLog.warn("Unable to read sessionStorage:", e);
    }
    // Out of the `try`: a store that throws must not cost the integrator its choice.
    if (chosen) return { id: chosen, remembered: false };

    try {
        const stored = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (isValid(stored)) {
            AppLog.log("Profile restored from localStorage:", stored);
            return { id: stored, remembered: true };
        }
        if (stored) {
            AppLog.warn("localStorage profile rejected (invalid format):", stored.substring(0, 20));
        }
    } catch (e) {
        // Storage access throws in private browsing on some engines — fall through to
        // the JSON default rather than taking the boot down with us.
        AppLog.warn("Unable to read localStorage:", e);
    }

    return { id: null, remembered: false };
}

/**
 * Forgets a remembered profile the server no longer holds, so that the next load does not ask for
 * it again. A standing choice naming ANOTHER profile is left alone.
 */
function _forgetProfile(profileId: string, AppLog: ProfileResolutionLog): void {
    try {
        if (localStorage.getItem(PROFILE_STORAGE_KEY) === profileId) {
            localStorage.removeItem(PROFILE_STORAGE_KEY);
        }
    } catch (e) {
        AppLog.warn("Unable to write localStorage:", e);
    }
}

/**
 * Resolves WHERE the configuration comes from — three ranks.
 *
 * ⚠️ NOT to be confused with {@link _resolveSelectedProfile}, which has four ranks.
 * That one answers WHICH profile is selected; this one answers WHERE the configuration is.
 * Two questions, two resolutions, and the shared wording has already caused one confusion —
 * hence this note.
 *
 *   Rank 1 — an object handed over in memory (`options.config`).
 *   Rank 2 — an explicit URL (`options.configUrl`).
 *   Rank 3 — UNCHANGED: a path derived from the host page's URL.
 *
 * 🛑 Rank 3 keeps the standalone demo working byte for byte. What changes is its STATUS,
 * not its behaviour: `_app.getProfilesBasePath` stops being the mechanism and becomes the
 * default. It is still called, still returns the same string, and `app-namespace.test.ts`
 * stays green without a single edit — that is the acceptance criterion for this rank.
 *
 * Why rank 1 matters: an application embedding this map already holds its configuration.
 * Rank 3 makes it request a path derived from the host page, which a single-page router may
 * answer with its own HTML document in HTTP 200 — JSON was expected, HTML arrives, and
 * nothing on the wire says anything is wrong.
 *
 * @param options - The boot options, when the caller passed any.
 * @param profilesPath - The base path resolved from the host page (rank 3).
 * @param AppLog - Logger, used to NAME an option that loses a collision.
 * @returns Either `{ config }` or `{ url }`, ready to spread into `loadConfig`.
 */
function _resolveConfigSource(
    options: BootOptions | undefined,
    profilesPath: string,
    AppLog: AppNamespace["AppLog"]
): { config: Record<string, unknown> } | { url: string } {
    const inlineConfig =
        options?.config && typeof options.config === "object" ? options.config : undefined;
    const explicitUrl =
        typeof options?.configUrl === "string" && options.configUrl.length > 0
            ? options.configUrl
            : undefined;

    if (inlineConfig && explicitUrl) {
        // Warn rather than throw. Throwing at the boot of a published core would turn a
        // caller's redundancy into an outage; and the option that loses is NAMED, because
        // an option silently dropped is the very defect this path exists to remove.
        AppLog.warn(
            "[GeoLeaf.boot] `config` and `configUrl` were both provided — `config` wins, " +
                "`configUrl` is ignored."
        );
    }

    // An empty object is a VALID inline configuration, exactly as `Config.init` treats it.
    // `boot()` and `loadConfig()` must never diverge on the same value: two boot paths
    // behaving differently on one input is the risk this whole sprint exists to avoid.
    return inlineConfig
        ? { config: inlineConfig }
        : { url: explicitUrl ?? profilesPath + "geoleaf.config.json" };
}

/**
 * Puts the engine handed over as `options.maplibregl` where every reader looks for it: the
 * adapter, the markers, the popups and the PMTiles protocol all read `globalThis.maplibregl`.
 * A different engine already there is replaced, and the replacement is named — two MapLibre
 * builds on one page is the kind of fact nobody finds by looking.
 *
 * @param engine - The `maplibregl` boot option, or `undefined` (the global is left alone).
 * @param AppLog - The boot logger.
 */
function _installEngine(engine: BootOptions["maplibregl"], AppLog: AppNamespace["AppLog"]): void {
    if (engine === undefined) return;
    const host = globalThis as { maplibregl?: unknown };
    if (host.maplibregl !== undefined && host.maplibregl !== engine) {
        AppLog.warn(
            "[GeoLeaf.boot] `maplibregl` option: a different engine was already on " +
                "`globalThis.maplibregl` — the option replaces it."
        );
    }
    host.maplibregl = engine;
}

/**
 * The resources whose failure makes a profile load FATAL (`markProfileLoadFatal`, `profile.ts`) —
 * what names the cause among every failure the load recorded.
 */
const FATAL_PROFILE_RESOURCES: ReadonlySet<string> = new Set([
    "profile.json",
    "profile",
    "data.profileBundle",
]);

/** The status when it is known — absent otherwise: a host reads « no answer » in the absence. */
function _knownStatus(status: number | undefined): { status?: number } {
    return status === undefined ? {} : { status };
}

/** The message of whatever was thrown: a failure detail carries text, never the object. */
function _errorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

/**
 * Reveals a profile without a default theme, once `registry.init()` has returned — every
 * module has run its `init()`, so every capability has subscribed to `geoleaf:app:ready`. Never
 * from inside `UIModule.init()` (see `setupReveal`). Not on a map the host destroyed meanwhile:
 * that boot is over.
 *
 * @param adapter - The boot's map adapter, checked against `wasDestroyed`.
 */
function _revealAfterRegistry(adapter: IMapAdapter): void {
    if (!wasDestroyed(adapter)) releaseThemelessReveal();
}

/** Set once {@link _abortDestroyedBoot} has run for the current boot. */
let _destroyedBootAborted = false;

/**
 * Ends a boot whose map the host destroyed: the same exit as a refused `beforeBoot` hook —
 * `geoleaf:boot:aborted` (reason `"destroyed"`), no failure screen, the veil hidden. Idempotent:
 * a second failing module finds the boot already aborted.
 */
function _abortDestroyedBoot(AppLog: AppNamespace["AppLog"]): void {
    if (_destroyedBootAborted) return;
    _destroyedBootAborted = true;
    AppLog.info("[Registry] the map was destroyed during the boot — boot aborted");
    abortBoot();
    document.dispatchEvent(
        new CustomEvent("geoleaf:boot:aborted", {
            detail: { reason: "destroyed" },
            bubbles: false,
            cancelable: false,
        })
    );
    hideBootVeil();
}

/**
 * What a module that throws does to the boot — decided by what depends on it.
 *
 * The interface chain is fatal: without `ui` the application is never revealed, so the boot
 * fails and names the module. Any other module is isolated: the registry skips the modules that
 * depend on it, and the rest of the application starts without them. Before either: when the
 * host destroyed the boot's map, the boot is aborted rather than failed, whatever the module.
 * First of all: a module that has failed the boot itself (`SignalledBootFailure`, the map that
 * could not be built) is isolated with nothing more signalled — the modules that depend on it
 * are skipped, the others still start.
 *
 * @param failure - The module that failed, as the registry reports it.
 * @param AppLog - The boot logger: the raw error, stack included, goes to the console.
 * @param adapter - The boot's map adapter, checked against `wasDestroyed`.
 * @param cancelled - Whether the caller has ended this boot (`BootRun`): nothing more is then
 *   signalled, whatever failed.
 * @returns `"abort"` for the interface chain, a destroyed map or an ended boot, `"continue"`
 *   otherwise — a boot failure the module has already signalled included.
 */
function _onModuleError(
    failure: ModuleInitFailure,
    AppLog: AppNamespace["AppLog"],
    adapter: IMapAdapter,
    cancelled: () => boolean
): "continue" | "abort" {
    if (failure.error instanceof SignalledBootFailure) {
        AppLog.info(
            `[Registry] '${failure.id}' failed the boot — not started: ${failure.skipped.join(", ")}`
        );
        return cancelled() ? "abort" : "continue";
    }
    AppLog.warn(`[Registry] module '${failure.id}' failed in init():`, failure.error);
    // The caller ended this boot: whatever failed, nothing more is signalled.
    if (cancelled()) return "abort";
    // The host destroyed the boot's map while the boot was running: the module failed on a
    // map that is gone. Not a failed boot — the host ended it. Measured before this branch:
    // `ui` threw "map is not ready", the boot failed, and its screen stayed up over the map
    // the host had recreated.
    if (wasDestroyed(adapter)) {
        _abortDestroyedBoot(AppLog);
        return "abort";
    }
    const message = _errorMessage(failure.error);
    if (failure.id === "ui" || failure.skipped.includes("ui")) {
        failBoot({ reason: "module", phase: "registry", message, module: failure.id });
        return "abort";
    }
    noteModuleFailure({ module: failure.id, message, skipped: failure.skipped });
    return "continue";
}

/** The answer of {@link _loadProfileStep} for a remembered profile that is no longer deployed. */
const PROFILE_GONE = Symbol("profile gone");

/**
 * Whether the server ANSWERED that it holds no such profile.
 *
 * 🛑 The status alone tells. A profile that could not be reached — offline, a server in trouble, a
 * delay — says nothing of the kind: forgetting the reader's choice for a passing failure would
 * open another map than theirs at the next visit.
 */
function _profileIsGone(report: ProfileLoadReport): boolean {
    const cause = report.failures.find((f) => f.resource === "profile.json");
    return cause?.status === 404 || cause?.status === 410;
}

/**
 * The profile step: loads the active profile's resources and reads their report.
 *
 * A step of the boot, extracted whole and called at its one position in {@link bootWithPreset}:
 * its body is self-contained, and its early exits are what made the sequence exceed the
 * complexity budget once the cancellation checkpoints joined them.
 *
 * `isRemembered` says that the profile comes from the browser's storage: when the server no longer
 * holds it, the step answers {@link PROFILE_GONE} instead of failing the boot.
 *
 * @returns The effective configuration (`baseCfg` when no profile loader is installed), or
 *   `null` when the boot must stop — the profile failed (signalled here), or the caller ended the
 *   boot.
 */
async function _loadProfileStep(
    GeoLeaf: GeoLeafGlobal,
    baseCfg: Record<string, unknown>,
    AppLog: AppNamespace["AppLog"],
    _pm: (name: string) => unknown,
    cancelled: () => boolean,
    isRemembered: boolean
): Promise<Record<string, unknown> | typeof PROFILE_GONE | null> {
    const loadActiveProfileResources = asFn(member(GeoLeaf.Config, "loadActiveProfileResources"));
    if (!loadActiveProfileResources) return baseCfg;
    setBootPhase("profile");
    // A clean report even when the loader is not the kernel's: the boot must never read
    // the record of a load it did not start.
    resetProfileLoadReport();
    let effectiveCfg: Record<string, unknown>;
    try {
        _pm("geoleaf:boot:profileResources:start");
        const profileCfg = await loadActiveProfileResources.call(GeoLeaf.Config);
        _pm("geoleaf:boot:profileResources:end");
        effectiveCfg = asObject(profileCfg) || baseCfg;
    } catch (err) {
        if (cancelled()) return null;
        // It used to continue on the base configuration: a map without its profile, and
        // not a word about it.
        AppLog.warn("Error loading profile resources:", err);
        failBoot({
            reason: "profile",
            phase: "profile",
            message: _errorMessage(err),
            ..._knownStatus(httpStatusOf(err)),
        });
        return null;
    }
    if (cancelled()) return null;
    const report: ProfileLoadReport = getProfileLoadReport();
    if (report.fatal) {
        if (isRemembered && _profileIsGone(report)) return PROFILE_GONE;
        // 🛑 THE CAUSE IS THE ENTRY THAT MADE THE LOAD FATAL, not the first one recorded: a
        // resource that failed earlier and was survivable would otherwise lend the failure its
        // message — and its status, which a host branches on.
        const cause =
            report.failures.find((f) => FATAL_PROFILE_RESOURCES.has(f.resource)) ??
            report.failures[0];
        failBoot({
            reason: "profile",
            phase: "profile",
            message: cause
                ? `${cause.resource}: ${cause.message}`
                : "The active profile could not be loaded.",
            ..._knownStatus(cause?.status),
        });
        return null;
    }
    // Declared resources that failed while a map can still show: the reveal is held on a
    // screen that names them — unless a host cancelled `geoleaf:profile:failed`.
    if (report.failures.length > 0) {
        noteProfileFailures(report.failures, { hold: !report.prevented });
    }
    AppLog.info("Active profile resources loaded.");
    return effectiveCfg;
}

/**
 * The `beforeBoot` step: runs the host's hook, when there is one, with the watchdog paused.
 *
 * Extracted whole for the same reason as {@link _loadProfileStep}, and called at its one
 * position.
 *
 * @returns `true` to go on; `false` when the hook threw (the boot is aborted and signalled here)
 *   or the caller ended the boot.
 */
async function _beforeBootStep(
    GeoLeaf: GeoLeafGlobal,
    effectiveCfg: Record<string, unknown>,
    AppLog: AppNamespace["AppLog"],
    cancelled: () => boolean
): Promise<boolean> {
    if (typeof GeoLeaf._beforeBootCallback === "function") {
        setBootPhase("before-boot");
        // PAUSED, not stretched: an authentication gate waits on a human, and no duration is
        // long enough for that. The watchdog resumes, for a full period, once the hook returns.
        pauseWatchdog();
        try {
            await (
                GeoLeaf._beforeBootCallback as (ctx: {
                    config: Readonly<Record<string, unknown>>;
                }) => Promise<void> | void
            )({ config: effectiveCfg });
        } catch (err) {
            if (cancelled()) return false;
            AppLog.warn("[beforeBoot] Auth hook rejected — boot aborted:", err);
            abortBoot();
            document.dispatchEvent(
                new CustomEvent("geoleaf:boot:aborted", {
                    detail: { reason: err },
                    bubbles: false,
                    cancelable: false,
                })
            );
            // The host refused the boot and owns what comes next: the veil used to stay up
            // forever, over whatever the host draws.
            hideBootVeil();
            return false;
        }
        resumeWatchdog();
    }
    return !cancelled();
}

/**
 * The language step: the labels of the language displayed are there, or the boot fails.
 *
 * Every module that follows writes text, and a page of raw keys is not an application. A language
 * whose file does not arrive falls back to French first (`utils/i18n/lang-store.ts`).
 *
 * @returns `true` to go on; `false` when the boot failed here, or its caller ended it.
 */
async function _languageStep(env: BootStepEnv): Promise<boolean> {
    const isLoaded = await loadLang();
    if (env.cancelled()) return false;
    if (isLoaded) return true;
    failBoot({
        reason: "internal",
        phase: "profile",
        message: "The interface language file could not be loaded.",
    });
    return false;
}

/** What the steps of a boot share: the log, the opt-in perf marks, the caller's cancellation. */
interface BootStepEnv {
    AppLog: AppNamespace["AppLog"];
    _pm: (name: string) => unknown;
    cancelled: () => boolean;
}

/**
 * Admits a boot, or refuses it — said in the log: no namespace, no `loadConfig`, or an
 * application already mounted. An admitted boot holds the double-boot flag.
 */
function _admitBoot(ctx: BootContext): boolean {
    const { GeoLeaf, app: _app } = ctx;
    const AppLog = _app.AppLog;
    if (!GeoLeaf) {
        AppLog.error(
            "GeoLeaf global not found. The core bundle must be loaded before GeoLeaf.boot()."
        );
        return false;
    }

    if (typeof GeoLeaf.loadConfig !== "function") {
        AppLog.error("GeoLeaf.loadConfig() not found. Check that the core bundle is complete.");
        return false;
    }

    AppLog.info("Starting application...");

    // Double-boot guard: while an application is mounted, a second call is ignored. The flag is
    // released by the unmount of `app/mount.ts` — a boot after it runs.
    if (_app._appStarted) {
        AppLog.warn("[GeoLeaf.boot] Application already started — second boot call ignored.");
        return false;
    }
    _app._appStarted = true;
    return true;
}

/** Marks the start bound of `geoleaf:startup-total`. */
function _markStartupStart(): void {
    // perf 5 — start bound of `geoleaf:startup-total`. UNCONDITIONAL on purpose, and it
    // must stay that way: the matching `geoleaf:initApp:ready` mark and the `measure()`
    // that consumes both live in `init-reveal.ts` and are unconditional too. Only
    // the granular `geoleaf:boot:*` marks below sit behind the `__GEOLEAF_PERF__` opt-in.
    // This mark was lost at `e5d29034` (orchestration moved into `module.init()`); the
    // `measure()` kept referencing it from inside a `try {}`, so it threw on every boot and
    // `geoleaf:startup-total` was NEVER recorded — silently, for a month. Placed after the
    // double-boot guard so a rejected second call cannot move the start bound.
    if (typeof performance !== "undefined" && performance.mark) {
        performance.mark("geoleaf:initApp:start");
    }
}

/** Shows the boot toast once the application is ready. */
function _showBootInfoOnReady(GeoLeaf: GeoLeafGlobal): void {
    // Listen for app ready event to show boot toast
    // (after UI is ready — GeoLeaf.UI.notify may not be available yet)
    document.addEventListener(
        "geoleaf:app:ready",
        function _onAppReady() {
            const bootInfoShow = asFn(member(GeoLeaf.bootInfo, "show"));
            if (bootInfoShow) {
                bootInfoShow.call(GeoLeaf.bootInfo, GeoLeaf);
            }
        },
        { once: true }
    );
}

/**
 * Loads the configuration through `GeoLeaf.loadConfig`.
 *
 * @param GeoLeaf - The namespace whose `loadConfig` is called.
 * @param request - Where the configuration comes from, and the selected profile.
 * @param env - The log, the perf marks and the caller's cancellation.
 * @returns The configuration, or `null` when the boot must stop — the load failed (signalled
 *   here), or the caller ended the boot.
 */
async function _loadConfigStep(
    GeoLeaf: GeoLeafGlobal,
    request: Record<string, unknown>,
    env: BootStepEnv
): Promise<Record<string, unknown> | null> {
    const { AppLog, _pm, cancelled } = env;
    // perf 5.4: wrap loadConfig (callback) in a Promise to enable chaining
    setBootPhase("config");
    _pm("geoleaf:boot:loadConfig:start");
    const loadConfig = asFn(GeoLeaf.loadConfig);
    const configPromise = new Promise((resolve, reject) => {
        const pending = loadConfig?.call(GeoLeaf, {
            ...request,
            autoEvent: true,
            onLoaded: resolve,
            onError: reject,
        });
        // `GeoLeaf.loadConfig` returns its loading promise. A configuration that fails
        // validation rejects it WITHOUT calling `onError`: that rejection used to be dropped,
        // and the boot waited forever for a callback that never came.
        if (pending instanceof Promise) pending.then(undefined, reject);
    });

    let cfg;
    try {
        cfg = await configPromise;
        AppLog.log("Config loaded via GeoLeaf.loadConfig:", cfg || {});
    } catch (err) {
        if (cancelled()) return null;
        AppLog.error("Error loading config via GeoLeaf.loadConfig:", err);
        failBoot({
            reason: "config",
            phase: "config",
            message: _errorMessage(err),
            ..._knownStatus(httpStatusOf(err)),
        });
        return null;
    }
    _pm("geoleaf:boot:loadConfig:end");
    if (cancelled()) return null;

    return (cfg || {}) as Record<string, unknown>;
}

/**
 * Opens the default profile in place of a remembered one that is no longer deployed: forgets the
 * choice, loads the configuration again — the first load wrote the choice over the default — then
 * its profile, and says so.
 *
 * Tried ONCE: a default that is missing too fails the boot as any other profile does.
 *
 * @param ctx - The boot's collaborators.
 * @param selected - The remembered profile, no longer deployed.
 * @param load - The configuration request, naming the default when the host handed it over, and
 *   the boot's collaborators.
 * @returns The effective configuration, or `null` when the boot must stop.
 */
async function _openDefaultProfile(
    ctx: BootContext,
    selected: SelectedProfile,
    load: { request: Record<string, unknown>; env: BootStepEnv }
): Promise<Record<string, unknown> | null> {
    const { AppLog, _pm, cancelled } = load.env;
    const gone = selected.id ?? "";
    AppLog.warn(`Profile "${gone}" is no longer deployed: opening the default one.`);
    _forgetProfile(gone, AppLog);
    const baseCfg = await _loadConfigStep(ctx.GeoLeaf, load.request, load.env);
    if (baseCfg === null) return null;
    const cfg = await _loadProfileStep(ctx.GeoLeaf, baseCfg, AppLog, _pm, cancelled, false);
    if (cfg === null || cfg === PROFILE_GONE) return null;
    // Queued until the notifications are up — and kept in the console where they are not.
    notifyPrimitive.notify(getLabel("toast.profile.gone", gone), "warning");
    return cfg;
}

/**
 * Runs the module registry — the sole runtime orchestrator — and reveals, or signals why not.
 */
async function _registryStep(
    ctx: BootContext,
    effectiveCfg: Record<string, unknown>,
    env: BootStepEnv
): Promise<void> {
    const { registry: _registry } = ctx;
    const { AppLog, _pm, cancelled: _cancelled } = env;
    setBootPhase("registry");
    const _adapter = new MaplibreAdapter();

    try {
        _pm("geoleaf:boot:registry:start");
        await _registry.init(_adapter, effectiveCfg as unknown as IGeoLeafConfig, {
            onModuleError: (failure) => _onModuleError(failure, AppLog, _adapter, _cancelled),
            shouldContinue: () => !_cancelled(),
        });
        _pm("geoleaf:boot:registry:end");
        if (_cancelled()) return;
        AppLog.log(
            "[Registry] Modules initialized:",
            _registry.getAll().map((m) => m.id)
        );
        _revealAfterRegistry(_adapter);
    } catch (err) {
        // Two roads lead here. A module of the interface chain threw: `_onModuleError` has
        // already failed the boot and named it, so the call below is ignored. Or the registry
        // refused the graph before any module ran — a dependency cycle, or a dependency that is
        // not registered.
        AppLog.warn("[Registry] init() failed:", err);
        if (_cancelled()) return;
        if (wasDestroyed(_adapter)) {
            _abortDestroyedBoot(AppLog);
            return;
        }
        failBoot({ reason: "module", phase: "registry", message: _errorMessage(err) });
    }
}

/**
 * Loads the configuration, composes the preset's capabilities and hands over to the
 * `ModuleRegistry`. Resolves once every module's `init()` has run, or once the boot has
 * failed — never with a throw.
 *
 * A failure is never silent: the configuration, the profile and the registry each report
 * theirs through `app/boot-failure.ts` (`geoleaf:boot:failed`, and the failure screen in the
 * `#gl-loader` veil unless a host cancels the event), and a watchdog reports a boot that stops
 * progressing. Declared profile resources that failed while a map can still show hold the
 * reveal on a screen that names them. A module that throws is judged by what depends on it: in
 * the interface chain (`ui`, or a module `ui` depends on) the boot fails and names it; anywhere
 * else it is isolated — `geoleaf:module:failed`, the modules that depend on it skipped, and the
 * reveal held on a screen that names it.
 *
 * The reveal — and `geoleaf:app:ready` — normally follows the last module's `init()`: a themed
 * profile reveals when `theme-engine` has applied its theme; a profile without any theme is
 * revealed here, once `registry.init()` has returned. A safety timer armed by the reveal
 * (`init-reveal.ts`, 5 s) reveals anyway when neither has happened by then.
 *
 * Returns early — before any signal — when the namespace is unusable, when
 * `GeoLeaf.loadConfig` is missing, or on a second boot call while an application is mounted —
 * after its unmount (`app/mount.ts`), a boot runs again. A `beforeBoot` hook that rejects
 * aborts the boot: `geoleaf:boot:aborted`, and the veil is hidden for the host. So does a host
 * that destroys the boot's map while the boot runs: a module failing on that map aborts the
 * boot the same way, with `reason: "destroyed"`, instead of failing it.
 *
 * A caller that ends the boot before it completes (`run`) stops it at its next checkpoint:
 * after the configuration, after the profile, after `beforeBoot`, between two modules, and once
 * the registry returns. Nothing more is signalled for it.
 *
 * @param preset - The active preset manifest (the capabilities this bundle embarks).
 * @param ctx - The boot collaborators (see {@link BootContext}).
 * @param options - Caller options. `config` / `configUrl` decide where the configuration
 *   comes from (see {@link _resolveConfigSource}); absent, the historical path is used.
 *   `watchdogMs` sets the watchdog (default 45 s, `0` disables it). `maplibregl` hands the
 *   engine over (installed on `globalThis.maplibregl`).
 * @param run - Lets the caller end this boot before it completes (see {@link BootRun}).
 */
// The VALUE of `bootWithPreset` is the order of its steps (B1→B11, CDC §6). Each step it
// names is a function of this module called at exactly one position: the sequence is read
// here, top to bottom, and nowhere else. A step is never called from a second place.

export async function bootWithPreset(
    preset: PresetManifest,
    ctx: BootContext,
    options?: BootOptions,
    run?: BootRun
): Promise<void> {
    const { GeoLeaf, app: _app, registry: _registry } = ctx;
    const AppLog = _app.AppLog;
    const _cancelled = (): boolean => run?.isCancelled() === true;
    // R4.1.1 — Perf marks, active when window.__GEOLEAF_PERF__ === true
    const _pm = (name: string) =>
        perfWindow().__GEOLEAF_PERF__ ? performance?.mark?.(name) : undefined;

    if (!_admitBoot(ctx)) return;

    // From here on the boot is under watch: a failure is SIGNALLED (`boot-failure.ts`), and a
    // boot that stops progressing is reported by the watchdog — never a spinner that turns
    // forever. After the double-boot guard, so a refused second call cannot reset the first.
    beginBoot(options, GeoLeaf._version);
    _destroyedBootAborted = false;
    // Nothing is ready until THIS boot reveals — a capability initialised before then waits.
    resetAppReady();
    _installEngine(options?.maplibregl, AppLog);
    // What this boot registers on the shared listener manager from here on is what its teardown
    // releases (`CoreMapLifecycle._reset`) — and nothing a host registered before.
    _app._eventsMark = events.mark();
    // A veil the previous boot's reveal took down goes back up: this application starts too.
    showBootVeil();
    // The page's two live regions, EMPTY, before anything is said: a region created with its
    // text is not heard. Here and not in the globals (no <body> guaranteed at import), nor in the
    // toasts (a profile can switch them off) — and before the boot-failure screen, which speaks.
    ensureLiveRegions();

    _markStartupStart();

    _showBootInfoOnReady(GeoLeaf);

    const selected = _resolveSelectedProfile(AppLog, options);

    const configSource = _resolveConfigSource(options, _app.getProfilesBasePath(), AppLog);
    // Read before the load, which writes the selected profile over it — in the host's own object.
    const inlineData = asObject(member(options?.config, "data"));
    const declaredInline = inlineData?.["activeProfile"];

    const baseCfg = await _loadConfigStep(
        GeoLeaf,
        { ...configSource, profileId: selected.id },
        { AppLog, _pm, cancelled: _cancelled }
    );
    if (baseCfg === null) return;

    // PWA (S14 Phase A): SW registration + install prompt are driven by the `pwa`
    // capability (PwaLifecycle from shared.module #7, gated on `modules.pwa.enabled`).
    // No eager init here — the former top-level `pwa.*` config moved to `modules.pwa.*`.

    // ── Capability composition (presets build, S2) ───────────────────────────
    // Every in-core capability is anchored by its self-sufficient
    // `capabilities/<cap>/install.ts` and composed here by a single 2-pass loop over the
    // active preset manifest — the dispersed per-capability register / gate blocks that
    // used to live here are gone (the migration is closed: 17/17).
    //   Pass 1 — declaration (introspection + gate) + facade globals (`registerGlobals`).
    //   Pass 2 — the gated lifecycle module of every installer that owns one.
    registerPresetDeclarations(
        preset,
        CapabilityRegistry,
        GeoLeaf as unknown as Record<string, unknown>
    );

    // Pass 2 registers every capability module; each one carries its own gate, evaluated
    // inside its `init()` — i.e. below, once `effectiveCfg` holds the profile (socle-init 9.2).
    // This pass no longer reads any config: it used to be handed `toCapConfig(baseCfg)`, and
    // baseCfg is pre-merge, which is exactly why a profile could not switch a capability on.
    if (!_registry.isInitialized()) {
        registerPresetModules(preset, CapabilityRegistry, _registry);
    }
    // ─────────────────────────────────────────────────────────────────────────

    // ── Load profile resources BEFORE registry.init so modules receive ───────
    // the complete merged config (profile JSON included) at init() time.
    let effectiveCfg = await _loadProfileStep(
        GeoLeaf,
        baseCfg,
        AppLog,
        _pm,
        _cancelled,
        selected.remembered
    );
    if (effectiveCfg === PROFILE_GONE) {
        effectiveCfg = await _openDefaultProfile(ctx, selected, {
            request: { ...configSource, profileId: declaredInline },
            env: { AppLog, _pm, cancelled: _cancelled },
        });
    }
    if (effectiveCfg === null) return;

    // K-12 — an in-core capability the merged config names and the bundle lacks becomes a fact
    // on `GeoLeaf.Capabilities`: after pass 1 (declarations known) and the profile merge.
    declareConfiguredAbsences(effectiveCfg);

    // The interface language, known once the profile is merged. Before the hook, which may show a
    // sign-in window; after it, since it may change `ui.language` — a no-op when it did not.
    const stepEnv: BootStepEnv = { AppLog, _pm, cancelled: _cancelled };
    if (!(await _languageStep(stepEnv))) return;

    // ── beforeBoot hook (A.5.1): auth gate before map creation ──────────────
    // Receives the merged profile config. Throwing aborts boot.
    if (!(await _beforeBootStep(GeoLeaf, effectiveCfg, AppLog, _cancelled))) return;
    if (!(await _languageStep(stepEnv))) return;
    // ─────────────────────────────────────────────────────────────────────────

    // ── registry.init() is the sole runtime orchestrator. ────────────────────
    // Modules receive the complete merged config; CoreMapModule.init() creates
    // the map, UIModule.init() wires UI + features and arms the reveal. `geoleaf:app:ready`
    // fires AFTER every module's init(): from theme-engine's `geoleaf:theme:applied` on a
    // themed profile, from the release just below the call otherwise.
    await _registryStep(ctx, effectiveCfg, stepEnv);
    // ─────────────────────────────────────────────────────────────────────────
}
