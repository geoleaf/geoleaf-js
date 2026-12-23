/**
 * The core's credit control, in place of the engine's: same markup, same display rules, and every
 * credit — a remote style's included — through the core's allowlist, never handed to the page as
 * a string.
 *
 * Display rules taken from the engine's own control (MapLibre 6.12, no `compact` option), which
 * the providers' terms ask for: at most 640 px wide, expanded at load and folded at the first
 * drag; wider, always expanded.
 */

import { describe, expect, it, vi } from "vitest";

const { CoreAttributionControl } =
    await import("../../src/adapters/maplibre/maplibre-attribution-control.js");
const { flushMapCleanups } =
    await import("../../src/adapters/maplibre/maplibre-event-subscriptions.js");

interface FakeLayer {
    id: string;
    source?: string;
    minzoom?: number;
    maxzoom?: number;
    visibility?: "visible" | "none";
}

/** A map exposing only the public engine API the control reads. */
function fakeMap(opts: {
    layers: FakeLayer[];
    sources: Record<string, string | undefined>;
    terrain?: string;
    zoom?: number;
    width?: number;
    height?: number;
}) {
    const handlers: Record<string, Array<(e?: unknown) => void>> = {};
    const canvas = document.createElement("div");
    Object.defineProperty(canvas, "offsetWidth", { get: () => opts.width ?? 1280 });
    const container = document.createElement("div");
    Object.defineProperty(container, "clientHeight", { get: () => opts.height ?? 800 });
    const map = {
        opts,
        getLayersOrder: () => opts.layers.map((l) => l.id),
        getLayer: (id: string) => opts.layers.find((l) => l.id === id),
        getLayoutProperty: (id: string, name: string) =>
            name === "visibility" ? opts.layers.find((l) => l.id === id)?.visibility : undefined,
        getSource: (id: string) =>
            id in opts.sources ? { attribution: opts.sources[id] } : undefined,
        getTerrain: () => (opts.terrain ? { source: opts.terrain } : null),
        getZoom: () => opts.zoom ?? 10,
        getCanvasContainer: () => canvas,
        getContainer: () => container,
        on: vi.fn((type: string, fn: (e?: unknown) => void) => {
            (handlers[type] ??= []).push(fn);
        }),
        off: vi.fn((type: string, fn: (e?: unknown) => void) => {
            handlers[type] = (handlers[type] ?? []).filter((h) => h !== fn);
        }),
        fire(type: string, e?: unknown) {
            for (const h of handlers[type] ?? []) h(e);
        },
        handlers,
    };
    return map;
}

function mount(map: ReturnType<typeof fakeMap>) {
    const control = new CoreAttributionControl();
    const el = control.onAdd(map) as HTMLDetailsElement;
    document.body.append(el);
    const inner = el.querySelector(".maplibregl-ctrl-attrib-inner") as HTMLElement;
    return { control, el, inner };
}

/** The credits the control shows, as text, one per « | ». */
const shown = (map: ReturnType<typeof fakeMap>): string[] =>
    (mount(map).inner.textContent ?? "").split(" | ").filter((t) => t !== "");

describe("la collecte — les sources affichées, réduites comme le moteur", () => {
    it("une couche visible crédite sa source ; masquée ou hors zoom, non ; le relief, oui", () => {
        const map = fakeMap({
            layers: [
                { id: "a", source: "osm" },
                { id: "b", source: "hidden", visibility: "none" },
                { id: "c", source: "far", minzoom: 14 },
                { id: "d", source: "near", maxzoom: 10 },
                { id: "bg" },
            ],
            sources: { osm: "© OSM", hidden: "© H", far: "© F", near: "© N", dem: "© DEM" },
            terrain: "dem",
            zoom: 10,
        });
        expect(shown(map)).toEqual(["© OSM", "© DEM"]);
    });

    it("retire les crédits vides et ceux contenus dans un autre, du plus court au plus long", () => {
        const map = fakeMap({
            layers: [
                { id: "1", source: "a" },
                { id: "2", source: "b" },
                { id: "3", source: "c" },
                { id: "4", source: "d" },
            ],
            sources: { a: "© OSM", b: "© OSM contributors, SRTM", c: "  ", d: "© Esri" },
        });
        expect(shown(map)).toEqual(["© Esri", "© OSM contributors, SRTM"]);
    });
});

describe("CoreAttributionControl — balisage et contenu", () => {
    it("rend le balisage du moteur, avec le libellé traduit ou anglais", () => {
        const { el } = mount(
            fakeMap({ layers: [{ id: "a", source: "s" }], sources: { s: "© S" } })
        );
        expect(el.tagName).toBe("DETAILS");
        expect(el.className).toContain("maplibregl-ctrl maplibregl-ctrl-attrib");
        const button = el.querySelector("summary.maplibregl-ctrl-attrib-button");
        expect(button?.getAttribute("aria-label")).toBeTruthy();
        expect(button?.getAttribute("title")).toBe(button?.getAttribute("aria-label"));
        expect(new CoreAttributionControl().getDefaultPosition()).toBe("bottom-right");
    });

    it("joint les crédits par « | » et garde les liens sûrs, ouverts dans un nouvel onglet", () => {
        const { inner } = mount(
            fakeMap({
                layers: [
                    { id: "1", source: "a" },
                    { id: "2", source: "b" },
                ],
                sources: {
                    a: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
                    b: "© Esri",
                },
            })
        );
        expect(inner.textContent).toBe("© Esri | © OpenStreetMap");
        const link = inner.querySelector("a");
        expect(link?.getAttribute("href")).toBe("https://www.openstreetmap.org/copyright");
        expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
        expect(link?.getAttribute("target")).toBe("_blank");
    });

    it("🔴 un crédit hostile, même venu d'un style distant que le core n'a jamais vu, est réduit à du texte", () => {
        const { inner } = mount(
            fakeMap({
                layers: [{ id: "1", source: "remote" }],
                sources: {
                    remote: '© Fond<img src=x onerror="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">lien</a>',
                },
            })
        );
        expect(inner.innerHTML).not.toMatch(/<img|<script|onerror|javascript:/i);
        expect(inner.textContent).toContain("© Fond");
        expect(inner.textContent).toContain("lien");
    });

    it("sans crédit : la classe vide, aucun contenu", () => {
        const { el, inner } = mount(fakeMap({ layers: [{ id: "bg" }], sources: {} }));
        expect(el.classList.contains("maplibregl-attrib-empty")).toBe(true);
        expect(inner.childNodes.length).toBe(0);
    });

    it("se met à jour sur les métadonnées d'une source, pas sur une tuile", () => {
        const map = fakeMap({ layers: [{ id: "1", source: "a" }], sources: { a: undefined } });
        const { inner } = mount(map);
        map.opts.sources.a = "© TileJSON";
        map.fire("sourcedata", { dataType: "source", sourceDataType: "content" });
        expect(inner.textContent).toBe("");
        map.fire("sourcedata", { dataType: "source", sourceDataType: "metadata" });
        expect(inner.textContent).toBe("© TileJSON");
    });
});

describe("CoreAttributionControl — règles d'affichage", () => {
    it("au plus 640 px : déplié au chargement, replié au premier glissé, rouvert au clic", () => {
        const map = fakeMap({
            layers: [{ id: "1", source: "a" }],
            sources: { a: "© A" },
            width: 412,
        });
        const { el } = mount(map);
        expect(el.hasAttribute("open")).toBe(true);
        expect(el.className).toContain("maplibregl-compact maplibregl-compact-show");
        map.fire("drag");
        expect(el.classList.contains("maplibregl-compact")).toBe(true);
        expect(el.classList.contains("maplibregl-compact-show")).toBe(false);
        (el.querySelector("summary") as HTMLElement).click();
        expect(el.classList.contains("maplibregl-compact-show")).toBe(true);
    });

    /**
     * A compact credit `credit` px high once expanded (84 px, four lines, unless said), 24 px
     * folded, on a map `height` px high.
     */
    function tallCredit(height: number, credit = 84) {
        const map = fakeMap({
            layers: [{ id: "1", source: "a" }],
            sources: { a: "© A" },
            width: 320,
            height,
        });
        const { el } = mount(map);
        Object.defineProperty(el, "offsetHeight", {
            get: () => (el.classList.contains("maplibregl-compact-show") ? credit : 24),
        });
        map.fire("resize");
        return { map, el, expanded: () => el.classList.contains("maplibregl-compact-show") };
    }

    it("🔴 trop haut pour la carte : il démarre replié, et son bouton l'ouvre", () => {
        const { map, el, expanded } = tallCredit(256);
        expect(el.classList.contains("maplibregl-compact")).toBe(true);
        expect(expanded()).toBe(false);
        (el.querySelector("summary") as HTMLElement).click();
        expect(expanded()).toBe(true);
        // The user's choice stands, whatever the next measure says.
        map.fire("resize");
        expect(expanded()).toBe(true);
    });

    it("🔴 sur un téléphone, quatre lignes de crédit démarrent repliées, dépliables au toucher", () => {
        // Up to a quarter of a phone's screen stood under the credits of a map of many layers.
        const { el, expanded } = tallCredit(844);
        expect(expanded()).toBe(false);
        (el.querySelector("summary") as HTMLElement).click();
        expect(expanded()).toBe(true);
    });

    it("trois lignes y restent dépliées, et un crédit replié se redéplie quand la carte grandit", () => {
        expect(tallCredit(844, 64).expanded()).toBe(true);
        const { map, expanded } = tallCredit(256, 64);
        expect(expanded()).toBe(false);
        map.opts.height = 844;
        map.fire("resize");
        expect(expanded()).toBe(true);
    });

    it("replié par un glissé, il ne se redéplie pas à un redimensionnement", () => {
        const { map, expanded } = tallCredit(844, 64);
        map.fire("drag");
        map.fire("resize");
        expect(expanded()).toBe(false);
    });

    it("plus large : toujours déplié, sans repli au glissé", () => {
        const map = fakeMap({
            layers: [{ id: "1", source: "a" }],
            sources: { a: "© A" },
            width: 1280,
        });
        const { el } = mount(map);
        map.fire("drag");
        expect(el.hasAttribute("open")).toBe(true);
        expect(el.classList.contains("maplibregl-compact")).toBe(false);
    });

    it("un redimensionnement vers le large retire le repli", () => {
        const map = fakeMap({
            layers: [{ id: "1", source: "a" }],
            sources: { a: "© A" },
            width: 412,
        });
        const { el } = mount(map);
        map.opts.width = 1280;
        map.fire("resize");
        expect(el.classList.contains("maplibregl-compact")).toBe(false);
        expect(el.hasAttribute("open")).toBe(true);
    });
});

describe("CoreAttributionControl — destruction", () => {
    it("🔴 se détache avec les nettoyages de la carte : écouteurs retirés, élément ôté", () => {
        const map = fakeMap({ layers: [{ id: "1", source: "a" }], sources: { a: "© A" } });
        const { el } = mount(map);
        flushMapCleanups(map);
        for (const type of ["styledata", "sourcedata", "terrain", "resize", "drag"]) {
            expect(map.handlers[type] ?? []).toHaveLength(0);
        }
        expect(el.isConnected).toBe(false);
    });
});
