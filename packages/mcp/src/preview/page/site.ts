/*!
 * @geoleaf/mcp — the page of an exported site
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The script of a site `export_profile` wrote: it starts the map on the profile the folder holds,
 * and does nothing else. It is a variant of the preview page with no server behind it — no
 * session, no channel, nothing to answer: whoever opens the page reads files, and only files.
 *
 * Every address is resolved against this script, which sits at the root of the folder: the site
 * works under `/` as under `/maps/holidays/`. The folder of the profiles is named here, in full:
 * left to the core, it would be guessed from the page's path.
 *
 * What the map must load is written by the export on the map's element: the profile (`data-profile`)
 * and the plugins, in order (`data-plugins`). Both are checked identifiers; a page whose attributes
 * were edited into something else starts nothing.
 */

/**
 * The parts of the GeoLeaf namespace this page uses: a subset of what the preview page declares on
 * `window` (`page.ts`, compiled with this file), which is where the core's bundle sets it.
 */
interface SiteHost {
    readonly plugins: {
        registerLazy(id: string, loader: () => Promise<unknown>): void;
        load(id: string): Promise<unknown>;
    };
    mount(
        target: HTMLElement,
        options: Record<string, unknown>
    ): { readonly ready: Promise<unknown> };
    readonly GeoJSON: { setWorkerUrl(url: string): void };
}

/** An identifier the export could have written. */
const IDENTIFIER = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

/** The longest failure text shown. */
const MAX_TEXT = 300;

/** An address of the folder, from this script's own. */
function at(path: string): string {
    return new URL(path, import.meta.url).href;
}

/** Says, over the map, that it did not start. Text only. */
function say(text: string): void {
    const el = document.getElementById("gl-site-banner");
    if (el === null) return;
    el.textContent = text;
    el.hidden = false;
}

const FAILED = navigator.language.toLowerCase().startsWith("fr")
    ? "La carte n'a pas démarré : "
    : "The map did not start: ";

async function start(container: HTMLElement): Promise<void> {
    const profile = container.dataset["profile"] ?? "";
    const plugins = (container.dataset["plugins"] ?? "").split(" ").filter((p) => p !== "");
    if (!IDENTIFIER.test(profile) || !plugins.every((p) => IDENTIFIER.test(p))) {
        throw new Error("the page names no profile");
    }
    const engine: unknown = await import(at("engine/maplibre-gl.mjs"));
    await import(at("core/geoleaf.esm.js"));
    const gl: SiteHost | undefined = window.GeoLeaf;
    if (gl === undefined) throw new Error("the map's code did not load");
    // The core looks for its worker next to a `<script>` named after it; loaded by `import()`, it
    // has none to find.
    gl.GeoJSON.setWorkerUrl(at("core/geojson-worker.js"));
    for (const id of plugins) {
        gl.plugins.registerLazy(id, () => import(at(`plugins/${id}/geoleaf-${id}.plugin.js`)));
    }
    const handle = gl.mount(container, {
        maplibregl: engine,
        profile,
        config: {
            data: { activeProfile: profile, profilesBasePath: new URL(at("profiles")).pathname },
        },
        // One after the other, in the order given: a plugin may refuse to load before another.
        beforeBoot: async () => {
            for (const id of plugins) await gl.plugins.load(id);
        },
    });
    await handle.ready;
}

const map = document.getElementById("geoleaf-map");
if (map !== null) {
    start(map).catch((err: unknown) => {
        say(FAILED + (err instanceof Error ? err.message : String(err)).slice(0, MAX_TEXT));
    });
}

// A module: its declarations stay its own.
export {};
