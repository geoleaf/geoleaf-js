/**
 * What `apps/geoleaf-app/init.js` reads that no package declares.
 *
 * The file is checked against the core's published ambient types; this adds the two things that
 * only exist in a deployed application: the plugin bundles `build-deploy.cjs` copies beside it,
 * and the development objects the local bootstrap sets on `window`.
 */

export {};

/** Every member of `T`, present: what a facade object holds once it is mounted. */
type Mounted<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };

type CoreNamespace = NonNullable<Window["GeoLeaf"]>;

declare global {
    /**
     * The namespace as the application's bootstrap finds it.
     *
     * The core declares every member optional, because the namespace is assembled across its boot
     * phases. `init.js` is a module script placed after the core's: when it runs, the facades the
     * core mounts at load are there, each with its methods. A facade is still tested before use
     * where the bootstrap already tested it.
     */
    type GeoLeafAtBoot = Omit<CoreNamespace, "plugins" | "I18n" | "Config"> & {
        plugins?: Mounted<NonNullable<CoreNamespace["plugins"]>>;
        I18n?: Mounted<NonNullable<CoreNamespace["I18n"]>>;
        Config?: Mounted<NonNullable<CoreNamespace["Config"]>>;
    };

    /** A plugin facade that takes the development configuration of the local variant. */
    interface DevConfigurable {
        configure(config: Record<string, unknown>): unknown;
    }

    /** The three plugin facades the bootstrap configures on a development workstation. */
    interface GeoLeafPluginApis {
        Connector: DevConfigurable;
        Isochrone: DevConfigurable;
        Routing: DevConfigurable;
    }

    /** A plugin's block in a profile, as far as the bootstrap reads it to decide a preload. */
    interface PluginBlock {
        enabled?: unknown;
        mode?: unknown;
        transport?: unknown;
        source?: unknown;
        joins?: unknown;
        defaultVisible?: unknown;
    }

    /** A node of the merged profile configuration: the keys the bootstrap looks for, among any. */
    interface ConfigNode {
        id?: unknown;
        showCredentialButton?: unknown;
        realtime?: PluginBlock | null;
        geocoding?: PluginBlock | null;
        "position-share"?: PluginBlock | null;
        "spatial-join"?: PluginBlock | null;
        table?: PluginBlock | null;
        time?: unknown;
        [key: string]: unknown;
    }

    interface Window {
        /** Connector configuration of the local variant — set by its bootstrap, absent elsewhere. */
        GEOLEAF_DEV_CONNECTOR?: Record<string, unknown>;
        /** Isochrone engine configuration of the local variant. */
        GEOLEAF_DEV_ISOCHRONE?: Record<string, unknown>;
        /** Routing engine configuration of the local variant. */
        GEOLEAF_DEV_ROUTING?: Record<string, unknown>;
    }
}
