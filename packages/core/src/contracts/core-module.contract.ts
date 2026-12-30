/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Contract — Core Module (public type boundary)
 *
 * Defines the module system interfaces that make GeoLeaf extensible:
 *
 * - `IModuleUISlot` — how a module registers its functions and panels
 * - `ICoreModule` — lifecycle contract every module must implement
 * - `IModuleRegistry` — orchestrates module registration, dependency
 *   resolution, initialisation, and teardown
 *
 * These types are the foundation of the `ModuleRegistry`.
 * They are designed to be implemented by both built-in modules (`poi`,
 * `route`, `search`, …) and by third-party modules registered at runtime.
 */

import type { IGeoLeafConfig } from "./config.contract.ts";
import type { IMapAdapter } from "./map-adapter.contract.ts";
import type { IModuleInfo, IModuleSchema } from "./introspection.contract.ts";

// ─── Menu functions ──────────────────────────────────────────────────────────

/**
 * What a menu function is, which decides how the interface shows it:
 * - `"panel"` — a content opened in the side pane;
 * - `"tool"` — a mode on the map, one at a time, with options of its own;
 * - `"bottom"` — a tab of the bottom pane;
 * - `"action"` — one gesture, nothing stays open;
 * - `"field"` — a control drawn in place: a search box, a choice, a switch.
 */
export type MenuFunctionKind = "panel" | "tool" | "bottom" | "action" | "field";

/**
 * Where a function goes when the profile brings no menu: beside the tabs (`main`), one of the four
 * tabs of the default menu, the bottom pane, or the settings menu. A profile with a menu file places its functions
 * itself, and this value is not read.
 */
export type MenuFunctionZone =
    "main" | "explore" | "analyze" | "edit" | "share" | "bottom" | "settings";

/**
 * One function a module offers to the menu.
 *
 * The menu file of a profile names functions by `id`; the interface finds here how to show each
 * one and whether it may be. The menu arranges, it never switches on: a function whose
 * conditions fail is absent, wherever the menu puts it.
 *
 * @example
 * ```typescript
 * const legend: MenuFunctionDeclaration = {
 *     id: "legend.panel",
 *     labelKey: "aria.toolbar.legend",
 *     icon: "legend",
 *     kind: "panel",
 *     zone: "explore",
 *     opens: "legend",
 *     profileKey: "modules.legend.enabled",
 * };
 * ```
 */
export interface MenuFunctionDeclaration {
    /**
     * Stable identifier, `<owner>.<function>`: the capability or the plugin, a dot, then
     * lowercase letters, digits and hyphens. Profiles write it down — never rename it.
     *
     * @example `"legend.panel"`
     */
    readonly id: string;

    /** i18n key of the name, resolved when drawn. The profile may replace the name. */
    readonly labelKey: string;

    /** Name of an icon, from the closed list a menu file uses too (`menu.schema.json`). */
    readonly icon: string;

    /** What the function is. */
    readonly kind: MenuFunctionKind;

    /** Its place in the default menu. */
    readonly zone: MenuFunctionZone;

    /** Rank within its zone, lowest first. Without one, after those that have it. */
    readonly order?: number;

    /** Toolbar action emitted by its button, through `geoleaf:toolbar:action`. */
    readonly action?: string;

    /** Surface its button opens, when it emits no action: the id of a pane or of a sheet. */
    readonly opens?: string;

    /** Configuration key that withholds the function when it is `false`. */
    readonly profileKey?: string;

    /** Older key, read only when `profileKey` is not defined. A new module declares none. */
    readonly legacyProfileKey?: string;

    /** Whether the function is offered when neither key is defined. @default true */
    readonly defaultVisible?: boolean;

    /** Plugin that must be loaded, or loadable on demand. */
    readonly requiresPlugin?: string;

    /**
     * For a `"field"`: what the interface draws, in the settings menu or in place. A field
     * without one is shown only if it emits an action, drawn then as a button.
     */
    readonly control?: MenuFieldControl;
}

/** One entry of a choice. */
interface MenuFieldOption {
    /** What `onChange` receives. */
    readonly value: string;
    /** Its name, already in the right language. */
    readonly label: string;
    /** Language of the name, when it is not the interface's (`"de"` for « Deutsch »). */
    readonly lang?: string;
}

/** One value among several. Shown when it has two options at least. */
export interface MenuFieldChoice {
    readonly type: "choice";
    /**
     * Placed in the settings, it shows in the header instead, beside the logo, where the window is
     * wide enough. A phone keeps it in the settings.
     */
    readonly isInHeader?: boolean;
    /** The entries, read each time the menu opens. */
    getOptions(): readonly MenuFieldOption[];
    /** The entry in force, or `null`. */
    getValue(): string | null;
    /** The user has chosen. */
    onChange(value: string): void;
}

/** On or off. */
interface MenuFieldSwitch {
    readonly type: "switch";
    /** Whether it is on, read each time the menu opens and after each use. */
    isOn(): boolean;
    /** The user has used it. */
    onToggle(): void;
}

/** A gesture done at once, offered only while it can be done. */
interface MenuFieldButton {
    readonly type: "button";
    /** Whether it can be done now, read each time the menu opens. */
    isAvailable(): boolean;
    /** The user has asked for it. */
    run(): void;
}

/**
 * A control the module builds itself, a search box for instance. The interface takes the element in
 * where the menu places the function — in the ribbon, or at the top of the map on a phone — and
 * gives it back when it leaves. Until the element exists, a button stands for it.
 */
interface MenuFieldElement {
    readonly type: "element";
    /** CSS selector of the element. It may appear later than this declaration. */
    readonly selector: string;
}

/**
 * The control of a `"field"` function. The module says what there is to choose; the interface
 * draws it, the same way for every module.
 *
 * @example
 * ```typescript
 * const contrast: MenuFieldControl = {
 *     type: "switch",
 *     isOn: () => document.body.classList.contains("contrast"),
 *     onToggle: () => void document.body.classList.toggle("contrast"),
 * };
 * ```
 */
export type MenuFieldControl =
    MenuFieldChoice | MenuFieldSwitch | MenuFieldButton | MenuFieldElement;

// ─── UI Slots ─────────────────────────────────────────────────────────────────

/**
 * What a module offers to the interface: its **menu functions**, which a profile arranges in its
 * menu file. A module that declares none has no presence in it (e.g. a data connector module).
 *
 * @example
 * ```typescript
 * const ui: IModuleUISlot = {
 *     functions: [
 *         {
 *             id: "notes.panel",
 *             labelKey: "notes.title",
 *             icon: "note",
 *             kind: "panel",
 *             zone: "edit",
 *             opens: "notes",
 *         },
 *     ],
 * };
 * ```
 */
export interface IModuleUISlot {
    /**
     * The functions this module offers to the menu.
     *
     * A module that declares only `mobileIcon` or `desktopTabButton` still gets one function,
     * `<module id>.button`, derived from them. Declaring this list replaces that derivation,
     * even when the list is empty. `requiresCapability` and `isAvailable` apply to every one.
     */
    functions?: readonly MenuFunctionDeclaration[];

    /**
     * In-core capability every button of this slot drives. When the bundle does not embark it,
     * or the merged profile switches it off (its own gate or a dependency's), nothing is
     * offered: a control that can only fail is not. Unknown — nothing declared yet, or no
     * registry — keeps the buttons.
     *
     * @example `'offline'`
     */
    requiresCapability?: string;

    /**
     * The module's own verdict on whether its buttons may be offered, read at RENDER time —
     * the only moment the merged profile exists. A module registered before boot cannot read
     * its configuration when it registers; this is where it says `modules.<id>.enabled: false`,
     * or that the profile lacks what the feature needs. A throw keeps the buttons and is logged.
     *
     * @returns `false` to withhold the buttons.
     */
    isAvailable?(): boolean;

    /**
     * A button declared before {@link IModuleUISlot.functions} existed. Still read, so that a
     * module written then keeps its place in a menu; a new module declares `functions`.
     */
    mobileIcon?: {
        /**
         * SVG icon markup rendered inside the button.
         *
         * @security This field **must** be a static, hardcoded SVG string
         * written by the module developer. **Never** assign content that
         * originates from user input, network responses, URL parameters, or
         * profile data — SVG markup can carry executable payloads (XSS via
         * inline event handlers, `<script>` elements, or `href="javascript:"`).
         *
         * @example `'<svg viewBox="0 0 24 24"><path d="…"/></svg>'`
         */
        icon: string;

        /**
         * i18n key resolved at render time to produce the button's accessible label.
         *
         * @example `'search.buttonLabel'`
         */
        labelKey: string;

        /**
         * Dot-notation profile configuration key that controls visibility.
         * When `config.get(profileKey)` evaluates to `false`, the icon is hidden.
         *
         * @example `'modules.legend.enabled'`
         */
        profileKey: string;

        /**
         * Legacy profile key, read **only** when `profileKey` is not defined in the loaded
         * configuration: the canonical key wins whenever present. It exists to absorb the
         * `ui.show<Name>` keys that predate the rule placing a plugin's configuration under
         * `modules.<pluginId>` — an old profile keeps its button, a migrated one never reads
         * it. A new module must not declare one.
         *
         * @example `'ui.showPrint'`
         */
        legacyProfileKey?: string;

        /**
         * Whether the icon is visible when `profileKey` is absent from the profile.
         *
         * @default true
         */
        defaultVisible?: boolean;

        /**
         * Optional plugin identifier that must be loaded for this icon to appear.
         * When set, `GeoLeaf.plugins.isLoaded(requiresPlugin)` must return `true`.
         * Use for toolbar buttons backed by external plugins (not core built-ins).
         *
         * @example `'print'`
         */
        requiresPlugin?: string;

        /**
         * Optional toolbar action identifier mapped to `data-gl-toolbar-action`.
         * When set, the click handler dispatches the named action (e.g. `"search"`)
         * instead of opening the pane of the same id as the module.
         *
         * @example `'search'`
         */
        action?: string;

        /**
         * Rank among the functions of the same zone, when the profile brings no menu file. Lower
         * comes first.
         *
         * @default undefined — after the ordered ones, in registration order
         * @example `10`
         */
        order?: number;
    };

    /**
     * The same older declaration, for wide screens. Read when `mobileIcon` is absent or withheld.
     */
    desktopTabButton?: {
        /**
         * SVG icon markup. Same security constraints as `mobileIcon.icon`:
         * must be a static, hardcoded string — never user-supplied content.
         */
        icon: string;

        /** i18n key resolved at render time for the button's accessible label. */
        labelKey: string;

        /**
         * Dot-notation profile key controlling visibility.
         * When `config.get(profileKey)` evaluates to `false`, the button is hidden.
         */
        profileKey?: string;

        /** Legacy profile key — same semantics as `mobileIcon.legacyProfileKey`. */
        legacyProfileKey?: string;

        /** Whether the button is visible when `profileKey` is absent. @default true */
        defaultVisible?: boolean;

        /**
         * Plugin identifier that must be loaded for this button to appear.
         * Same semantics as `mobileIcon.requiresPlugin`.
         */
        requiresPlugin?: string;

        /** Toolbar action dispatched on click via `geoleaf:toolbar:action`. */
        action?: string;
    };
}

// ─── ICoreModule ──────────────────────────────────────────────────────────────

/**
 * Lifecycle contract for a GeoLeaf module that participates in boot.
 *
 * Modules are registered with `IModuleRegistry.register()` and initialised in
 * dependency order by `IModuleRegistry.init()`. Each module must implement
 * `init()` and `destroy()`, and declare its `dependencies` so the registry can
 * resolve the correct initialisation order.
 *
 * **Dependency declaration rules:**
 * - List only direct dependencies (not transitive).
 * - Reference dependencies by their `id` string.
 * - Circular dependencies are detected at registration time and throw a
 *   `GeoLeafError` with the full dependency cycle path in the message.
 *
 * ⚠️ **An edge declares a RANK, not only a data read — and the rank is observable.** The
 * in-core capabilities all declare `["geojson"]` while most of their `init()` bodies read no
 * geojson state at all (measured, module by module). The edge still does load-bearing work:
 * it places the capability in the LATE init wave — after `config` has merged the profile,
 * after `core-map`, after `ui` has mounted its controls, and before `ThemeEngineModule`,
 * whose `init()` is what dispatches `geoleaf:theme:applied` (and through the reveal,
 * `geoleaf:app:ready`). On a profile without a default theme, the boot dispatches
 * `geoleaf:app:ready` once `registry.init()` has returned — after every module either way. (It
 * used to fire from inside `ui`'s `init()`, i.e. BEFORE this wave, and the capabilities that
 * mount on it never did.) Removing an edge moves the module to the FIRST wave, which visibly
 * reorders map controls (stacking follows insertion), changes introspection ranks, and
 * re-times every listener armed at init relative to the kernel emitters. Do not delete an
 * edge because its init "reads nothing" — that was measured true for thirteen of fourteen,
 * and deleting was still the wrong gesture. Change an edge only with the boot sequence of a
 * shipped bundle in front of you, and re-verify at execution: no gate guards this order.
 *
 * ⚠ Classes implement THIS interface, never the {@link ICoreModule} union —
 * TypeScript's `implements` clause rejects union types.
 *
 * @example
 * ```typescript
 * class ExampleModule implements ILifecycleModule {
 *     readonly id = 'example';
 *     readonly dependencies = ['geojson'] as const;
 *     readonly ui: IModuleUISlot = { … };
 *
 *     async init(adapter: IMapAdapter, config: IGeoLeafConfig): Promise<void> {
 *         // … setup
 *     }
 *
 *     destroy(): void {
 *         // … cleanup
 *     }
 * }
 * ```
 */
export interface ILifecycleModule {
    /**
     * Unique module identifier within the GeoLeaf instance.
     *
     * The registry enforces uniqueness — registering two modules with the same
     * `id` throws a `GeoLeafError`. Use lowercase kebab-case.
     *
     * @example `'geojson'`, `'route'`, `'legend'`, `'layer-manager'`
     */
    readonly id: string;

    /**
     * IDs of modules that must be fully initialised before this module's
     * `init()` is called.
     *
     * The registry resolves a topological order from these declarations.
     * An empty array means this module has no dependencies.
     *
     * Use `as const` in implementing classes for best type inference:
     * ```typescript
     * readonly dependencies = ['poi', 'ui'] as const;
     * ```
     */
    readonly dependencies: readonly string[];

    /**
     * Optional UI slot declaration.
     *
     * Declare this when the module offers functions to the menu.
     */
    readonly ui?: IModuleUISlot;

    /**
     * Initialises the module.
     *
     * Called by the registry after all declared dependencies are ready.
     * Guaranteed postconditions at call time:
     * - `adapter.isReady()` returns `true`
     * - `config.isLoaded()` returns `true`
     * - All modules listed in `dependencies` have completed their `init()`
     *
     * Returning `void` (synchronous) is allowed for modules that do not
     * perform async work. The registry handles both with `Promise.resolve()`.
     *
     * @param adapter - Engine-agnostic map adapter (MapLibre).
     * @param config - Read-only configuration access.
     */
    init(adapter: IMapAdapter, config: IGeoLeafConfig): Promise<void> | void;

    /**
     * Tears down the module and releases all resources.
     *
     * Must remove every event listener, DOM node, and layer reference created
     * during `init()`. After `destroy()`, the module must be safe to garbage
     * collect.
     *
     * Called by the registry in reverse dependency order (dependants are
     * destroyed before their dependencies).
     */
    destroy(): void;
}

/**
 * A registration that contributes **only** a UI slot — no boot lifecycle.
 *
 * This is the shape a lazy plugin uses to place a button
 * without embarking any code at boot: the registry stores it for UI queries and
 * never calls lifecycle hooks on it.
 *
 * ⚠ This shape is **not** a recent addition — it is what `ModuleRegistry.register()`
 * has always accepted (`app/module-registry.ts` validates exactly these two
 * shapes) and what every plugin already passes. It was simply absent from the
 * contract, which declared `dependencies`, `init` and `destroy` as required. The
 * omission was invisible while the contract stayed private; publishing it (API
 * publique S3) is what forced the correction, since the 8 real call sites —
 * the `entry.ts` of `addpoi`, `editor`, `geocoding`, `measure` and `print`,
 * `storage/…/toolbar-registration.ts` and the `_plugin-template` entry —
 * would all have been rejected by the type they are supposed to satisfy.
 *
 * @example
 * ```typescript
 * GeoLeaf.registry.register({
 *     id: 'my-plugin',
 *     ui: { mobileIcon: { icon: '<svg …>', labelKey: '…', profileKey: '…', action: 'my-plugin' } },
 * });
 * ```
 */
export interface IUISlotModule {
    /**
     * Unique module identifier within the GeoLeaf instance.
     *
     * Same uniqueness rule as {@link ILifecycleModule.id} — the registry is
     * idempotent, so re-registering the same `id` is a silent no-op.
     */
    readonly id: string;

    /**
     * Declared dependencies, if any.
     *
     * Optional here (unlike {@link ILifecycleModule}) because a UI-only slot has
     * no `init()` to order. The registry reads it as `dependencies ?? []`
     * (`app/module-registry.ts`).
     */
    readonly dependencies?: readonly string[];

    /** UI slot declaration — **required**: it is the whole point of this shape. */
    readonly ui: IModuleUISlot;

    /** Never present. A slot carrying `init` is a {@link ILifecycleModule}. */
    init?: never;

    /** Never present. A slot carrying `destroy` is a {@link ILifecycleModule}. */
    destroy?: never;
}

/**
 * What `IModuleRegistry.register()` accepts — a lifecycle module **or** a
 * UI-only slot.
 *
 * The registry enforces the same disjunction at runtime: providing one of
 * `init`/`destroy` without the other throws, and providing neither without a
 * `ui` throws too (`app/module-registry.ts`).
 *
 * ⚠ Classes cannot `implements` a union. Implement {@link ILifecycleModule}
 * directly — the 19 in-core modules all do.
 */
export type ICoreModule = ILifecycleModule | IUISlotModule;

// ─── IModuleRegistry ──────────────────────────────────────────────────────────

/**
 * A module whose `init()` threw or rejected, as `IModuleRegistry.init()` reports it to
 * {@link ModuleInitOptions.onModuleError}.
 */
export interface ModuleInitFailure {
    /** The id of the module that failed. */
    readonly id: string;
    /** What its `init()` threw, or the reason it rejected with. */
    readonly error: unknown;
    /**
     * Every module that depends on it, directly or not, in initialisation order. None of them
     * has run — and with `"continue"`, none of them will.
     */
    readonly skipped: readonly string[];
}

/** Options of `IModuleRegistry.init()`. */
export interface ModuleInitOptions {
    /**
     * Decides what a module whose `init()` fails does to the rest of the initialisation.
     *
     * `"continue"` isolates the failure: the modules that depend on it are not initialised,
     * `getActiveModules()` lists neither them nor the failed module, `destroy()` never calls a
     * module that did not run — the failed one is still torn down, its `init()` may have run in
     * part — and every other module is initialised. `"abort"` rejects `init()` with the module's
     * error, which is also what happens without this option.
     *
     * @param failure - The module that failed, and the modules that depend on it.
     * @returns `"continue"` or `"abort"`.
     */
    readonly onModuleError?: (failure: ModuleInitFailure) => "continue" | "abort";

    /**
     * Asked before each module's `init()`: `false` stops the initialisation there, and the
     * modules not reached yet never start. `init()` then resolves without an error.
     *
     * This is how a caller ends a run it no longer wants — an application unmounted while it
     * was starting. `destroy()` is refused while `init()` runs; the caller stops it with this,
     * waits for `init()` to settle, then destroys: only the modules that started are torn down.
     *
     * @returns `true` to go on, `false` to stop before the next module.
     */
    readonly shouldContinue?: () => boolean;
}

/**
 * Orchestrates the GeoLeaf module lifecycle.
 *
 * The registry is the single entry point for module management:
 * - Modules are **registered** before `init()` is called.
 * - On `init()`, the registry performs a topological sort of all registered
 *   modules and calls each `module.init()` in the resolved order.
 * - On `destroy()`, modules are torn down in reverse initialisation order.
 *
 * The registry is exposed on the `GeoLeaf` namespace to allow
 * third-party modules to self-register:
 * ```typescript
 * GeoLeaf.registry.register(new MyCustomModule());
 * ```
 *
 * @example
 * ```typescript
 * const registry: IModuleRegistry = new ModuleRegistry();
 * registry.register(new ConfigModule());
 * registry.register(new GeoJSONModule());
 * await registry.init(adapter, config);
 *
 * const geojson = registry.get<GeoJSONModule>('geojson');
 * ```
 */
export interface IModuleRegistry {
    /**
     * Registers a module descriptor with the registry.
     *
     * Idempotent: a module already registered under the same `id` wins, and a second call is a
     * no-op.
     *
     * Registering after `init()` — a plugin whose bundle loads on demand — stores the module.
     * A lifecycle module is not initialised for the application already running, which it
     * joined by itself, but `destroy()` reaches it: it is torn down with the others, and
     * initialised like them from the next `init()` on. A UI slot is not drawn before the next
     * mount, the menu being composed once per boot, and a warning says so.
     *
     * Throws a `GeoLeafError` when the module is neither a lifecycle module (`init` and
     * `destroy`, both functions) nor a UI-only slot (`{ id, ui }`).
     *
     * @param module - The module to register.
     */
    register(module: ICoreModule): void;

    /**
     * Resolves the dependency graph and initialises all registered modules
     * in topological order.
     *
     * Rejects with a `GeoLeafError` if a circular dependency is detected — the message
     * includes the full cycle path (e.g. `"A → B → A"`) — or if a module declares a
     * dependency that is not registered.
     *
     * Returns a Promise that resolves when all modules have completed `init()`.
     * If any module's `init()` rejects, the returned Promise rejects with
     * that error (subsequent modules are not initialised) — unless
     * `options.onModuleError` answers `"continue"`: the failure is then isolated to that
     * module and to the modules that depend on it (see {@link ModuleInitOptions}).
     *
     * @param adapter - Engine-agnostic map adapter.
     * @param config - Read-only configuration access.
     * @param options - `onModuleError`, to isolate a module failure instead of rejecting.
     */
    init(adapter: IMapAdapter, config: IGeoLeafConfig, options?: ModuleInitOptions): Promise<void>;

    /**
     * Retrieves a registered module by its id, cast to type `T`.
     *
     * Throws a `GeoLeafError` when no module with the given id is registered.
     * Use `has()` first when presence is uncertain.
     *
     * @param id - The module's `id` string.
     * @throws `GeoLeafError` if no module with the given id exists.
     *
     * @example
     * ```typescript
     * const geojson = registry.get<GeoJSONModule>('geojson');
     * geojson.destroy();
     * ```
     */
    get<T extends ICoreModule = ICoreModule>(id: string): T;

    /**
     * Returns `true` if a module with the given id is registered.
     *
     * @param id - The module's `id` string.
     */
    has(id: string): boolean;

    /**
     * Returns `true` if `init()` has already been called on this registry.
     *
     * Use this guard before calling `register()` in contexts where the registry
     * may have already been initialised (e.g. double-boot scenarios).
     */
    isInitialized(): boolean;

    /**
     * Returns all registered modules in insertion order.
     *
     * The returned array is read-only — use `register()` to add modules.
     */
    getAll(): readonly ICoreModule[];

    /**
     * Collects and returns the `ui` slot of every module that declares one.
     *
     * Tells what the modules offer to the interface, without naming their classes.
     *
     * Returns an empty array when no module declares a UI slot.
     */
    getUISlots(): IModuleUISlot[];

    /**
     * Destroys the modules that started, in reverse initialisation order, and re-arms the
     * registry: a later `init()` runs every module again.
     *
     * Each module's `destroy()` is called exactly once. Errors in individual
     * `destroy()` calls are logged but do not interrupt the teardown sequence —
     * all modules are destroyed regardless of individual failures. A module that never ran is
     * not destroyed: one skipped because a module it depends on failed (see
     * {@link ModuleInitOptions}), or one an initialisation stopped by `shouldContinue` never
     * reached.
     *
     * Refused — logged, nothing torn down — while `init()` is still running.
     */
    destroy(): void;

    /**
     * Returns the schema of a registered module, or `null` if no module
     * with the given id is registered.
     *
     * The returned object is a lightweight metadata view — it does not expose
     * internal module state. `IModuleSchema` is enriched as capability
     * schemas (config, capabilities, metadata) get defined.
     *
     * @param id - Module id (e.g. `'poi'`, `'route'`, `'search'`).
     */
    getModuleSchema(id: string): IModuleSchema | null;

    /**
     * Returns a read-only snapshot of the modules that are running, in insertion order.
     *
     * Includes both built-in modules (registered before `init()`) and lazily
     * registered plugin modules (registered after `init()`). Leaves out a module whose
     * capability gate (`isEnabled()`) answers `false` and — under
     * `onModuleError: () => "continue"` — a module whose `init()` failed and the modules
     * skipped because they depend on it.
     */
    getActiveModules(): readonly IModuleInfo[];
}
