/*!
 * @geoleaf-plugins/timeline — The second plane
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A date drawn over the one on screen, invisible until it is ready.
 *
 * Its layers copy those of the map and sit each right above its original, so that nothing changes
 * place. They live for the length of a change of date, and never carry a label: the engine fades
 * labels itself.
 */

import { declareOwnedStyleIds } from "@geoleaf/host-runtime";
import type { EngineLayer, EngineMap } from "./engine.js";
import { cutTransition, drawAt, fadesOf, type Fade } from "./fade.js";
import { OWNER } from "./host.js";

const PREFIX = "gl-timeline-";

/** What a dated layer draws on the second plane. */
export interface PlaneContent {
    /** The engine layers to copy. */
    readonly layers: readonly string[];
    /** Sources of its own, by the name `change` gives them. */
    readonly sources: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
    /** What differs from the original. */
    change(layer: EngineLayer): Partial<EngineLayer>;
}

/**
 * The opacity a copy waits at: no pixel shows it, yet the engine draws it. At 0 it would skip it, and
 * the graphics card would first meet a heavy layer on the first image of the fade.
 */
const UNSEEN = 0.001;

let serial = 0;

/** The second plane of one change of date. */
export class Plane {
    private readonly added: string[] = [];
    private readonly owned: string[] = [];
    private readonly drawn = new Set<string>();
    private readonly owners = new Map<string, string>();
    readonly fades: Fade[] = [];

    /** @param map - The map. */
    constructor(private readonly map: EngineMap) {}

    /** The sources to wait for. */
    get sources(): string[] {
        return [...this.drawn];
    }

    /** The sources the plane brought to the map. */
    get ownSources(): readonly string[] {
        return this.owned;
    }

    /**
     * The dated layers some sources draw.
     *
     * @param sources - The sources.
     * @returns The ids, each once.
     */
    ownersOf(sources: readonly string[]): string[] {
        return [...new Set(sources.map((source) => this.owners.get(source) ?? source))];
    }

    /**
     * Adds a dated layer to the plane.
     *
     * @param owner - The id of the layer.
     * @param content - What it draws.
     */
    add(owner: string, content: PlaneContent): void {
        const mark = `${PREFIX}${++serial}-`;
        const names = new Map<string, string>();
        for (const [name, source] of Object.entries(content.sources)) {
            this.map.addSource(mark + name, { ...source });
            this.owned.push(mark + name);
            names.set(name, mark + name);
        }
        for (const id of content.layers) {
            const source = this.copy(id, mark, names, content);
            if (source) this.owners.set(source, owner);
        }
        this.declare();
    }

    private copy(
        id: string,
        mark: string,
        names: ReadonlyMap<string, string>,
        content: PlaneContent
    ): string | null {
        const original = this.map.getLayer(id)?.serialize();
        if (!original || fadesOf(original) === null) return null;
        const changed: EngineLayer = { ...original, ...content.change(original), id: mark + id };
        const copy = { ...changed, source: names.get(changed.source) ?? changed.source };
        const order = this.map.getLayersOrder();
        this.map.addLayer(copy, order[order.indexOf(id) + 1]);
        this.added.push(copy.id);
        this.drawn.add(copy.source);
        for (const fade of fadesOf(copy) ?? []) {
            this.fades.push(fade);
            cutTransition(this.map, fade);
            drawAt(this.map, fade, UNSEEN);
        }
        if (copy.type === "raster") {
            this.map.setPaintProperty(copy.id, "raster-fade-duration", 0);
        }
        return copy.source;
    }

    /** Takes the plane off the map. */
    remove(): void {
        for (const id of this.added) if (this.map.getLayer(id)) this.map.removeLayer(id);
        for (const id of this.owned) if (this.map.getSource(id)) this.map.removeSource(id);
        this.added.length = this.owned.length = this.fades.length = 0;
        this.drawn.clear();
        this.owners.clear();
        declareOwnedStyleIds(this.map, OWNER, null);
    }

    /** So that a change of basemap carries it over rather than taking it for the old style's. */
    private declare(): void {
        declareOwnedStyleIds(this.map, OWNER, { layerIds: this.added, sourceIds: this.owned });
    }
}
