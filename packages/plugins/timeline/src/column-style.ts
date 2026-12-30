/*!
 * @geoleaf-plugins/timeline — The column a style reads
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A style names one property for every date. To draw a date, its layers are made to read that date's
 * column in its place: the features themselves are not sent again, which on a heavy layer would hold
 * the page for several images at every date.
 */

import type { EngineLayer, EngineMap } from "./engine.js";

type Part = "paint" | "layout" | "filter";

interface Drawn {
    readonly id: string;
    readonly part: Part;
    readonly name: string;
    /** The value the style gave. */
    readonly base: unknown;
    /** The value put in its place, as text: another one there means the style was drawn again. */
    readonly ours: string;
}

/** A property no data carries: reading it gives no value. */
const NO_COLUMN = "__gl_timeline_none__";

function isReading(value: readonly unknown[], property: string): boolean {
    const [operator, name] = value;
    return (operator === "get" || operator === "has") && name === property && value.length === 2;
}

function reads(value: unknown, property: string): boolean {
    if (typeof value !== "object" || value === null) return false;
    if (Array.isArray(value) && isReading(value, property)) return true;
    return Object.values(value).some((item) => reads(item, property));
}

/** Reads one property in place of another, anywhere in an expression. */
function reading(value: unknown, from: string, to: string): unknown {
    if (Array.isArray(value)) {
        return isReading(value, from)
            ? [value[0], to]
            : value.map((item: unknown) => reading(item, from, to));
    }
    if (typeof value !== "object" || value === null) return value;
    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, reading(item, from, to)])
    );
}

function* propertiesOf(layer: EngineLayer): Generator<[Part, string, unknown]> {
    for (const [name, value] of Object.entries(layer.paint ?? {})) yield ["paint", name, value];
    for (const [name, value] of Object.entries(layer.layout ?? {})) yield ["layout", name, value];
    if (layer.filter !== undefined) yield ["filter", "", layer.filter];
}

function write(map: EngineMap, { id, part, name }: Drawn, value: unknown): void {
    if (part === "paint") map.setPaintProperty(id, name, value);
    else if (part === "layout") map.setLayoutProperty(id, name, value);
    else map.setFilter(id, value);
}

/** The styles of a layer, made to read one column or another. */
export class ColumnStyle {
    private readonly drawn = new Map<string, Drawn>();

    /** @param as - The property the style names. */
    constructor(private readonly as: string) {}

    /** The value the style gave, whatever was put in its place. */
    private baseOf(key: string, value: unknown): unknown {
        const drawn = this.drawn.get(key);
        return drawn && drawn.ours === JSON.stringify(value) ? drawn.base : value;
    }

    /**
     * Whether a layer reads the shared name itself: its style was drawn again since.
     *
     * @param layer - The engine layer.
     */
    isFresh(layer: EngineLayer): boolean {
        return [...propertiesOf(layer)].some(([, , value]) => reads(value, this.as));
    }

    /**
     * Whether a layer changes with the date: an outline of one colour is the same at every date, and
     * drawing it twice would cost as much as the areas.
     *
     * @param layer - The engine layer.
     */
    isDated(layer: EngineLayer): boolean {
        return [...propertiesOf(layer)].some(([part, name, value]) =>
            reads(this.baseOf([layer.id, part, name].join("\n"), value), this.as)
        );
    }

    /**
     * The style of a layer, reading a column.
     *
     * @param layer - The engine layer.
     * @param column - The column, or `null` for a date without one.
     */
    at(layer: EngineLayer, column: string | null): Partial<EngineLayer> {
        const paint: [string, unknown][] = [];
        const layout: [string, unknown][] = [];
        let filter: unknown;
        for (const [part, name, value] of propertiesOf(layer)) {
            const base = this.baseOf([layer.id, part, name].join("\n"), value);
            const next = reading(base, this.as, column ?? NO_COLUMN);
            if (part === "filter") filter = next;
            else (part === "paint" ? paint : layout).push([name, next]);
        }
        return {
            paint: Object.fromEntries(paint),
            layout: Object.fromEntries(layout),
            ...(filter !== undefined && { filter }),
        };
    }

    /**
     * Makes a layer of the map read a column.
     *
     * @param map - The map.
     * @param layer - The engine layer.
     * @param column - The column, or `null` for a date without one.
     */
    draw(map: EngineMap, layer: EngineLayer, column: string | null): void {
        for (const [part, name, value] of propertiesOf(layer)) {
            const key = [layer.id, part, name].join("\n");
            const base = this.baseOf(key, value);
            if (!reads(base, this.as)) {
                this.drawn.delete(key);
                continue;
            }
            const next = reading(base, this.as, column ?? NO_COLUMN);
            const drawn = { id: layer.id, part, name, base, ours: JSON.stringify(next) };
            this.drawn.set(key, drawn);
            if (drawn.ours !== JSON.stringify(value)) write(map, drawn, next);
        }
    }

    /**
     * Gives the layers their own style back.
     *
     * @param map - The map.
     */
    release(map: EngineMap): void {
        for (const drawn of this.drawn.values()) {
            const layer = map.getLayer(drawn.id)?.serialize();
            const now = drawn.part === "filter" ? layer?.filter : layer?.[drawn.part]?.[drawn.name];
            if (JSON.stringify(now) === drawn.ours) write(map, drawn, drawn.base);
        }
        this.drawn.clear();
    }
}
