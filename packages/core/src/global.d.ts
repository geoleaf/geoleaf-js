/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Canonical ambient declarations for GeoLeaf's runtime globals.
 *
 * Single source of truth — supersedes the former competing declarations:
 *  - `GeoLeafNamespace` (was in `modules/built-in/ui/ui-api.ts`)
 *  - `GeoLeafGlobal` + `const GeoLeaf` (was in `modules/utils/general/dom-helpers.ts`)
 *  - `GeoLeafGlobal` (was local in `capabilities/legend/public-api.ts`)
 *
 * The `GeoLeaf` namespace is assembled incrementally across the B1→B11 boot phases
 * (and varies with which plugins are loaded), so most members are optional. No
 * declaration here ends with a `[key: string]: unknown` index signature any more: a
 * name a facade does not carry is a compile error, and a member that becomes public
 * is NAMED, typed from the facade that mounts it — never widen back to `any`.
 */

export {};

declare global {
    /** Event-delegation helper exposed on `GeoLeaf.Utils.events`. */
    interface GeoLeafUtilsEvents {
        on: (
            target: EventTarget | null,
            event: string,
            handler: EventListenerOrEventListenerObject,
            options?: boolean | AddEventListenerOptions,
            label?: string
        ) => number | null;
        off?: (id: number) => boolean;
    }

    /**
     * Canonical structural view of `GeoLeaf.ThemeSelector` — the themes of the map
     * (in-core `theme-selector` capability, mounted by its installer).
     *
     * PROMOTED here from `capabilities/permalink/permalink-types.ts`, which had written
     * the only view of this surface for its own use; that module now aliases this
     * one rather than keeping a second, quietly divergent copy — its `getCurrentTheme`
     * declared `string | undefined` where `_state.currentTheme` is `string | null`
     * (theme-selector-state.ts), so `null` was outside the declared type at the one
     * call site that reads it.
     *
     * Every member of the measured surface is named, typed from the capability's facade.
     */
    interface GeoLeafThemeSelector {
        /** Active theme id, or `null` before a theme is applied. */
        getCurrentTheme?: () => string | null | undefined;
        /**
         * Applies a theme by id (resolves once the theme is loaded and applied). A theme that
         * declares a `view` moves the camera to it; `keepView` leaves the camera where it is;
         * `quiet` shows no message once it is applied.
         */
        setTheme?: (
            themeId: string,
            options?: { keepView?: boolean; quiet?: boolean }
        ) => Promise<void>;
        /** Forgets the themes: the next `init()` starts from nothing. */
        destroy?: GeoLeafThemeSelectorFacade["destroy"];
        /** The primary themes of the active profile. */
        getPrimaryThemes?: GeoLeafThemeSelectorFacade["getPrimaryThemes"];
        /** The secondary themes of the active profile. */
        getSecondaryThemes?: GeoLeafThemeSelectorFacade["getSecondaryThemes"];
        /** The themes the interface offers: those of the groups the profile leaves enabled. */
        getOfferedThemes?: GeoLeafThemeSelectorFacade["getOfferedThemes"];
        /** Every theme of the active profile. */
        getThemes?: GeoLeafThemeSelectorFacade["getThemes"];
        /** Loads the themes of a profile. */
        init?: GeoLeafThemeSelectorFacade["init"];
        /** Whether the themes of a profile are loaded. */
        isInitialized?: GeoLeafThemeSelectorFacade["isInitialized"];
        /** Activates the next secondary theme. */
        nextTheme?: GeoLeafThemeSelectorFacade["nextTheme"];
        /** Activates the previous secondary theme. */
        previousTheme?: GeoLeafThemeSelectorFacade["previousTheme"];
    }

    /**
     * The types of the namespaces the PLUGINS mount — an augmentable registry.
     *
     * The core declares those namespaces (`GeoLeaf.Table`, `GeoLeaf.Editor`…) and cannot type
     * them: it never imports a plugin (`no-plugin-in-core`). A plugin's own declarations add
     * one member here, named after its namespace:
     *
     * ```ts
     * declare global {
     *     interface GeoLeafPluginApis {
     *         Table: TableApi;
     *     }
     * }
     * ```
     *
     * and `GeoLeaf.Table` is then typed for whoever installs that plugin. A namespace nobody
     * augmented stays `unknown` — reachable, never callable — which is what it was before.
     *
     * ⚠️ Augmenting `GeoLeafGlobal` directly does not work: redeclaring `Table` with another
     * type is refused (TS2717), and `skipLibCheck` silences the refusal while keeping the
     * first declaration — the augmentation would have no effect and say nothing.
     */
    interface GeoLeafPluginApis {}

    /** The type a plugin registered for its namespace `K`, or `unknown` when none did. */
    type GeoLeafPluginApi<K extends string> =
        GeoLeafPluginApis extends Record<K, infer Api> ? Api : unknown;

    /**
     * `GeoLeaf.Utils` as the kernel mounts it — what the members named on the namespace's
     * `Utils` are typed from. A type alone.
     */
    type GeoLeafUtilsNamespace = import("./utils/general/utils-namespace.js").UtilsNamespace;

    /**
     * `GeoLeaf.Config` as the kernel builds it — what the members named on the namespace's `Config` are typed from. A type alone.
     */
    type GeoLeafConfigFacade =
        import("./kernel/config/geoleaf-config/config-types.js").ConfigFacade;

    /**
     * `GeoLeaf.GeoJSON` as the kernel mounts it — what the members named on the namespace's `GeoJSON` are typed from. A type alone.
     */
    type GeoLeafGeoJSONFacade = typeof import("./kernel/geojson/core.js").GeoJSONCore;

    /**
     * The plugin registry as the kernel mounts it on `GeoLeaf.plugins` — what its named members are typed from. A type alone.
     */
    type GeoLeafPluginRegistry = typeof import("./kernel/api/plugin-registry.js").PluginRegistry;

    /**
     * `GeoLeaf.Notifications` as the `toast-renderer` capability mounts it — what its named members are typed from. A type alone.
     */
    type GeoLeafNotificationsFacade =
        typeof import("./capabilities/toast-renderer/public-api.js").Notifications;

    /**
     * The themes of the map as the `theme-selector` capability mounts it — what the members of {@link GeoLeafThemeSelector} are typed from. A type alone.
     */
    type GeoLeafThemeSelectorFacade =
        typeof import("./capabilities/theme-selector/theme-selector.js").ThemeSelector;

    /**
     * `GeoLeaf.Legend` as the `legend` capability mounts it — what its named members are typed from. A type alone.
     */
    type GeoLeafLegendFacade = typeof import("./capabilities/legend/legend.js").Legend;

    /**
     * `GeoLeaf.Security` as the kernel mounts it — what its named members are typed from. A type alone.
     */
    type GeoLeafSecurityNamespace = typeof import("./kernel/security/index.js").Security;

    /**
     * `GeoLeaf.DOMSecurity` as the kernel mounts it — what its named members are typed from. A type alone.
     */
    type GeoLeafDOMSecurityNamespace =
        typeof import("./kernel/security/dom-security.js").DOMSecurity;

    /**
     * The IndexedDB engine as the offline capability builds it — what the relays named on
     * {@link GeoLeafStorageDB} are typed from. A type alone: nothing is imported at run time.
     */
    type GeoLeafStorageEngine = typeof import("./capabilities/offline/db/indexeddb.js").IndexedDB;

    /**
     * `GeoLeaf.Storage.DB` — the IndexedDB engine, as far as the namespace names it.
     *
     * Hoisted so that `DB` and its lower-case alias `db` are ONE declaration: derived from the
     * façade's getter, `db` would not carry `listPendingEdits`, and the two would disagree.
     */
    interface GeoLeafStorageDB {
        /**
         * The edits still owed or set aside, oldest first — `state` says which. An entry
         * set aside (`state: "quarantined"`) also says why: `quarantine` is the motive,
         * `quarantineStatus` the HTTP status of the refusal when a server caused it. Only the
         * active profile's edits, unless `allProfiles: true` — then each says whose it is
         * (`profileId`, absent on an edit captured before core 3.18.0). `heldForOwner` marks an
         * edit that waits for the session of the person who made it, somebody else holding the
         * one open now.
         */
        listPendingEdits?(options?: { readonly allProfiles?: boolean }): Promise<
            Array<{
                entryId: string;
                kind: string;
                layerId: string;
                localId: string;
                state: string;
                createdAt: number;
                feature: unknown;
                quarantine?: import("./contracts/sync.contract.js").QuarantineReason;
                quarantineStatus?: number;
                profileId?: string;
                heldForOwner?: true;
            }>
        >;
        /*
         * The relays a caller outside the engine reads. Each is typed FROM the engine, never
         * rewritten here: a consumer that declared its own view of one of them could pass an
         * argument the engine does not take — a status written as a string where an object
         * is read, a `null` where a profile is declared — and no compiler stood between the
         * two. A view is now a `Pick` of this interface, or it is not checked.
         */
        /** A cached layer record by id. */
        getLayer?: GeoLeafStorageEngine["getLayer"];
        /** Caches a layer's payload under a profile — `null` when the layer belongs to none. */
        cacheLayer?: GeoLeafStorageEngine["cacheLayer"];
        /** Removes a cached layer. */
        removeLayer?: GeoLeafStorageEngine["removeLayer"];
        /** Every cached layer of a profile. */
        getLayersByProfile?: GeoLeafStorageEngine["getLayersByProfile"];
        /** What the stores hold, and the quota they are held against. */
        getStorageStats?: GeoLeafStorageEngine["getStorageStats"];
        /** Stores an image awaiting its upload. */
        storeImageLocally?: GeoLeafStorageEngine["storeImageLocally"];
        /** One stored image, by id. */
        getLocalImage?: GeoLeafStorageEngine["getLocalImage"];
        /** The images whose upload is still owed. */
        getPendingImages?: GeoLeafStorageEngine["getPendingImages"];
        /** Whether a stored image may leave under the session open now. */
        mayUploadImage?: GeoLeafStorageEngine["mayUploadImage"];
        /** Records the outcome of an upload — `status` is an object, never a string. */
        updateImageUploadStatus?: GeoLeafStorageEngine["updateImageUploadStatus"];
        /** Records which entity a stored image belongs to. */
        bindLocalImage?: GeoLeafStorageEngine["bindLocalImage"];
        /** Reclaims the images the server has acknowledged. */
        cleanUploadedImages?: GeoLeafStorageEngine["cleanUploadedImages"];
        /** Opens the IndexedDB connection, or resolves with the one already open. */
        init?: GeoLeafStorageEngine["init"];
        /** The sync tallies of the given layers, for the active profile, or `null` when the modules are absent. */
        getSyncCounts?: GeoLeafStorageEngine["getSyncCounts"];
        /** Removes the synchronised, re-pullable entities and spares those an outbox entry still claims. */
        purgeCachedFeatures?: GeoLeafStorageEngine["purgeCachedFeatures"];
    }

    /**
     * Local shortcut to the contract of the eleven top-level methods.
     *
     * `GeoLeafGlobal` references them member by member (`init?: GeoLeafTopLevelApi["init"]`)
     * rather than via `extends`: the repo's AST readers only iterate declared members, and
     * an inherited member would vanish from the view of every namespace gate.
     */
    type GeoLeafTopLevelApi = import("./contracts/top-level-api.contract.js").GeoLeafTopLevelApi;

    /**
     * `GeoLeaf.UI` — the kernel UI façade.
     *
     * ## Why a hand-written interface, and not a `typeof import(...)`
     *
     * `kernel/ui/ui-api.ts` does `const UI = _g.GeoLeaf.UI;` then re-exports it: the
     * exported value IS the namespace member. A `typeof import("./api/geoleaf.ui.js").UI`
     * is therefore structurally circular — measured, `tsc` emits `TS7022` then `TS2303`.
     * Most probably the reason this member used to be declared `Record<string, unknown>`:
     * the easy form does not compile.
     *
     * That is no reason to type nothing. The facade is mounted by mutation from ~10
     * modules; the 24 members below were read off the real assignment sites, and the named
     * interface breaks the cycle by depending on no value.
     *
     * ## The `[key: string]: unknown` tail is REMOVED (09/08/2026)
     *
     * ⚠️ **The motive that justified it here was false.** It said "`boot-core.ts` and
     * `init-features.ts` still set members outside this list". Measured: those two files
     * set **no** member on `GeoLeaf.UI` — their only `ui.` occurrences are config reads
     * (`init-features.ts`). The 6 genuinely missing members came from
     * `globals/globals.ui.ts` and the `offline-ui` plugin; they are declared below, read
     * off their assignment sites.
     *
     * **What the tail cost.** It made **any invented member** `unknown` — hence
     * indistinguishable from a real untyped one. `GeoLeaf.UI.toggleFilterPanel(true)` was
     * taught by the `@example` of `api/geoleaf.ui.ts` although that identifier never
     * existed in the repo, and the three documentation gates came out green on it.
     * Measured on 31/07/2026 (mutation `GeoLeaf.UI.cetteApiNExistePas("dark")` →
     * **GREEN**), with the conclusion: the benefit of compiling the examples grows with
     * the namespace's typing, and not otherwise.
     * Tail removed, a phantom member yields TS2339, which `typecheck-docs-examples.cjs`
     * knows.
     *
     * **No assignment site breaks**: `globals.ui.ts` writes through
     * `_gl.UI as Record<string, unknown>`, `cache-button.ts` through its own cast, and
     * `ui.module.ts` reads through the dynamic helper `member(obj: unknown, …)`.
     */
    interface GeoLeafUIFacade {
        /** Orchestrator version tag, set by `ui-api.ts`. */
        VERSION?: string;
        /** Build tag, set by `ui-api.ts`. */
        BUILD?: string;
        /** Boots the UI kernel: the theme, and the button of the page that switches it. */
        init?: (options?: {
            map?: unknown;
            mapContainer?: HTMLElement;
            filterContainer?: HTMLElement;
            buttonSelector?: string;
            autoInitOnDomReady?: boolean;
            config?: unknown;
        }) => unknown;
        /** Availability report for the UI sub-modules. */
        getModuleStatus?: () => unknown;

        // Theme — thin re-bindings of `GeoLeaf._UITheme` (ui-api.ts:...).
        /**
         * Applies a theme by name.
         *
         * Sets the theme classes on `<body>` and `#geoleaf-map`, then dispatches
         * `geoleaf:ui-theme-changed`. ⚠️ Always prefer this over touching the CSS classes
         * directly — a manual `classList.add("gl-theme-dark")` skips the event, so anything
         * listening for the change never learns of it.
         *
         * @example
         * ```js
         * GeoLeaf.UI.applyTheme("dark");
         * ```
         */
        applyTheme?: (...args: unknown[]) => unknown;
        /** Alias of {@link GeoLeafUIFacade.applyTheme} — the SAME reference, by design. */
        setTheme?: (...args: unknown[]) => unknown;
        /**
         * The theme currently applied.
         *
         * @example
         * ```js
         * const theme = GeoLeaf.UI.getCurrentTheme(); // "dark"
         * ```
         */
        getCurrentTheme?: () => string;
        /** Applies the theme declared in the profile configuration. Called during boot. */
        initAutoTheme?: (...args: unknown[]) => unknown;
        /**
         * Wires a theme-toggle button, located by the configured `buttonSelector`.
         */
        initThemeToggle?: (...args: unknown[]) => unknown;
        /**
         * Switches to the other theme and applies it.
         *
         * @example
         * ```js
         * GeoLeaf.UI.toggleTheme(); // switches to "light"
         * ```
         */
        toggleTheme?: (...args: unknown[]) => unknown;

        // Notifications — bound methods of `GeoLeaf._UINotifications`.
        /**
         * The notification renderer, reachable through the UI façade.
         *
         * ⚠️ Typed `Record<string, unknown>`, so nothing here is arity-checked — the real
         * surface is the one documented on `NotificationSystem`. The `unknown`-typed
         * remainder only ever shrinks — never widened back.
         *
         * @example
         * ```js
         * GeoLeaf.UI.Notifications.success("Données chargées !");
         * GeoLeaf.UI.Notifications.error("Erreur réseau", 8000);
         * ```
         */
        Notifications?: Record<string, unknown>;
        /** Shows a toast of an explicit type. Bound form of `Notifications.show`. */
        showNotification?: (...args: unknown[]) => unknown;
        /** Shows a success toast. Bound form of `Notifications.success`. */
        showSuccess?: (...args: unknown[]) => unknown;
        /** Shows an error toast. Bound form of `Notifications.error`. */
        showError?: (...args: unknown[]) => unknown;
        /** Shows a warning toast. Bound form of `Notifications.warning`. */
        showWarning?: (...args: unknown[]) => unknown;
        /** Shows an informational toast. Bound form of `Notifications.info`. */
        showInfo?: (...args: unknown[]) => unknown;
        /** Dismisses every visible toast and empties the queue. */
        clearNotifications?: (...args: unknown[]) => unknown;

        // ── The 6 members the tail used to cover, declared on 09/08/2026 ─────────────────
        // Read off their assignment sites, not guessed. Without them, removing the tail
        // would replay a collateral already paid once: members properly mounted at
        // runtime, become unreachable at the type level.

        /**
         * Rich toast surface — the KERNEL one, mounted by `globals/globals.ui.ts`.
         *
         * Distinct from {@link GeoLeafUIFacade.Notifications}: `notify` is the anchor-B2
         * adapter that reads the renderer back lazily, so a build without the
         * `toast-renderer` capability degrades to a silent no-op instead of throwing.
         *
         * ⚠️ Optional chaining is not cosmetic here: without a writer the member is
         * absent, and `GeoLeaf.UI.notify.success(…)` throws. It is also what avoids
         * adding a baseline entry to `typecheck-docs-examples`.
         *
         * @example
         * ```js
         * GeoLeaf.UI.notify?.success?.("Couche enregistrée");
         * ```
         */
        notify?: {
            info?: (msg: string, opts?: number | Record<string, unknown>) => unknown;
            warn?: (msg: string, opts?: number | Record<string, unknown>) => unknown;
            error?: (msg: string, opts?: number | Record<string, unknown>) => unknown;
            success?: (msg: string, opts?: number | Record<string, unknown>) => unknown;
            dismiss?: (id: HTMLElement) => unknown;
        };
        /**
         * Opens a panel by its id, **without toggling** — called twice with the same id, it leaves
         * the panel open.
         *
         * @example
         * ```js
         * GeoLeaf?.UI?.openPanel("layers"); // true
         * GeoLeaf?.UI?.openPanel("layers"); // true — not a toggle
         * ```
         */
        openPanel?: typeof import("./kernel/ui/shell/shell.js").openShellPanel;
        /**
         * Closes the panel named, or every panel when none is. A no-op when it is not open.
         *
         * @example
         * ```js
         * GeoLeaf?.UI?.closePanel();
         * ```
         */
        closePanel?: typeof import("./kernel/ui/shell/shell.js").closeShellPanel;
        /**
         * The id of the open panel, or `null`.
         *
         * @example
         * ```js
         * GeoLeaf?.UI?.openPanel("legend");
         * GeoLeaf?.UI?.getOpenPanel(); // "legend"
         * ```
         */
        getOpenPanel?: typeof import("./kernel/ui/shell/shell.js").getOpenShellPanel;

        /** Every panel shown, when several are open together. */
        getOpenPanels?: typeof import("./kernel/ui/shell/shell.js").getOpenShellPanels;

        /** Lays the interface around the map. Called again, it replaces the one there was. */
        initShell?: typeof import("./kernel/ui/shell/shell.js").initShell;
        /** Takes the interface off the page, and gives back every element it held. */
        destroyShell?: typeof import("./kernel/ui/shell/shell.js").destroyShell;
        /** Declares a tool of the map: one runs at a time, its options drawn by the interface. */
        registerMapTool?: typeof import("./kernel/ui/map-tools.js").registerMapTool;
        /** Starts a tool, after stopping the one that runs. */
        openMapTool?: typeof import("./kernel/ui/map-tools.js").openMapTool;
        /** Stops the running tool, asking first when an input would be lost. */
        closeMapTool?: typeof import("./kernel/ui/map-tools.js").closeMapTool;
        /** The identifier of the running tool, or `null`. */
        getOpenMapTool?: typeof import("./kernel/ui/map-tools.js").getOpenMapTool;
        /** Draws a menu to try it, or the profile's again when none is given. Nothing is saved. */
        setMenu?: typeof import("./kernel/ui/shell/shell.js").setShellMenu;
        /** The functions the interface draws, in the order of the screen. Nothing moves. */
        listFunctions?: typeof import("./kernel/ui/shell/shell.js").listShellFunctions;
        /** Brings the button of a function on screen; `release()` puts things back. */
        revealFunction?: typeof import("./kernel/ui/shell/shell.js").revealShellFunction;

        /**
         * Declares a panel to the interface, which shows it in a side pane, in the bottom pane or
         * in a sheet, as the width allows.
         *
         * The interface ADOPTS the element named by `selector`: it moves the node, and puts it
         * back where it came from when it leaves. Register before or after boot.
         *
         * @example
         * ```js
         * GeoLeaf?.UI?.registerPanelPane({
         *     id: "routing",
         *     labelKey: "routing.toolbar.button",
         *     selector: ".gl-routing-panel",
         * });
         * ```
         */
        registerPanelPane?: typeof import("./kernel/ui/panel-panes.js").registerPanelPane;

        /**
         * Opens a declared panel, at any width. `false` when no interface can show it.
         *
         * @example
         * ```js
         * GeoLeaf?.UI?.openPane("routing"); // true at any width
         * ```
         */
        openPane?: typeof import("./kernel/ui/panel-panes.js").openPane;

        /** Closes the declared panel named, or every panel when none is. */
        closePane?: typeof import("./kernel/ui/panel-panes.js").closePane;

        /**
         * Sets the height of the open sheet: `"peek"` leaves its head alone on screen, so the map
         * can be read; `"half"` is the height it opens at; `"full"` takes the screen.
         *
         * ⚠️ Resolves `false` when no sheet is open — always the case on a wide screen.
         *
         * @example
         * ```js
         * // Lower the sheet to show what the map has just framed.
         * GeoLeaf?.UI?.setPaneSize?.("peek").then((lowered) => {
         *     if (lowered) console.log("only the head of the sheet is on screen");
         * });
         * ```
         */
        setPaneSize?(size: "peek" | "half" | "full"): Promise<boolean>;

        /**
         * Turns the immersive UI mode on or off — strips the chrome the kernel owns, and
         * optionally asks for browser fullscreen.
         *
         * @example
         * ```js
         * GeoLeaf?.UI?.setImmersive(true, { fullscreen: true });
         * ```
         */
        setImmersive?: typeof import("./kernel/ui/immersive.js").setImmersive;

        /** Whether the document is currently in immersive mode. */
        isImmersive?: typeof import("./kernel/ui/immersive.js").isImmersive;
        /**
         * Offline cache button — mounted by the `offline-ui` PLUGIN
         * (`ui/cache-button.ts`), read by `app/boot-modules/ui.module.ts`.
         *
         * ⚠️ Typed STRUCTURALLY on purpose. The `no-plugin-in-core` rule
         * (`scripts/verify-core-standalone.cjs`) forbids the core to name
         * `@geoleaf-plugins/*`: a `typeof import(...)` is unavailable here, and that is
         * not a shortcut but the architecture boundary. The member stays optional — a
         * build without the plugin has no writer.
         */
        CacheButton?: {
            init?: (map: unknown, cfg: Record<string, unknown>) => unknown;
            /** `{ mode: "simple" }` opens the field window; default `"full"` (offline-ui ≥ 1.8.0). */
            openModal?: (options?: { mode?: "simple" | "full" }) => unknown;
            closeModal?: () => unknown;
            Modules?: Record<string, unknown>;
        };
    }

    /**
     * `GeoLeaf.Baselayers` and its alias `GeoLeaf.BaseLayers`.
     *
     * ⚠️ ONE alias, ONE type. `globals.api.ts` assigns the SAME reference to both names;
     * declaring them separately would let the two drift with nothing to notice — both names sit
     * in the post-boot oracle, so the namespace gates are satisfied by their mere presence.
     */
    type GeoLeafBaselayersFacade = typeof import("./api/geoleaf.baselayers.js").Baselayers;

    /** `GeoLeaf.Events` and its lowercase alias `GeoLeaf.events` — same reference, one type. */
    type GeoLeafEventsFacade = typeof import("./api/geoleaf.events.js").Events;

    /**
     * `GeoLeaf.API` — the seven constructors assembled as an object literal by
     * `globals.api.ts`.
     *
     * Written out rather than pointed at `contracts/api.contract.ts`'s
     * `IGeoLeafAPIConstructors`: that one declares only the three Phase-7 aliases, so
     * referencing it would have typed under half the object while looking complete.
     */
    interface GeoLeafApiConstructors {
        Controller?: typeof import("./kernel/api/controller.js").APIController;
        FactoryManager?: typeof import("./kernel/api/factory-manager.js").APIFactoryManager;
        InitializationManager?: typeof import("./kernel/api/initialization-manager.js").APIInitializationManager;
        ModuleManager?: typeof import("./kernel/api/module-manager.js").APIModuleManager;
        /** Phase-7 alias — `controller.js._getManagerClass()` looks the managers up by these. */
        APIModuleManager?: typeof import("./kernel/api/module-manager.js").APIModuleManager;
        APIInitializationManager?: typeof import("./kernel/api/initialization-manager.js").APIInitializationManager;
        APIFactoryManager?: typeof import("./kernel/api/factory-manager.js").APIFactoryManager;
    }

    /**
     * Canonical shape of the global `GeoLeaf` namespace.
     * All members are optional (assembled at boot) and tolerate extra keys.
     */
    interface GeoLeafGlobal {
        /**
         * `GeoLeaf.DEBUG` — debug mode, set by the INTEGRATOR, never by the library.
         *
         * `getDebugMode()` reads it at call time, precisely so that setting
         * `window.GeoLeaf.DEBUG = true` after boot takes effect without a reload.
         *
         * ⚠️ It was missing from this contract until 19/08/2026, and the gap was invisible from
         * the inside: nothing here writes it, so no gate that watches what the library MOUNTS
         * could see it. An integrator following the accessor's own instruction got
         * `TS2339: Property 'DEBUG' does not exist on type 'GeoLeafGlobal'` — the top-level
         * index signature that used to absorb it is gone, deliberately, so a member only
         * reachable through it became unreachable. A read-only member of the public surface is
         * declared here or it does not exist for the consumer.
         */
        DEBUG?: boolean;
        /**
         * `GeoLeaf.UI` — the kernel UI facade.
         *
         * ⚠️ Long declared `Record<string, unknown>`, it was counted among the "typed"
         * members while verifying nothing: that type accepts any object and yields
         * `unknown` on every access, exactly like the tail it was supposed to replace.
         * HOST-06 (`check-namespace-typing-coverage.cjs`) found it, by refusing to count
         * an empty declaration as typing.
         *
         * ⚠️ `globals.ui.ts` sets `_gl.UI = {}` when absent: every member of
         * {@link GeoLeafUIFacade} is therefore optional. And its typing canNOT go through
         * `typeof import(...)` — the facade is self-mounted, the detail sits on the
         * interface.
         */
        UI?: GeoLeafUIFacade;
        _UITheme?: {
            initThemeToggle: (...args: unknown[]) => unknown;
            initAutoTheme: (...args: unknown[]) => unknown;
            toggleTheme: (...args: unknown[]) => unknown;
            applyTheme: (...args: unknown[]) => unknown;
            getCurrentTheme: () => string;
        };
        _UINotifications?: {
            show: (...args: unknown[]) => unknown;
            success: (...args: unknown[]) => unknown;
            error: (...args: unknown[]) => unknown;
            warning: (...args: unknown[]) => unknown;
            info: (...args: unknown[]) => unknown;
            clearAll: (...args: unknown[]) => unknown;
            enable: (...args: unknown[]) => unknown;
            disable: (...args: unknown[]) => unknown;
            getStatus: (...args: unknown[]) => unknown;
        };
        /** Public `GeoLeaf.Filter` facade — generic attribute filter capability (S5/S13). */
        Filter?: {
            /** Whether the capability is active — mirrors the `modules.filter.enabled` gate. */
            isEnabled(): boolean;
            /** The resolved filter configuration for the active profile. */
            getConfig(): unknown;
            /**
             * The panel's current selection, as a serialisable `{ fields }` state. A
             * `taxonomy` field lists its checked categories and sub-categories in `values`,
             * and names each checked sub-category's category in `subValues`.
             */
            getActiveFilter(): unknown;
            /** Writes a state back onto the panel's controls and applies it to the map, synchronously. */
            applyFilter(state: unknown): void;
            /** Re-reads the panel and applies it to the map now, without waiting for the auto-apply delay. */
            applyNow(): void;
            /** Clears every active filter and restores the unfiltered view. */
            reset(): void;
            /** Whether at least one filter is currently narrowing the view. */
            hasActiveFilters(): boolean;
            /** Proximity (radius-around-a-point) sub-filter. */
            proximity: {
                /** Sets the proximity radius, in kilometres. */
                setRadius(radiusKm: number): void;
                /**
                 * Toggles proximity mode. Returns the resulting state: `true` once the map is
                 * waiting for the user to place the centre point, `false` when switched off.
                 */
                toggle(
                    map: unknown,
                    radiusKm?: number,
                    options?: { onPointPlaced?: () => void }
                ): boolean;
            };
        };
        Config?: {
            get(key: string, def?: unknown): unknown;
            getAll(): Record<string, unknown>;
            /**
             * Enriched active profile. Its `layers` array carries the **complete** layer
             * configurations — unlike `getAllLayerConfigs()`, which is a whitelist
             * projection and carries neither `offline`, nor `data`, nor `write`.
             *
             * ⚠️ `Config.Profile` is NOT mounted here, although the `Config` module
             * carries it: measured in a browser. Go through `getActiveProfile()`.
             */
            getActiveProfile?(): Record<string, unknown> | null;
            /**
             * Drops the cached `themes.json` of a profile, so the next theme read goes back
             * to its source.
             *
             * Clears **one** profile when `profileId` is given, **all** of them otherwise —
             * and in both cases the in-flight loading promises too, so a reload started
             * before the call cannot repopulate the cache behind it.
             *
             * ⚠️ This is the cache of the theme **configuration**, not the IndexedDB cache of
             * layer data — that one is `GeoLeaf.ThemeCache`, a trap homonym.
             *
             * @param profileId - Profile to clear. Omit to clear every profile.
             *
             * @example
             * ```js
             * GeoLeaf?.Config?.clearThemesCache("reunion");
             * GeoLeaf?.Config?.clearThemesCache(); // every profile
             * ```
             */
            clearThemesCache(profileId?: string): void;
            /** The identifier of the active profile, or `null` when none is active. */
            getActiveProfileId: GeoLeafConfigFacade["getActiveProfileId"];
            /** The field mapping loaded with the active profile, or `null` when none was loaded. */
            getActiveProfileMapping: GeoLeafConfigFacade["getActiveProfileMapping"];
            /** Reads the configuration of one module, whole or by key, with a fallback when it is absent. */
            getModuleConfig: GeoLeafConfigFacade["getModuleConfig"];
            /** Reads one top-level section of the configuration, with a fallback when it is absent. */
            getSection: GeoLeafConfigFacade["getSection"];
            /** How the configuration was loaded, `"inline"` or `"url"`, or `null` before any is loaded. */
            getSource: GeoLeafConfigFacade["getSource"];
            /** Loads the configuration and brings the sub-modules up. */
            init: GeoLeafConfigFacade["init"];
            /** Whether a configuration has been loaded. */
            isLoaded: GeoLeafConfigFacade["isLoaded"];
            /** Whether the configuration's `data` section allows the active profile's point mapping to be applied; `true` unless it is switched off. */
            isProfilePoiMappingEnabled: GeoLeafConfigFacade["isProfilePoiMappingEnabled"];
            /** Loads the resources of the active profile and resolves with the merged configuration, even when the profile could not be fetched. */
            loadActiveProfileResources: GeoLeafConfigFacade["loadActiveProfileResources"];
            /** Fetches a JSON configuration and applies it. */
            loadUrl: GeoLeafConfigFacade["loadUrl"];
            /** Writes one field by dotted path, creating the intermediate objects. */
            set: GeoLeafConfigFacade["set"];
        };
        Utils?: {
            createElement?: (
                tag: string,
                props: Record<string, unknown>,
                ...children: unknown[]
            ) => HTMLElement;
            events?: GeoLeafUtilsEvents;
            /*
             * Five members a plugin reads through its host contract. The kernel mounts them
             * (`utils/general/utils-namespace.ts`) and they were typed `unknown`
             * while the host contract named their shape: two descriptions of one
             * member, one of them empty. Each is typed from the function the kernel mounts.
             * Optional like their neighbours: the namespace is assembled in steps at boot.
             */
            /** Applies a CSS declaration string property by property, through the CSSOM. */
            applyCssText?: GeoLeafUtilsNamespace["applyCssText"];
            /** A URL resolved against the allowed protocols, or `null` when its protocol is refused. */
            validateUrl?: GeoLeafUtilsNamespace["validateUrl"];
            /** The distance between two points, in kilometres. */
            getDistance?: GeoLeafUtilsNamespace["getDistance"];
            /** Date and size formatters. */
            Formatters?: GeoLeafUtilsNamespace["Formatters"];
            /** The DOM sanitisation helpers — the same object as `GeoLeaf.DOMSecurity`. */
            DOMSecurity?: GeoLeafUtilsNamespace["DOMSecurity"];
            /** The error logger: levels, and the entry points that record an error with its context. */
            ErrorLogger?: GeoLeafUtilsNamespace["ErrorLogger"];
            /** The class that tracks DOM listeners so they can be removed in one call. */
            EventListenerManager?: GeoLeafUtilsNamespace["EventListenerManager"];
            /** The error class the fetch helper throws, carrying the URL, the number of attempts, the failure type and the cause. */
            FetchError?: GeoLeafUtilsNamespace["FetchError"];
            /** The fetch helper: timeout, retry and JSON decoding on top of `fetch`. */
            FetchHelper?: GeoLeafUtilsNamespace["FetchHelper"];
            /** Nested-path readers and writers, grouped — the same functions as the top-level shortcuts. */
            ObjectUtils?: GeoLeafUtilsNamespace["ObjectUtils"];
            /** The performance profiler class. */
            PerformanceProfiler?: GeoLeafUtilsNamespace["PerformanceProfiler"];
            /** Map scale computation helpers. */
            ScaleUtils?: GeoLeafUtilsNamespace["ScaleUtils"];
            /** The class that tracks timers so they can be cleared in one call. */
            TimerManager?: GeoLeafUtilsNamespace["TimerManager"];
            /** Compares two entries by their `order` field, for `Array.prototype.sort`. */
            compareByOrder?: GeoLeafUtilsNamespace["compareByOrder"];
            /** Wraps a function so it runs once the calls have stopped for `wait` milliseconds. */
            debounce?: GeoLeafUtilsNamespace["debounce"];
            /** Returns a new object merging a source over a target, recursing into plain objects and replacing arrays; the target is not modified. */
            deepMerge?: GeoLeafUtilsNamespace["deepMerge"];
            /** Returns the given map when it is one, otherwise the first active map, or `null` when there is none. */
            ensureMap?: GeoLeafUtilsNamespace["ensureMap"];
            /** Fires an event on a map when the map can fire one; a no-op otherwise. */
            fireMapEvent?: GeoLeafUtilsNamespace["fireMapEvent"];
            /** The active profile as the configuration module resolves it. */
            getActiveProfile?: GeoLeafUtilsNamespace["getActiveProfile"];
            /** The logger the kernel uses. */
            getLog?: GeoLeafUtilsNamespace["getLog"];
            /** Reads a value by dotted path, or `null` when a hop is absent. */
            getNestedValue?: GeoLeafUtilsNamespace["getNestedValue"];
            /** The listener manager the kernel shares across modules. */
            globalEventManager?: GeoLeafUtilsNamespace["globalEventManager"];
            /** Whether every hop of a dotted path exists on an object. */
            hasNestedPath?: GeoLeafUtilsNamespace["hasNestedPath"];
            /** Merges an override object over defaults, without mutating either. */
            mergeOptions?: GeoLeafUtilsNamespace["mergeOptions"];
            /** Converts a point-of-interest record into a GeoJSON feature, or `null` when it has no id or no position. */
            poiToFeature?: GeoLeafUtilsNamespace["poiToFeature"];
            /** The first non-blank value among several dotted paths of an object, or `""` when none has one. */
            resolveField?: GeoLeafUtilsNamespace["resolveField"];
            /** Writes a value by dotted path, creating the intermediate objects. */
            setNestedValue?: GeoLeafUtilsNamespace["setNestedValue"];
            /** Wraps a function so it runs at most once per `limit` milliseconds. */
            throttle?: GeoLeafUtilsNamespace["throttle"];
            /** Parses a WKT geometry into its GeoJSON form, or `null` when it cannot be read. */
            wktToGeoJSON?: GeoLeafUtilsNamespace["wktToGeoJSON"];
        };
        DOMSecurity?: {
            setSafeHTML(element: HTMLElement, html: string): void;
            /** Writes text into an element, never as markup. */
            setTextContent: GeoLeafDOMSecurityNamespace["setTextContent"];
            /** Removes every child of an element. */
            clearElement: GeoLeafDOMSecurityNamespace["clearElement"];
            /** Removes every child of an element in one operation. */
            clearElementFast: GeoLeafDOMSecurityNamespace["clearElementFast"];
            /** Builds an SVG icon element from path data. */
            createSVGIcon: GeoLeafDOMSecurityNamespace["createSVGIcon"];
            /** Builds the named built-in SVG icon, or `null` when the name is unknown. */
            getIcon: GeoLeafDOMSecurityNamespace["getIcon"];
            /** The built-in icons by name: the SVG path data of each, on a 24 × 24 box. */
            SVG_ICONS: GeoLeafDOMSecurityNamespace["SVG_ICONS"];
        };
        Security?: {
            escapeHtml?: (s: unknown) => string;
            /** Escapes a string for use as an HTML attribute value. */
            escapeAttribute?: GeoLeafSecurityNamespace["escapeAttribute"];
            /** Resolves a URL and returns it when its protocol is allowed; throws otherwise. */
            validateUrl?: GeoLeafSecurityNamespace["validateUrl"];
            /** Checks a latitude and a longitude and returns them as a pair; throws when out of range. */
            validateCoordinates?: GeoLeafSecurityNamespace["validateCoordinates"];
            /** Whether a string carries markup that could execute. */
            containsDangerousHtml?: GeoLeafSecurityNamespace["containsDangerousHtml"];
            /** The text of an HTML string, with every tag removed. */
            stripHtml?: GeoLeafSecurityNamespace["stripHtml"];
            /** Creates an element with its text written as text and its attribute values escaped; attribute names and URLs are not checked. */
            createSafeElement?: GeoLeafSecurityNamespace["createSafeElement"];
            /** Parses an SVG string and returns a sanitised `SVGElement`, or `null` when it is malformed or its root is not SVG. */
            sanitizeSvgContent?: GeoLeafSecurityNamespace["sanitizeSvgContent"];
            /** Converts a value to a number and returns it, or `null` when it is not finite or falls outside the optional bounds. */
            validateNumber?: GeoLeafSecurityNamespace["validateNumber"];
            /** Parses an HTML string into a fragment that keeps the allowed tags only. */
            parseHtmlSafely?: GeoLeafSecurityNamespace["parseHtmlSafely"];
            /** Writes sanitised HTML into an element. */
            sanitizeHTML?: GeoLeafSecurityNamespace["sanitizeHTML"];
            /** Parses an XML string into a document; malformed XML yields a document holding a `parsererror` element, and a non-XML type throws a `TypeError`. */
            parseXml?: GeoLeafSecurityNamespace["parseXml"];
        };
        /**
         * Legend facade (`GeoLeaf.Legend`).
         *
         * ⚠️ The 8 members below were **implemented and documented** in
         * `capabilities/legend/legend.ts` — `@example` included — but **not declared
         * here**, hence absent from the `GeoLeafGlobal` page TypeDoc renders and an
         * integrator reads, until 11/08/2026.
         */
        Legend?: {
            /** Mounts the legend on a map. Returns `false` when mounting fails. */
            init(mapInstance: unknown, options?: Record<string, unknown>): boolean;
            /** Loads and renders a layer's legend entry, for a given style. */
            loadLayerLegend(layerId: string, styleId: string, layerConfig: unknown): void;
            /** Shows or hides a layer from the legend. */
            setLayerVisibility(layerId: string, visible: boolean): void;
            /** Keeps a layer's block out of the legend while it draws nothing, its switch untouched. */
            setLayerMuted(layerId: string, isMuted: boolean): void;
            /** Every layer the legend knows, indexed by identifier. */
            getAllLayers(): Map<string, unknown>;
            /** Hides the panel without unmounting it — layer state is preserved. */
            hideLegend(): void;
            /** Unmounts the panel and releases its listeners. */
            removeLegend(): void;
            /** Whether the panel is currently visible. */
            isLegendVisible(): boolean;
            /** Collapses or expands a layer's section. */
            toggleAccordion: (id: string) => void;
            /** Clears the overlay put up by `showLoadingOverlay`. */
            hideLoadingOverlay: GeoLeafLegendFacade["hideLoadingOverlay"];
            /** Covers the legend with a loading overlay while entries are being rebuilt. */
            showLoadingOverlay: GeoLeafLegendFacade["showLoadingOverlay"];
        };
        /** Taxonomy capability facade (in-core, gated by `modules.taxonomy`). */
        Taxonomy?: {
            isEnabled(): boolean;
            getIcons(): import("./capabilities/taxonomy/types.js").TaxonomyIconsConfig | null;
            getCategories(
                ref: string
            ): Record<string, import("./capabilities/taxonomy/types.js").TaxonomyCategory>;
            getFieldMappings(
                ref: string
            ): import("./capabilities/taxonomy/types.js").TaxonomyFieldMappings;
            /**
             * The `value → symbol` table of a given layer (empty when the layer declares
             * no taxonomy). Implemented and documented in
             * `capabilities/taxonomy/public-api.ts`, but not declared here until
             * 11/08/2026.
             */
            getLayerCategories(
                layerId: string
            ): Record<string, import("./capabilities/taxonomy/types.js").TaxonomyCategory>;
            /** Every taxonomy in use, with the layers it serves and the columns it reads there. */
            getBindings(): import("./capabilities/taxonomy/types.js").TaxonomyBinding[];
            /** Resolves a point's sprite icon, accounting for its category and tint. */
            resolvePoiIcon(
                poi: import("./capabilities/taxonomy/resolver.js").TaxonomyFeatureLike
            ): import("./capabilities/taxonomy/types.js").ResolvedIcon;
            /**
             * Every (icon × tint) pair the config references, so the MapLibre adapter can
             * rasterise and register them. Empty when nothing is tinted.
             */
            getIconVariants(): import("./capabilities/taxonomy/types.js").TaxonomyIconVariant[];
            /** MapLibre paint of a marker layer, or `null` when taxonomy does not apply. */
            resolveMarkerPaint(
                layerId: string,
                existingPaint: Record<string, unknown>
            ): Record<string, unknown> | null;
            /**
             * The `symbolId` of the icon to show next to a feature's TITLE on a
             * feature-info surface, honouring the per-surface `render` flags
             * (priority: subcategory → category → default).
             */
            resolveTitleIcon(
                layerId: string,
                feature: import("./capabilities/taxonomy/resolver.js").TaxonomyFeatureLike,
                surface: import("./capabilities/taxonomy/types.js").TaxonomySurface
            ): string | null;
            /** A field's badge style, or `null` when none applies. */
            resolveBadgeStyle(
                layerId: string,
                feature: import("./capabilities/taxonomy/resolver.js").TaxonomyFeatureLike,
                surface: import("./capabilities/taxonomy/types.js").TaxonomySurface,
                field: string
            ): import("./capabilities/taxonomy/types.js").ResolvedBadgeStyle | null;
            /**
             * Guarantees the active profile's SVG sprite (its `<symbol>` elements) is in
             * the DOM, so a `<use href="#…">` can reference it. Non-blocking and
             * idempotent — the loader deduplicates.
             */
            ensureSprite(): void;
        };
        _LegendControl?: { create: (opts: unknown) => unknown };
        _LegendGenerator?: {
            generateLegendFromStyle: (
                styleData: unknown,
                geometryType: string,
                taxonomyData: unknown,
                layer?: unknown
            ) => unknown;
        };
        /**
         * `GeoLeaf._LayerVisibilityManager` — internal, and **no longer the only route
         * to the visibility state**.
         *
         * 🔻 **The refusal written here on 2026-08 is OVERTURNED on 2026-09-04, and one
         * of its two reasons is why the replacement has the shape it has.** It read:
         *
         * 1. *"It would have removed no key"* — the core re-reads this manager through
         *    the global at 5 sites, so promoting it could not retire the key. **Still
         *    true, and it never was the question.** It answers "can we DELETE this?";
         *    what was asked is "does a consumer have a SUPPORTED route?". A published
         *    plugin of this repo — `plugin-table` — had none, and reached into an
         *    underscore key of the core to get one. The key stays; the reach is gone.
         *
         * 2. *"The shape is a trap, and publishing would engrave it"* — `getVisibilityState()`
         *    returns 6 fields, among them `current` (PHYSICAL visibility, which zoom
         *    forces to `false`) and `logicalState` (the user's intent); reading `current`
         *    to drive a toggle is a defect that was ALREADY committed once. **This one
         *    holds entirely, and it is the reason nothing of this shape was published.**
         *    It condemns the FORM, not the need. What went public instead is two NAMED
         *    booleans — `Layers.isVisible()` for the physical state, `Layers.isEnabled()`
         *    for the intent — which make the confusion unstateable at the call site
         *    rather than merely warned against. The 6-field object is still not public,
         *    and the irreversibility rule (subpaths are added, never removed) is what
         *    made publishing two accessors rather than one object the only safe move.
         *
         * De-facto readers outside the core: **none**. `plugin-table` moved to
         * `GeoLeaf.Layers.isVisible()` on 2026-09-04 (`panel.ts`, `table-layer.ts`).
         */
        _LayerVisibilityManager?: {
            getVisibilityState: (
                layerId: string
            ) => { current?: boolean; logicalState?: boolean } | null;
        };
        /**
         * `GeoLeaf.Sync` — the offline sync-handler registry seam (S14 Phase B).
         *
         * A **public API of fact**: it is how a data plugin pushes its offline
         * sync handler into the core (`@geoleaf-plugins/editor` does
         * `GeoLeaf.Sync.registerHandler("poi", EditorSyncHandler)` at its own `entry.ts`),
         * and the offline engine reads them back at replay time. It was reachable and
         * documented but typed NOWHERE — a third-party plugin integrated against
         * `unknown`. Mounted twice on purpose: `geoleaf.sync.ts` self-mounts at import
         * so a plugin can register before boot completes, and `offline/install.ts`
         * re-assigns the same singleton (Layer B).
         */
        Sync?: {
            /** Register (or replace) a handler under a stable id (e.g. `"poi"`). */
            registerHandler(
                id: string,
                handler: import("./kernel/shared/sync-handler-seam.js").SyncHandler
            ): void;
            /** The handler registered under `id`, or `undefined`. */
            getHandler(
                id: string
            ): import("./kernel/shared/sync-handler-seam.js").SyncHandler | undefined;
            /**
             * Registers a step to run BEFORE each outbox drain; `null` removes it.
             *
             * A DIFFERENT registry from {@link registerHandler}: a handler DRIVES a replay,
             * a step must FINISH before one. See `kernel/shared/drain-hooks-seam.ts`.
             */
            registerBeforeDrain(
                id: string,
                step: import("./kernel/shared/drain-hooks-seam.js").BeforeDrainStep | null
            ): void;
            /**
             * Registers the reader of the write session, which `Storage.preflight()` reports;
             * `null` removes it. One slot, the last registration wins. The reader tells the
             * session without renewing it; one that throws, or does not answer within two
             * seconds, leaves `session` at `null`. See `kernel/shared/session-reader-seam.ts`.
             */
            registerSessionReader(
                reader: import("./kernel/shared/session-reader-seam.js").SessionReader | null
            ): void;
            /**
             * Lists the origins this page may send its captures to; `null` removes the list.
             * Without one every origin a profile names is written to; with one, a layer whose
             * write address is on another origin is not writable. The page's own origin is
             * always accepted. See `kernel/shared/write-origins-seam.ts`.
             */
            setWriteOrigins(origins: readonly string[] | null): void;
            /**
             * Tells whether the page may send something to an address (absolute, or relative to
             * the document), by the list of `setWriteOrigins`: its origin is the page's own or is
             * listed. Without a list, every `http(s)` address is allowed.
             */
            isWriteOriginAllowed(address: string): boolean;
        };
        /** Theme switch bar — in-core `theme-selector` capability (see above). */
        ThemeSelector?: GeoLeafThemeSelector;
        /**
         * `GeoLeaf._VectorTiles` — the MVT policy seam published by the `vector-tiles`
         * installer. Internal (underscore), but read through the global by two kernel
         * modules that each wrote their own narrow `VectorTilesLike` — and the two were
         * DISJOINT (`loader-types.ts` declares `shouldUseVectorTiles` /
         * `loadVectorTileLayer`, `layer-manager/style.ts` declares `updateLayerStyle`),
         * so neither described the seam. Typed here as the capability's own export, the
         * only shape that covers both.
         */
        _VectorTiles?: typeof import("./capabilities/vector-tiles/vector-tiles.js").VectorTiles;
        /**
         * `GeoLeaf._RasterLayer` — the raster-layer seam published by the `raster-layer`
         * installer. Same mechanism as `_VectorTiles`: read back lazily by the GeoJSON loader,
         * which refuses a `data.raster` layer by name when a build leaves the capability out,
         * and by the layer manager's opacity slider.
         */
        _RasterLayer?: typeof import("./capabilities/raster-layer/raster-layer.js").RasterLayer;
        /**
         * `GeoLeaf._Cluster` — the bag of PURE resolvers the `cluster` installer
         * publishes for the GeoJSON loader. Same mechanism as `_VectorTiles` just above,
         * and the same motive: a build that leaves the capability out has **no writer**,
         * the loader falls back to `{ shouldCluster: false }`, and the core imports
         * nothing statically.
         *
         * ⚠️ This is NOT the whole module: the installer writes only two members
         * (`install.ts`). Typing them via `typeof import(...)` keeps them tied to the
         * SOURCE — a signature hand-copied here would drift with nothing saying so, which
         * is exactly the defect `_VectorTiles` documents for its two disjoint local
         * views.
         *
         * 📌 The reader's local view, `ClusterResolversLike` (`loader/loader-types.ts`),
         * widens `def`/`geojsonData` to `unknown` and COPIES the return shape. It agrees
         * with the source as of 20/10/2026 — `ClusterStrategyResult` is indeed
         * `{ shouldCluster }` — but nothing holds it there: the
         * local-views guard compares NAMES, not SHAPES, and says so.
         */
        _Cluster?: {
            getClusteringStrategy: typeof import("./capabilities/cluster/strategy.js").getClusteringStrategy;
            applyGeoJSONClusterOptions: typeof import("./capabilities/cluster/options.js").applyGeoJSONClusterOptions;
        };
        Introspection?: import("./contracts/introspection.contract.js").IIntrospectionAPI;
        /** Capability-unavailable bus — `declareUnavailable` / `onUnavailable`. */
        Capabilities?: import("./contracts/capability.contract.js").ICapabilitiesAPI;
        Layers?: import("./contracts/layer-data.contract.js").LayerDataApi;
        /** In-core geolocation capability seam (GPS state + config helpers). */
        Geolocation?: import("./capabilities/geolocation/public-api.js").GeolocationPublicApi;

        // ── The 11 capability facades mounted on the namespace ──
        //
        // They all fell into the `[key: string]: unknown` tail: `GeoLeaf.Scale.show()`
        // checked no better than `GeoLeaf.Scale.nimportequoi()`. `Geolocation` above was
        // the only precedent — this batch generalises it to the other ten.
        //
        // Four deviate from the `capabilities/<name>/public-api.js` pattern, and the
        // pre-flight found them one by one rather than assuming:
        //   • `Share` is not a top-level capability — it lives under `permalink/`;
        //   • `NotificationSystem` is a CLASS, mounted from `toast-renderer/renderer/`,
        //     a directory whose name does not resemble the key;
        //   • `FeatureInfoPublicApi` is declared in `types.ts`, not re-exported by its
        //     facade;
        //   • `PWA` and `Permalink` have NO named public type. They take
        //     `typeof import(...)` of the value: the compiler infers the exact shape,
        //     which is precise, not a compromise. `pwa/public-api.ts` explicitly
        //     motivates its refusal of a `PWAPublicApi` — we do not fabricate one in
        //     passing.
        //     ⚠️ This list named `Cluster` too until 2026-09-01, three lines above the
        //     declaration that already imported `ClusterPublicApi`. A comment that
        //     contradicts the code it introduces is worse than none: it is read as the
        //     rule and the code as the exception. Verify before adding a name here —
        //     `grep -n 'PublicApi' capabilities/<id>/public-api.ts`.

        /** Branding overlay (logo, attribution) — `GeoLeaf.Branding`. */
        Branding?: import("./capabilities/branding/public-api.js").BrandingPublicApi;
        /** POI clustering controls — `GeoLeaf.Cluster`. */
        Cluster?: import("./capabilities/cluster/public-api.js").ClusterPublicApi;
        /** Coordinate readout control — `GeoLeaf.Coordinates`. */
        Coordinates?: import("./capabilities/coordinates/public-api.js").CoordinatesPublicApi;
        /** Feature detail panel — `GeoLeaf.FeatureInfo`. Type declared in `types.ts`. */
        FeatureInfo?: import("./capabilities/feature-info/types.js").FeatureInfoPublicApi;
        /** Map labels toggle + renderer — `GeoLeaf.Labels`. */
        Labels?: import("./capabilities/labels/public-api.js").LabelsPublicApi;
        /** Toast/notification CLASS mounted by the `toast-renderer` installer. */
        NotificationSystem?: typeof import("./capabilities/toast-renderer/notifications.js").NotificationSystem;
        /** PWA install/update manager — `GeoLeaf.PWA`. No named public type, see above. */
        PWA?: typeof import("./capabilities/pwa/public-api.js").PWA;
        /** URL state serialisation — `GeoLeaf.Permalink`. No named public type. */
        Permalink?: typeof import("./capabilities/permalink/public-api.js").Permalink;
        /** Scale bar control — `GeoLeaf.Scale`. */
        Scale?: import("./capabilities/scale/public-api.js").ScalePublicApi;
        /** Attribute join — reports, and class bounds for graduated styles — `GeoLeaf.Join`. */
        Join?: import("./capabilities/join/public-api.js").JoinPublicApi;

        /** Data-profile selector — `GeoLeaf.ProfileSwitcher`. */
        ProfileSwitcher?: import("./capabilities/profile-switcher/public-api.js").ProfileSwitcherPublicApi;
        /** UI language selector — `GeoLeaf.LanguageSwitcher`. */
        LanguageSwitcher?: import("./capabilities/language-switcher/public-api.js").LanguageSwitcherPublicApi;
        /** Keyboard access to the map — `GeoLeaf.MapAccess`. */
        MapAccess?: import("./capabilities/map-access/public-api.js").MapAccessPublicApi;
        /** Accent-colour palette — `GeoLeaf.ThemePalette`. */
        ThemePalette?: import("./capabilities/theme-palette/public-api.js").ThemePalettePublicApi;
        /** Share sheet — `GeoLeaf.Share`, subdirectory of the `permalink` capability. */
        Share?: import("./capabilities/permalink/share/public-api.js").SharePublicApi;
        /** Light/dark toggle — `GeoLeaf.ThemeToggle`. */
        ThemeToggle?: import("./capabilities/theme-toggle/public-api.js").ThemeTogglePublicApi;

        // ── The kernel facades ──
        //
        // ⚠️ The two ALIAS pairs share ONE type, never twin declarations.
        // `_gl.BaseLayers = Baselayers` (globals.api.ts) and `_gl.events = Events`
        // (:100) point at the SAME reference: two independent declarations could diverge
        // with no gate seeing it, since both names sit in the oracle and HOST-04 is
        // satisfied by their mere presence.
        //
        // ⚠️ Five do not come from `api/`, unlike the pattern: `CONSTANTS` and `Errors`
        // are set by `globals.core.ts`, `ThemeCache` by `globals.ui.ts`, and
        // `version` is a string. Pre-flown file by file rather than assumed.

        /** Base layer catalogue façade. */
        Baselayers?: GeoLeafBaselayersFacade;
        /** Historical alias of {@link GeoLeafGlobal.Baselayers} — same reference, same type. */
        BaseLayers?: GeoLeafBaselayersFacade;
        /** Typed event bus façade (`on`/`off`/`once`/`dispatch`). */
        Events?: GeoLeafEventsFacade;
        /** Lowercase alias of {@link GeoLeafGlobal.Events} — same reference, same type. */
        events?: GeoLeafEventsFacade;
        /** Frozen runtime constants — set by `globals.core.ts`. */
        CONSTANTS?: typeof import("./utils/constants/constants.js").CONSTANTS;
        /** Error helpers — set by `globals.core.ts`. */
        Errors?: typeof import("./utils/errors/errors.js").Errors;
        /** General-purpose helpers façade. */
        Helpers?: typeof import("./api/geoleaf.helpers.js").Helpers;
        /** Layer manager façade (visibility, ordering, legend wiring). */
        LayerManager?: typeof import("./api/geoleaf.layer-manager.js").LayerManager;
        /** Theme cache — set by `globals.ui.ts`, outside the facade chain. */
        ThemeCache?: typeof import("./kernel/themes/theme-cache.js").ThemeCache;
        /** Style/config validators façade. */
        Validators?: typeof import("./api/geoleaf.validators.js").Validators;
        /**
         * Package version string.
         *
         * ✅ **A single writer**: `globals/globals.api.ts`, under an `if (!_gl.version)`
         * guard — which makes `setupAPIKernel()` re-callable without overwriting an
         * already-set version.
         *
         * ⚠️ This note used to say "Written in TWO places: `globals.api.ts` […] and
         * `kernel/api/geoleaf-api.ts` unguarded. Last writer wins" — that was true,
         * and **both line numbers had drifted** (208 and 164 by the time of removal). A
         * line citation in a comment ages silently; this one now points only at the
         * file.
         */
        version?: string;
        /**
         * `GeoLeaf.API` — the API constructors, assembled as a literal by
         * `globals.api.ts`.
         *
         * ⚠️ Hand-written, and that is measured: `contracts/api.contract.ts` does
         * declare `IGeoLeafAPIConstructors`, but it covers only the **3 aliases**, not
         * the 7 keys actually set. Referencing it would have typed under half the object
         * while looking like it typed it — the defect HOST-06 hunts, one level up.
         */
        API?: GeoLeafApiConstructors;

        // ── The top-level methods and values ──
        //
        // ⚠️ The eleven methods are referenced MEMBER BY MEMBER from
        // `GeoLeafTopLevelApi`, and never via `extends`. The repo's AST readers
        // (`scripts/lib/ts-decl-read.cjs`) iterate DECLARED members only: an inherited
        // member would be invisible to them, and HOST-02/HOST-04 would silently loosen
        // on eleven keys at once. The reader in fact refuses to conclude on an `extends`
        // clause since their member-by-member declaration — precisely so this trap can
        // never re-arm.
        //
        // ⚠️ And this is not decoration: `globals.api.ts` types its `_gl` as
        // `GeoLeafRuntime = ReturnType<typeof ensureGeoLeaf>`, that is `GeoLeafGlobal`.
        // Declaring here therefore makes the compiler CHECK the eleven assignments of
        // `defineApiMethods`. This is the UMD side of the link; the ESM side `satisfies`
        // it.

        /** {@inheritDoc GeoLeafTopLevelApi.init} */
        init?: GeoLeafTopLevelApi["init"];
        /** {@inheritDoc GeoLeafTopLevelApi.setTheme} */
        setTheme?: GeoLeafTopLevelApi["setTheme"];
        /** {@inheritDoc GeoLeafTopLevelApi.loadConfig} */
        loadConfig?: GeoLeafTopLevelApi["loadConfig"];
        /** {@inheritDoc GeoLeafTopLevelApi.createMap} */
        createMap?: GeoLeafTopLevelApi["createMap"];
        /** {@inheritDoc GeoLeafTopLevelApi.getMap} */
        getMap?: GeoLeafTopLevelApi["getMap"];
        /** {@inheritDoc GeoLeafTopLevelApi.getAllMaps} */
        getAllMaps?: GeoLeafTopLevelApi["getAllMaps"];
        /** {@inheritDoc GeoLeafTopLevelApi.getModule} */
        getModule?: GeoLeafTopLevelApi["getModule"];
        /** {@inheritDoc GeoLeafTopLevelApi.hasModule} */
        hasModule?: GeoLeafTopLevelApi["hasModule"];
        /** {@inheritDoc GeoLeafTopLevelApi.getNamespace} */
        getNamespace?: GeoLeafTopLevelApi["getNamespace"];
        /** {@inheritDoc GeoLeafTopLevelApi.getHealth} */
        getHealth?: GeoLeafTopLevelApi["getHealth"];
        /** {@inheritDoc GeoLeafTopLevelApi.getMetrics} */
        getMetrics?: GeoLeafTopLevelApi["getMetrics"];

        // ── C1 — the four top-level values ──
        //
        // `fetch`, `get` and `post` are BOUND methods of `FetchHelper`
        // (`globals.core.ts` does `.bind(FetchHelper)`), hence indexing the
        // method's type rather than a `typeof` of the whole object.

        /** `FetchHelper.fetch`, bound — instrumented HTTP request. */
        fetch?: (typeof import("./utils/general/fetch-helper.js").FetchHelper)["fetch"];
        /** `FetchHelper.get`, bound. */
        get?: (typeof import("./utils/general/fetch-helper.js").FetchHelper)["get"];
        /** `FetchHelper.post`, bound. */
        post?: (typeof import("./utils/general/fetch-helper.js").FetchHelper)["post"];
        /** Boot report (⚠️ lowercase on the namespace side, `BootInfo` on the module side). */
        bootInfo?: typeof import("./kernel/api/boot-info.js").BootInfo;

        // ── C3 — boot and the five performance measures ──

        /**
         * Starts the GeoLeaf application: loads the profile, creates the map, initialises
         * the modules. This is the application entry — `apps/geoleaf-app/init.js` calls
         * it, and the load order of every plugin refers to it.
         *
         * ⚠️ Not to be confused with {@link GeoLeafGlobal.init}, the manual wrapper
         * around `Core.init()`. The boot path goes through `registry.init()` — the
         * ModuleRegistry's — and never calls `GeoLeaf.init`.
         *
         * The two options are the only channel through which a host sets an auth gate
         * (SSO) or retrieves the startup metrics; they are re-read from
         * `_beforeBootCallback` and `_perfCallback`. Those two stay out of this contract:
         * they are service-locator keys, `_`-prefixed because they are internal to the
         * core and no integrator has to write them — they are the channel, not the
         * rendezvous.
         */
        boot?: (options?: import("./app/app-types.js").BootOptions) => void;

        /**
         * Mounts the application in a map container and returns the handle that unmounts it —
         * the lifecycle a host that mounts and unmounts views can run again. Boots as
         * {@link GeoLeafGlobal.boot} does, with the same options; `unmount()` takes the whole
         * application down, and the next `mount()` gives it back whole. One application per
         * page: a `mount()` while one is alive unmounts it first.
         */
        mount?: (
            el: HTMLElement | string,
            options?: import("./app/app-types.js").BootOptions
        ) => import("./app/mount.js").GeoLeafMount;

        /** Sets a named performance mark. */
        mark?: (name: string) => void;
        /** Measures between two marks; returns the duration in milliseconds. */
        measure?: (name: string, startMark: string, endMark?: string) => number;
        /** Aggregated performance report from the profiler. */
        getPerformanceReport?: () => Record<string, unknown>;
        /** Freezes the current measurement as the comparison reference. */
        establishBaseline?: () => Record<string, unknown>;
        /** User notification — primitive, renderer-independent. */
        notify?: import("./contracts/notify.contract.js").INotifyPrimitive["notify"];

        // ── The members `GeoLeafHost` named and this file did not ──
        //
        // `GeoLeafHost` (`@geoleaf/host-runtime`) declares itself "kept in sync (loosely)
        // with the core source of truth `GeoLeafGlobal`". That was false in both
        // directions: 5 of its 9 members (`Core`, `plugins`, `registry`, `I18n`,
        // `Storage`) were not described here at all, and 3 of the members plugins call
        // most (`GeoJSON`, `Log`, `Notifications`) were described nowhere.
        //
        // Here they are. The invariant "every member of `GeoLeafHost` is also a member of
        // `GeoLeafGlobal`" becomes true, and `verify-host-contract-sync.cjs` (HOST-03)
        // holds it. Additive: these 8 fell into the tail, no consumer breaks.

        /**
         * Core map façade (`GeoLeaf.Core`) — low-level map lifecycle.
         *
         * Since **v3.0.0**, `Core` holds an **indexed registry** of adapters
         * (`Map<mapId, IMapAdapter>`): N maps coexist on one page, each with its own
         * lifecycle. The module singleton of versions ≤ 2.1.x no longer exists.
         *
         * Every member of the measured surface is declared below, plus `onError`, which
         * the integrator sets. Never widen it back to `any`.
         */
        Core?: {
            /**
             * Initialises a map. **Requires `options.mapId`** — without it, returns
             * `null` and logs. Re-initialising an existing `mapId` returns the instance
             * already in place rather than creating a second one.
             */
            init(options?: Record<string, unknown>): unknown;
            /**
             * The instance targeted by `mapId`; **with no argument, the first active
             * instance** — the backward-compatible form for single-map applications.
             */
            getMap(
                mapId?: string
            ): import("./contracts/map-adapter.contract.js").IMapAdapter | null;
            /** Alias of {@link getMap}. */
            getAdapter(
                mapId?: string
            ): import("./contracts/map-adapter.contract.js").IMapAdapter | null;
            /**
             * Destroys the instance (`map.remove()` then frees the registry slot).
             * Returns `true` when it existed. Call it at unmount on the consumer side.
             */
            destroy(mapId: string): boolean;
            /** Whether an instance is registered under this `mapId`. */
            hasMap(mapId: string): boolean;
            /** The identifiers of every active instance. */
            listMaps(): string[];
            /**
             * Whether an instance is registered **and** its container is still in the
             * document. Stronger than {@link hasMap}, which only answers for the
             * registration: a host that removes the subtree without calling `destroy()`
             * leaves a registered map that renders nowhere. Returns `false` after
             * `destroy()`.
             */
            isAttached(mapId: string): boolean;
            /**
             * Moves a live map into another parent, without destroying or rebuilding it.
             * The ENTIRE container is re-parented — MapLibre remembers its construction
             * element, so moving its children would leave `getContainer()` pointing at
             * the old node.
             *
             * ⚠️ **The interface does not follow**: its bars and its panes stand around the
             * element of the map, not in it. Laying them again is the host's job:
             * `UI.destroyShell()` BEFORE dropping the old parent — it gives back the nodes it
             * held —, then `UI.initShell()`.
             */
            reattach(mapId: string, parent: HTMLElement): boolean;
            /**
             * Applies a theme to the map container.
             *
             * ⚠️ The theme stays **global** in v3.0.0 and applies to the **first**
             * instance: per-map isolation is out of this version's scope.
             */
            setTheme(theme: string): void;
            /** The current theme's name. */
            getTheme(): string;
            /**
             * Optional callback the map façade calls with the error when `init` fails. Set by
             * the integrator; an exception it throws is logged, never propagated.
             */
            onError?: (err: unknown) => void;
        };
        /**
         * Plugin registry / lifecycle façade (`GeoLeaf.plugins`).
         *
         * ⚠️ **`getLoadedPlugins`, `canActivate` and `registerLazy` were added on
         * 31/07/2026, and not for typing comfort.** All three have long been **taught by
         * `docs/API_REFERENCE.md`** ("Plugins" section), exist in
         * `kernel/api/plugin-registry.ts` and ship in the delivered bundle — but were
         * declared nowhere here, so they fell into the `[key: string]: unknown` tail.
         *
         * What that cost, measured: `showBootInfo(GeoLeaf)` — the call its own doc shows
         * — **did not compile**. `BootInfoNamespace` requires
         * `plugins?.getLoadedPlugins?: () => string[]`; resolved through the tail the
         * member was `unknown`, and `unknown` is not assignable to
         * `(() => string[]) | undefined`. The defect was visible to no gate as long as
         * the `showBootInfo` example was written `showBootInfo()` — that is, as long as
         * it was wrong in ANOTHER way, frozen in the typecheck baseline. A frozen
         * diagnostic masks what lives under it.
         *
         * Every member of the registry's measured surface is now named: never widen back
         * to `any`.
         */
        plugins?: {
            register?(name: string, meta?: Record<string, unknown>): void;
            registerLazy?(name: string, resolver: () => Promise<unknown>): void;
            /**
             * Declares the menu entry of a plugin loaded on demand — its button exists before
             * its bundle does, and the first press loads the plugin. Call it before the boot.
             */
            registerLazyForAction?: (typeof import("./kernel/api/plugin-registry.js").PluginRegistry)["registerLazyForAction"];
            isLoaded?(name: string): boolean;
            canActivate?(name: string): boolean;
            getLoadedPlugins?(): string[];
            registerLayerLoader?(
                pluginId: string,
                loader: (def: Record<string, unknown>) => Promise<string | { data: unknown }>
            ): void;
            /** Loads the plugin backing the given action if it is lazy and not yet loaded. No-op if the plugin is already loaded or the action is not lazy. */
            ensureLoadedForAction?: GeoLeafPluginRegistry["ensureLoadedForAction"];
            /** Returns the list of all available modules (loaded + lazy available). */
            getAvailableModules?: GeoLeafPluginRegistry["getAvailableModules"];
            /** Returns the metadata of a plugin. */
            getInfo?: GeoLeafPluginRegistry["getInfo"];
            /** Returns the layer loader registered for the given plugin id, or undefined. */
            getLayerLoader?: GeoLeafPluginRegistry["getLayerLoader"];
            /** Returns the UI descriptors of every plugin registered lazy — its bundle loaded or not. */
            getLazyUISlots?: GeoLeafPluginRegistry["getLazyUISlots"];
            /** Returns true if the action is backed by a lazy plugin that is not yet loaded. Used by the interface before dispatching actions. */
            isLazyAction?: GeoLeafPluginRegistry["isLazyAction"];
            /** Returns true if the plugin is registered lazy but not yet loaded. Used by the menu to show buttons before the bundle downloads. */
            isLazyAvailable?: GeoLeafPluginRegistry["isLazyAvailable"];
            /** Lazily loads a plugin by name. */
            load?: GeoLeafPluginRegistry["load"];
            /** Registers a capability declaration so it can be queried via `GeoLeaf.Introspection.getCapabilitySchema()` / `getAllCapabilities()`. */
            registerCapability?: GeoLeafPluginRegistry["registerCapability"];
            /** Prints a console report of loaded plugins (non-core). Silent if none. */
            reportPlugins?: GeoLeafPluginRegistry["reportPlugins"];
        };
        /**
         * Module registry (`GeoLeaf.registry`) — lifecycle modules AND UI-only slots.
         *
         * Typed as the contract itself rather than as a structural `{ register?; [key]: unknown }`:
         * `ModuleRegistry` is a CLASS, and TypeScript does not give classes an implicit index
         * signature, so the loose shape rejected the very object `boot-install.ts` assigns.
         */
        registry?: import("./contracts/core-module.contract.js").IModuleRegistry;
        /** Internationalization façade (`GeoLeaf.I18n`). */
        I18n?: {
            registerDict?(...args: unknown[]): unknown;
            /** Declares a plugin's language files: the page downloads the one it displays. */
            registerLang?: typeof import("./utils/i18n/i18n.js").registerLang;
            /** Resolves once the labels of the language displayed can be read. */
            loadLang?: typeof import("./utils/i18n/i18n.js").loadLang;
            getLabel?(key: string, fallback?: string): string;
            t?(key: string, ...args: unknown[]): string;
            /** The language code the boot fixed for the page — what a consumer formats numbers and dates with. */
            getActiveLang?: typeof import("./utils/i18n/i18n.js").getActiveLang;
        };
        /**
         * Offline storage façade (`GeoLeaf.Storage`), mounted in-core by `kernel/storage/facade.ts`.
         *
         * Every member is named: a name the façade does not carry is a compile error.
         * A member that becomes a public API gets **named** here.
         */
        Storage?: {
            /**
             * The IndexedDB engine. Its relays are named by `GeoLeafStorageDB`; what is not
             * named there is not reachable through this type.
             */
            DB?: GeoLeafStorageDB;
            /** Lower-case alias of `DB` — the same engine. */
            db?: GeoLeafStorageDB;
            /*
             * The offline write cycle. These members lived in the `[key: string]: unknown`
             * tail below, which made them `unknown` — NOT CALLABLE — for an integrator's
             * compiler while every documentation gate stayed green. Each is typed by the
             * facade's own declaration, so the two cannot drift apart.
             * `examples/consumer/storage-write-cycle.ts` fails to compile if one falls back.
             */
            /** Resolves when the offline engine is ready; never while `modules.offline` is off. */
            whenReady?: (typeof import("./kernel/storage/facade.js").Storage)["whenReady"];
            /**
             * Does the layer grant this operation? Synchronous, read from the active profile;
             * an unknown layer yields `false`.
             */
            mayEdit?: (typeof import("./kernel/storage/facade.js").Storage)["mayEdit"];
            /** Will a write to this layer be held on the device? `false` without the engine. */
            canQueueWrites?: (typeof import("./kernel/storage/facade.js").Storage)["canQueueWrites"];
            /** Why the layer's write address is refused, or `null` when it is sound or absent. */
            getWriteAddressRefusal?: (typeof import("./kernel/storage/facade.js").Storage)["getWriteAddressRefusal"];
            /**
             * Records a capture on the device and queues it for the server — possibly merged
             * into, or cancelling, an entry already owed for that entity. Never throws:
             * `refused` carries the motive.
             */
            applyEdit?: (typeof import("./kernel/storage/facade.js").Storage)["applyEdit"];
            /** Runs a drain pass — or joins the one in progress — and returns its tally. Never throws. */
            pushOutbox?: (typeof import("./kernel/storage/facade.js").Storage)["pushOutbox"];
            /**
             * Puts one set-aside entry back in the queue, if its motive is requeueable and,
             * where that is checkable, its cause is observed as lifted.
             */
            requeueQuarantined?: (typeof import("./kernel/storage/facade.js").Storage)["requeueQuarantined"];
            /** Same rule, for every set-aside entry — or for those of one motive only. */
            requeueAll?: (typeof import("./kernel/storage/facade.js").Storage)["requeueAll"];
            /**
             * Destroys one entry set aside, or held for another person's session, confirmed by the
             * `localId` the caller listed.
             */
            discardQuarantined?: (typeof import("./kernel/storage/facade.js").Storage)["discardQuarantined"];
            /** The set-aside motives a requeue can lift. */
            requeueableReasons?: (typeof import("./kernel/storage/facade.js").Storage)["requeueableReasons"];
            /** The server versions a `lastWriteWins` conflict overwrote, one per entity. */
            listConflicts?: (typeof import("./kernel/storage/facade.js").Storage)["listConflicts"];
            /** Drops the archived conflicts of one layer, or of all. */
            clearConflicts?: (typeof import("./kernel/storage/facade.js").Storage)["clearConflicts"];
            /**
             * Bounded pull of a declared layer into the `features` store.
             * Never confers editability (a standing invariant). Does not throw:
             * `refused` carries the motive when nothing was written.
             */
            pullLayer?(
                layerId: string,
                options?: { bbox?: [number, number, number, number]; signal?: AbortSignal }
            ): Promise<{
                layerId: string;
                fetched: number;
                written: number;
                preserved: number;
                unchanged: number;
                removed: number;
                skipped: number;
                capped: boolean;
                aborted: boolean;
                cursorRefused: boolean;
                mode: "full" | "delta" | null;
                refused: string | null;
            }>;
            /**
             * Per-layer synchronisation report.
             *
             * Makes `declaredNeverPulled` observable: a layer declaring a pull source
             * (`offline.source`) but never pulled is otherwise indistinguishable from a pulled
             * one, until the instant the network drops. Does not throw — with no engine wired,
             * returns `[]`.
             */
            getSyncReport?(): Promise<
                ReadonlyArray<import("./contracts/sync.contract.js").LayerSyncReport>
            >;
            /**
             * The write queue as a whole — network, entries owed, entries set aside, and
             * the last accepted push.
             *
             * Distinct from `getSyncReport` above, which answers per layer. This one
             * answers the question a field user asks before closing the application, and
             * that question has no layer in it. Does not throw — with no engine wired, it
             * answers zeros, which is what "there is no queue here" looks like.
             */
            getSyncStatus?(): Promise<import("./contracts/sync.contract.js").SyncStatus>;
            /**
             * The choices of a dropdown declared by URL — held on the device first, fetched
             * and kept otherwise. `null` when nothing can answer: the caller fetches itself.
             */
            resolveOptions?(url: string): Promise<Array<{ value: string; label: string }> | null>;
            /**
             * "Can I leave?" — persistence regime, quota, per-layer report, queue and last
             * preparation in one read, with a verdict. `null` when the engine is not wired.
             */
            preflight?(): Promise<import("./contracts/sync.contract.js").PreflightReport | null>;
            /**
             * "Forget this device": erases what the application left in the browser — offline
             * data, write queue, caches, the core's preferences, the log's record, and what
             * each plugin registered. Refuses while captures no server has are queued, unless
             * `discardUnsent` is `true`. Never throws; the report says what went and what failed.
             */
            forgetDevice?(options?: {
                discardUnsent?: boolean;
            }): Promise<import("./kernel/storage/forget-device.js").ForgetDeviceReport>;
            /**
             * Registers what a plugin erases when the device is forgotten; `null` removes it.
             */
            registerForgetStep?(id: string, step: (() => unknown) | null): void;
            /**
             * Will the offline preparation download this URL, and if not, why — the origin rule
             * of `modules.offline.dataOrigins`, asked before the download.
             */
            prefetchVerdict?: (typeof import("./kernel/storage/facade.js").Storage)["prefetchVerdict"];
            /*
             * The rest of the façade. Named one by one so that the tail could go: a member
             * that is NOT declared here is now an error for an integrator's compiler
             * (TS2339), where the tail used to turn a misspelled name into `unknown`.
             */
            /** Injects the offline engine's modules — called by the engine itself when it loads. */
            wireModules?: (typeof import("./kernel/storage/facade.js").Storage)["wireModules"];
            /** Initialises the wired sub-modules; resolves `false` when nothing is wired. */
            init?: (typeof import("./kernel/storage/facade.js").Storage)["init"];
            /** Whether the offline engine is wired and its database usable. */
            isAvailable?: (typeof import("./kernel/storage/facade.js").Storage)["isAvailable"];
            /** Whether the offline engine's modules have been injected. */
            isPluginLoaded?: (typeof import("./kernel/storage/facade.js").Storage)["isPluginLoaded"];
            /** Whether the network detector currently says offline. */
            isOffline?: (typeof import("./kernel/storage/facade.js").Storage)["isOffline"];
            /** Quota, usage and the tallies of the data-bearing stores. */
            getStats?: (typeof import("./kernel/storage/facade.js").Storage)["getStats"];
            /** The profiles prepared for offline use on this device. */
            getOfflineProfiles?: (typeof import("./kernel/storage/facade.js").Storage)["getOfflineProfiles"];
            /** Whether one profile was prepared for offline use. */
            isProfileAvailableOffline?: (typeof import("./kernel/storage/facade.js").Storage)["isProfileAvailableOffline"];
            /** Erases every prepared profile, the cached tiles and the engine's own stores. */
            clearAll?: (typeof import("./kernel/storage/facade.js").Storage)["clearAll"];
            /** Closes the database handle. */
            close?: (typeof import("./kernel/storage/facade.js").Storage)["close"];
            /** The cache manager, when the engine is wired — the façade's narrow view of it. */
            CacheManager?: (typeof import("./kernel/storage/facade.js").Storage)["CacheManager"];
            /** Lower-case alias of `CacheManager`. */
            cacheManager?: (typeof import("./kernel/storage/facade.js").Storage)["cacheManager"];
            /** The network detector, when the engine is wired — the façade's narrow view of it. */
            OfflineDetector?: (typeof import("./kernel/storage/facade.js").Storage)["OfflineDetector"];
            /** The cache namespace of the engine. Untyped: the façade hands it over as `unknown`. */
            Cache?: (typeof import("./kernel/storage/facade.js").Storage)["Cache"];
            /** Lower-case alias of `Cache`. */
            cache?: (typeof import("./kernel/storage/facade.js").Storage)["cache"];
        };
        /**
         * GeoJSON subsystem façade (`GeoLeaf.GeoJSON`) — 87 call sites across the plugins,
         * the single most-used member of the host, and typed nowhere before S3.
         *
         * ⚠️ Distinct from `Layers` above: `Layers` is the per-layer data seam.
         */
        GeoJSON?: {
            getLayerById?(id: string): unknown;
            getAllLayers(): unknown;
            getLayerData?(id: string): unknown;
            /**
             * Sets the URL of the GeoJSON Web Worker script — `null` restores the default. For a
             * bundle run as a module, that is `geojson-worker.js` in the directory of the last
             * `<script src>` of the page naming a `geoleaf…js` file (a plugin's included), or
             * resolved against the page when none does (a bundle imported from an inline module
             * script, with no plugin loaded by `<script src>`). Applies to the
             * next worker built; call it before `GeoLeaf.boot()` to cover the first one. Throws a
             * `TypeError` on any value other than a non-blank string or `null`.
             */
            setWorkerUrl?(url: string | null): void;
            /**
             * Removes a layer from the map and from the layer store. An unknown id logs a
             * warning and does nothing.
             */
            removeLayer?(layerId: string): void;
            /**
             * Restyles an existing layer in place. Takes a FLAT style — the paint keys at the
             * root, with `styleRules` alongside (`{ ...doc.style, styleRules: doc.styleRules }`),
             * not a style document — and does not resolve a `classes` block. `false` when the
             * layer is unknown or no map adapter can apply the style.
             */
            setLayerStyle?(layerId: string, style: Record<string, unknown>): boolean;
            // ⚠️ `addData` was DECLARED HERE and NEVER existed on this facade
            // (removed on 09/08/2026). `kernel/geojson/core.ts` does not carry it, and
            // the post-boot oracle `namespace-surface.mjs` does not list it. Since
            // `emit-ambient-types.cjs` publishes this file in the tarball, an integrator
            // writing `GeoLeaf.GeoJSON.addData(fc)` COMPILED then broke at runtime —
            // measured by a before/after witness.
            // Do not reintroduce it: the capability exists, but elsewhere — on
            // `CoreLoaderLike` (`kernel/geojson/loader/loader-types.ts`), reachable as
            // `GeoLeaf._GeoJSONLoader.addData()`. The PUBLIC replacement is
            // `Layers.setData`.
            /** Reference default styles for polygons, lines and points; the renderer does not read them. */
            DEFAULT_STYLES?: GeoLeafGeoJSONFacade["DEFAULT_STYLES"];
            /** The comparison operators a style rule may name, each with its implementation. */
            STYLE_OPERATORS?: GeoLeafGeoJSONFacade["STYLE_OPERATORS"];
            /** The bounding box of a list of features, or `null` when none carries coordinates. */
            calculateBounds?: GeoLeafGeoJSONFacade["calculateBounds"];
            /** Resets the feature filter (shows all). */
            clearFeatureFilter?: GeoLeafGeoJSONFacade["clearFeatureFilter"];
            /** Evaluates one style condition against a feature. */
            evaluateStyleCondition?: GeoLeafGeoJSONFacade["evaluateStyleCondition"];
            /** The positions of a feature as a flat list of `[lat, lng]` pairs (outer ring only for a polygon), or `null` when none can be read. */
            extractCoordinates?: GeoLeafGeoJSONFacade["extractCoordinates"];
            /** Filters the features of every GeoJSON layer. Shows only features that pass the predicate. */
            filterFeatures?: GeoLeafGeoJSONFacade["filterFeatures"];
            /** Reads a value of a feature by dotted path from its root (`properties.name`), or `null` when absent. */
            getFeatureProperty?: GeoLeafGeoJSONFacade["getFeatureProperty"];
            /** Returns all loaded features. Reads directly from state.layers (no separate feature cache). */
            getFeatures?: GeoLeafGeoJSONFacade["getFeatures"];
            /** The geometry type of a feature, or `null` when it has no geometry. */
            getGeometryType?: GeoLeafGeoJSONFacade["getGeometryType"];
            /** Returns a loaded layer's authored config object (the layer definition stored on its runtime entry), or `null` when the layer is unknown. */
            getLayerConfig?: GeoLeafGeoJSONFacade["getLayerConfig"];
            /** Hides a layer, keeping it loaded. */
            hideLayer?: GeoLeafGeoJSONFacade["hideLayer"];
            /** Initialise the module GeoJSON. */
            init?: GeoLeafGeoJSONFacade["init"];
            /** Whether a feature carries a line geometry. */
            isLineGeometry?: GeoLeafGeoJSONFacade["isLineGeometry"];
            /** Whether a feature carries a point geometry. */
            isPointGeometry?: GeoLeafGeoJSONFacade["isPointGeometry"];
            /** Whether a feature carries a polygon geometry. */
            isPolygonGeometry?: GeoLeafGeoJSONFacade["isPolygonGeometry"];
            /** Loads the layers of the active profile's default theme and resolves with those loaded; without a default theme, every layer loads in the background after the promise resolves. */
            loadFromActiveProfile?: GeoLeafGeoJSONFacade["loadFromActiveProfile"];
            /** Shows a layer that was hidden. */
            showLayer?: GeoLeafGeoJSONFacade["showLayer"];
            /** Shows a hidden layer, hides a visible one. */
            toggleLayer?: GeoLeafGeoJSONFacade["toggleLayer"];
            /** Replaces the GeoJSON data of an existing layer in real time. */
            updateLayerData?: GeoLeafGeoJSONFacade["updateLayerData"];
            /** Validates one feature and reports what is wrong with it. */
            validateFeature?: GeoLeafGeoJSONFacade["validateFeature"];
            /** Validates a feature collection and reports what is wrong with it. */
            validateFeatureCollection?: GeoLeafGeoJSONFacade["validateFeatureCollection"];
        };
        /**
         * Logger façade (`GeoLeaf.Log`).
         *
         * Same reason as `registry` above — `LogImplInterface` is an interface, so it carries
         * no implicit index signature and a loose `{ error?; …; [key]: unknown }` shape would
         * reject what `globals.core.ts` actually mounts.
         */
        Log?: typeof import("./utils/log/index.js").Log;
        /** Toast façade (`GeoLeaf.Notifications`), mounted by the `toast-renderer` capability. */
        Notifications?: {
            show?(message: string, typeOrOptions?: unknown, duration?: number): unknown;
            /** Removes all visible toasts and clears the pending queue. */
            clearAll?: GeoLeafNotificationsFacade["clearAll"];
            /** Dismisses a specific toast by its DOM element reference. */
            dismiss?: GeoLeafNotificationsFacade["dismiss"];
            /** Displays an error toast (highest priority). It stays until closed unless told otherwise. */
            error?: GeoLeafNotificationsFacade["error"];
            /** Returns a snapshot of the current notification system state. Useful for debugging or building custom status indicators. */
            getStatus?: GeoLeafNotificationsFacade["getStatus"];
            /** Displays an informational toast. */
            info?: GeoLeafNotificationsFacade["info"];
            /** Displays a notification toast. */
            notify?: GeoLeafNotificationsFacade["notify"];
            /** Displays a success toast. */
            success?: GeoLeafNotificationsFacade["success"];
            /** Displays a warning toast. */
            warning?: GeoLeafNotificationsFacade["warning"];
        };

        // ── The 17 members that replace the `[key: string]: unknown` tail ─────────────
        //
        // ⚠️ **This block is not a renamed catch-all.** The tail accepted ANY name:
        // `GeoLeaf.nimporteQuoi` compiled, and the integrator had no way to tell a typo
        // from a real member. These 17 keys are exactly the ones the code accesses —
        // measured by removing the tail: 61 errors, 17 distinct keys (27/07/2026).
        // Declaring them by name closes the door while keeping the code compilable.
        //
        // ⚠️ The `_`-prefixed members are **internal**: they exist on the runtime object,
        // so the contract must say them, but they are not an API for the integrator. Do
        // not lean on them from a plugin — the sanctioned route stays the public facades
        // and the 6 `contracts/` subpaths.

        /** @internal Application namespace (`boot`, `startApp`, `AppLog`…). */
        _app?: Partial<import("./app/app-types.js").AppNamespace>;
        /** @internal The `ModuleRegistry`, also publicly exposed as `registry`. */
        _registry?: import("./app/module-registry.js").ModuleRegistry;
        /** @internal API controller accessor — CONSTRUCTED on read (re-entrance guard). */
        _APIController?: import("./kernel/api/controller.js").APIController | null;
        /** @internal Bundle version, injected at build time. */
        _version?: string;
        /**
         * @internal Authentication hook called before `registry.init()`; throwing aborts
         * the boot. Deliberately opaque: typing it `(ctx: unknown) => unknown` would make
         * assigning a callback with a concrete parameter non-assignable (contravariance).
         */
        _beforeBootCallback?: unknown;
        /** @internal Performance-metrics callback, armed by `?perf=1`. Opaque, same motive. */
        _perfCallback?: unknown;
        /** @internal Perf trace flag. */
        _debugPerf?: boolean;

        /** @internal GeoJSON subsystems exposed for the plugin bridge. */
        _GeoJSONLayerConfig?: typeof import("./kernel/geojson/layer-config-manager.js").LayerConfigManager;
        /** @internal `Object.assign` composite of four modules — the shape is the one
         * the writer (`globals.geojson.ts`) asserts at assignment. */
        _GeoJSONLayerManager?: import("./kernel/geojson/loader/loader-types.js").GeoJSONLayerManagerLike &
            Record<string, unknown>;
        /** @internal Profile + single-layer composite — same derivation as the manager. */
        _GeoJSONLoader?: import("./kernel/geojson/loader/loader-types.js").GeoJSONLoaderLike &
            Record<string, unknown>;
        /** @internal */
        _LabelButtonManager?: typeof import("./capabilities/labels/label-button-manager.js").LabelButtonManager;
        /** @internal */
        _LayerManagerStyleSelector?: typeof import("./kernel/layer-manager/style-selector.js").StyleSelector;
        /** @internal */
        _OfflineDetector?: typeof import("./kernel/storage/offline-detector.js").OfflineDetector;

        /** @internal Configuration loader (UMD/ESM bridge, B3). */
        _ConfigLoader?: typeof import("./kernel/config/loader.js").ConfigLoader;
        /** @internal Data converter (UMD/ESM bridge, B3). */
        _DataConverter?: typeof import("./kernel/geojson/loader/data-converter.js").DataConverter;
        /** @internal Label renderer of the labels capability. */
        _LabelRenderer?: typeof import("./capabilities/labels/label-renderer.js").LabelRenderer;
        /** @internal Layer manager control. */
        _LayerManagerControl?: typeof import("./kernel/layer-manager/control.js").LMControl;
        /** @internal Shared UI component factory (`kernel/ui/components.ts`). */
        _UIComponents?: typeof import("./kernel/ui/components.js")._UIComponents;
        /** @internal Style validators, set member by member by `globals.config.ts`. */
        _Validators?: {
            StyleValidator?: typeof import("./utils/validators/style-validator.js").StyleValidator;
            StyleValidatorRules?: typeof import("./utils/validators/style-validator-rules.js").StyleValidatorRules;
        };

        // ── Namespaces mounted by the PLUGINS ────────────────────────────────────────────
        //
        // They only exist when the matching plugin is loaded — hence the optionality,
        // which is not caution but the runtime's truth. The core never references them
        // (`no-plugin-in-core`); they are declared here because **the namespace is the
        // plugin's sanctioned route to the host** (`MODULE_CONTRACT.md`, dependency
        // rules), so its type must name them.
        //
        // ⚠️ Declared on 27/07/2026, when the tail was removed: the
        // `[key: string]: unknown` tail covered them implicitly, which made a real
        // plugin and a typo indistinguishable. Removing the tail surfaced **8 documented
        // calls to non-existent namespaces** in `packages/core/docs/` — published on
        // npm.

        /** `@geoleaf-plugins/table` — tabular panel. */
        Table?: GeoLeafPluginApi<"Table">;
        /** `@geoleaf-plugins/geocoding` — address search. */
        Geocoding?: GeoLeafPluginApi<"Geocoding">;
        /** `@geoleaf-plugins/realtime-layer` — realtime feeds (GTFS-RT…). */
        RealtimeLayer?: GeoLeafPluginApi<"RealtimeLayer">;
        /** `@geoleaf-plugins/position-share` — user position broadcasting. */
        PositionShare?: GeoLeafPluginApi<"PositionShare">;
        /** Guided tour — `GeoLeaf.GuidedTour`. */
        GuidedTour?: GeoLeafPluginApi<"GuidedTour">;
        /** `@geoleaf-plugins/routing` — multi-stop route computation. */
        Routing?: GeoLeafPluginApi<"Routing">;
        /**
         * `@geoleaf-plugins/navigation` — realtime guidance.
         *
         * ⚠️ Two packages and not one: computation has value alone, guidance has none
         * without it. The dependency is asymmetric, so the boundary sits there — and
         * `navigation` imports only TYPES from `routing`.
         */
        Navigation?: GeoLeafPluginApi<"Navigation">;
        /** `@geoleaf-plugins/isochrone` — zones reachable from a point, asked of a routing engine. */
        Isochrone?: GeoLeafPluginApi<"Isochrone">;
        /** `@geoleaf-plugins/flatgeobuf` — FlatGeobuf reads by bbox. */
        FlatGeobuf?: GeoLeafPluginApi<"FlatGeobuf">;
        /** `@geoleaf-plugins/connector` — bridge to the Connector backend. */
        Connector?: GeoLeafPluginApi<"Connector">;
        /** `@geoleaf-plugins/cog` — Cloud Optimized GeoTIFF. */
        COG?: GeoLeafPluginApi<"COG">;

        // ── The 5 plugin namespaces, declared on 27/07/2026 ──────────────────────────
        //
        // ⚠️ Removing the `[key: string]: unknown` tail closed this interface and
        // declared 7 plugin namespaces. The 5 below were not among them, so the removal
        // made them **unreachable at the type level**: an integrator compiling against
        // the published types got TS2339 on `GeoLeaf.FileImport`, although the plugin
        // does mount it at runtime. Both effects of the removal — 8 phantom APIs down, 5
        // plugins closed off — came from the SAME gesture; only the first was intended.
        //
        // Measured by a probe compiling against `dist/types/` **through the exports
        // map**, the way an integrator does (`examples/consumer/`): 5 errors before, 0
        // after. The probe also carried a POSITIVE witness (`GeoLeaf.COG`, declared) to
        // prove it discriminated instead of rejecting everything.
        //
        // `unknown` sufficed here, deliberately: this line's object is the EXISTENCE of
        // the property (a typo does not compile, a legitimate access does). Since 3.15.0
        // each namespace reads `GeoLeafPluginApis`, which the plugin's own types augment:
        // typed for whoever installs the plugin, `unknown` otherwise — and **never widened
        // back to `any`**.
        //
        // ⚠️ `offline-ui` is not in this list and never will be: it mounts NO namespace
        // of its own — it drives `GeoLeaf.Storage`, a core facade. Its `entry.ts` says
        // so in as many words.

        /** `@geoleaf-plugins/file-import` — GPX/KML/KMZ/CSV/TSV/TopoJSON conversion. */
        FileImport?: GeoLeafPluginApi<"FileImport">;
        /**
         * `@geoleaf-plugins/measure` — measuring tools.
         *
         * ⚠️ **Not to be confused with lowercase `measure`**, higher in this same
         * interface: that one is the performance-measuring helper between two marks. The
         * two differ only by case. The compiler is in fact what flagged it — the
         * declaration probe yielded TS2551 "Did you mean 'measure'?" on this name.
         */
        Measure?: GeoLeafPluginApi<"Measure">;
        /** `@geoleaf-plugins/print` — printable map export. */
        Print?: GeoLeafPluginApi<"Print">;
        /** `@geoleaf-plugins/editor` — feature editing. */
        Editor?: GeoLeafPluginApi<"Editor">;
        /** `@geoleaf-plugins/websocket` — WebSocket feeds (mounted as `Ws`, not `Websocket`). */
        Ws?: GeoLeafPluginApi<"Ws">;
        /** `@geoleaf-plugins/studio` — in-app profile editor. */
        Studio?: GeoLeafPluginApi<"Studio">;
        /** `@geoleaf-plugins/spatial-join` — point counts and aggregates per polygon, written on the polygons (3.27.0). */
        SpatialJoin?: GeoLeafPluginApi<"SpatialJoin">;
        /** `@geoleaf-plugins/elevation-profile` — elevation profile of a line: altitudes, climb, slopes (3.31.0). */
        ElevationProfile?: GeoLeafPluginApi<"ElevationProfile">;
        /** `@geoleaf-plugins/timeline` — the dated layers of a map played over time, all at one date (4.0.0). */
        Timeline?: GeoLeafPluginApi<"Timeline">;

        /** @internal Service Worker registration (`kernel/storage/sw-register.ts`). */

        /** Runtime metrics (historical alias of `getRuntimeMetrics`). */
        getPerformanceMetrics?: () => unknown;
        /** Runtime metrics — init time, memory, rendering. */
        getRuntimeMetrics?: () => unknown;
        /** Resets the metric counters to zero. */
        resetRuntimeMetrics?: () => void;
    }

    /**
     * The global `GeoLeaf` namespace (`undefined` before boot completes).
     *
     * 🛑 **The `| undefined` is a DELIBERATE CHOICE, not an oversight.**
     *
     * **The motive**: the namespace **does not exist** before the bundle has run. Declaring
     * it present-holding-`undefined` is more **true** than `GeoLeaf?:`, which would suggest
     * an optional property of an existing object.
     *
     * **What it costs an integrator**: a typed read of the global must say that it runs
     * after the bundle — a guard, an optional chain, or a local declaration of the booted
     * global. The arbitration was rendered on 17/08/2026: KEEP — the alternative, removing
     * the `| undefined`, is an ambient asserting a presence the boot does not guarantee.
     *
     * **What it no longer costs this repository** (08/10/2026): the documentation's typed
     * examples used to fail on their first word — one frozen diagnostic per file, none saying
     * anything about the example. They are now compiled as what they are, code of a page
     * whose bundle has run (`scripts/typecheck-docs-examples.cjs`). The declaration below is
     * unchanged by that: it is the harness's reading, not the ambient's.
     *
     * ⚠️ **Both branches commit the ambient PUBLISHED on npm** since 12/08/2026: this is not
     * an internal setting.
     */
    var GeoLeaf: GeoLeafGlobal | undefined;

    interface Window {
        GeoLeaf?: GeoLeafGlobal;
    }

    /**
     * MapLibre GL JS — injected at runtime via a `<script>` tag (declared as a
     * peer dependency, never bundled). Typed type-only through `typeof import(...)`,
     * which emits nothing: this keeps the CDN bundle free of any MapLibre value import.
     */
    const maplibregl: typeof import("maplibre-gl");
}
