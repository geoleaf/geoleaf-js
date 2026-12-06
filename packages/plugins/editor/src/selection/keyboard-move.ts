/*!
 * @geoleaf-plugins/editor — Moving a selection with the keyboard
 * © 2026 Mattieu Pottier — MIT License
 *
 * Dragging a vertex or a whole feature is a pointer gesture. This panel gives the keyboard the
 * same two edits: it lists the selected feature's vertices (« Vertex 3 of 7 »), and choosing one
 * asks the core's pointer (`map-access`) for its new place; « Move the feature » asks where its
 * centre goes, and translates every vertex by the same offset.
 *
 * Each edit is played to the drawing engine as the drag it replaces, so it lands on the same
 * undo stack, raises the same public event, and is committed to the host layer when the
 * selection ends. « Done » — or Escape — ends it.
 *
 * The panel is modal and covers the map, so it closes while the pointer runs and comes back
 * after, the focus on the row that was chosen.
 * https://geoleaf.dev
 */
import type { Position } from "geojson";
import type { GeoJSONStoreGeometries } from "terra-draw";
import {
    adoptConfirmDialogSheet,
    createEl,
    createModalShell,
    type ModalShell,
} from "@geoleaf/host-runtime";
import type {
    TerraDrawAdapterCallbacks,
    TerraDrawAdapterInstance,
} from "../drawing/terra-draw-adapter.js";
import {
    toEngineCoord,
    type KeyboardPointer,
    type PointerLatLng,
} from "../drawing/keyboard-draw.js";
import { _getLabel } from "../internal.js";
import { getSelection } from "./selection-state.js";

/** The vertices a keyboard user can move, one per point of the outline. */
function _vertices(geom: GeoJSONStoreGeometries): Position[] {
    if (geom.type === "LineString") return geom.coordinates;
    // A ring repeats its first point last: one vertex, listed once.
    if (geom.type === "Polygon") return (geom.coordinates[0] ?? []).slice(0, -1);
    return [];
}

/** `geom` with its vertex `index` at `to` — a polygon's closing point follows its first. */
function _withVertex(
    geom: GeoJSONStoreGeometries,
    index: number,
    to: Position
): GeoJSONStoreGeometries {
    if (geom.type === "LineString") {
        return { ...geom, coordinates: geom.coordinates.map((c, i) => (i === index ? to : c)) };
    }
    if (geom.type === "Polygon") {
        const [outer = [], ...holes] = geom.coordinates;
        const last = outer.length - 1;
        const ring = outer.map((c, i) => (i === index || (index === 0 && i === last) ? to : c));
        return { ...geom, coordinates: [ring, ...holes] };
    }
    return geom;
}

/** Every position of `coords`, at any depth, shifted by `[dx, dy]`. */
function _shift(coords: unknown, dx: number, dy: number): unknown {
    if (Array.isArray(coords) && typeof coords[0] === "number") {
        const [x, y, ...rest] = coords as number[];
        const [lng, lat] = toEngineCoord({ lng: (x ?? 0) + dx, lat: (y ?? 0) + dy });
        return [lng, lat, ...rest];
    }
    return Array.isArray(coords) ? coords.map((c) => _shift(c, dx, dy)) : coords;
}

/** The centre of `geom`'s bounding box. */
function _centre(geom: GeoJSONStoreGeometries): [number, number] {
    const xs: number[] = [];
    const ys: number[] = [];
    const walk = (c: unknown): void => {
        if (Array.isArray(c) && typeof c[0] === "number") {
            xs.push(c[0] as number);
            ys.push(c[1] as number);
        } else if (Array.isArray(c)) c.forEach(walk);
    };
    walk("coordinates" in geom ? geom.coordinates : []);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** `geom` translated so that its centre lands on `to`. */
function _translated(geom: GeoJSONStoreGeometries, to: PointerLatLng): GeoJSONStoreGeometries {
    if (!("coordinates" in geom)) return geom;
    const [cx, cy] = _centre(geom);
    return {
        ...geom,
        coordinates: _shift(geom.coordinates, to.lng - cx, to.lat - cy),
    } as GeoJSONStoreGeometries;
}

/** What the panel works with. */
interface GeometryPanelContext {
    readonly access: KeyboardPointer;
    readonly adapter: TerraDrawAdapterInstance;
    /** The engine's live callbacks: their « finish » records an edit. */
    readonly callbacks: TerraDrawAdapterCallbacks;
    /** Ends the selection — the select tool given back. */
    readonly onDone: () => void;
    /** Where the focus goes once done; the select tool's button. */
    readonly returnFocusTo?: HTMLElement;
}

let _shell: ModalShell | null = null;
/** Bumped by every close: a pointer answer that arrives after it is dropped. */
let _generation = 0;

/** Closes the panel, if open, and forgets any pointer run it started. Idempotent. */
export function closeGeometryPanel(): void {
    _generation++;
    const shell = _shell;
    _shell = null;
    shell?.close();
}

/**
 * Opens the panel on the current selection.
 *
 * @param ctx - The pointer, the engine and what « Done » does.
 * @param focusRow - The row to focus: a vertex index, or `-1` for « Move the feature ».
 * @returns whether there was a selection to open it on.
 */
export function openGeometryPanel(ctx: GeometryPanelContext, focusRow = 0): boolean {
    closeGeometryPanel();
    const snap = getSelection();
    const feature = snap ? ctx.adapter.getFeature(snap.terradrawId) : undefined;
    if (!snap || !feature?.geometry) return false;
    const geom = feature.geometry;
    const vertices = _vertices(geom);
    const generation = _generation;
    /** The geometry as it stands now — an undo may have changed it since the panel opened. */
    const current = (): GeoJSONStoreGeometries =>
        ctx.adapter.getFeature(snap.terradrawId)?.geometry ?? geom;

    /** Closes the panel for the pointer, then plays the edit and comes back. */
    const pick = (
        prompt: string,
        row: number,
        edit: (p: PointerLatLng) => GeoJSONStoreGeometries
    ): void => {
        closeGeometryPanel();
        const mine = _generation;
        void ctx.access
            .pickPoint({ prompt, ...(ctx.returnFocusTo && { returnFocusTo: ctx.returnFocusTo }) })
            .then((p) => {
                if (mine !== _generation || getSelection()?.terradrawId !== snap.terradrawId)
                    return;
                if (p) {
                    const next = edit(p);
                    ctx.adapter.updateFeatureGeometry(snap.terradrawId, next);
                    ctx.callbacks.onFinish(
                        snap.terradrawId,
                        next.type,
                        row < 0 ? "dragFeature" : "dragCoordinate"
                    );
                }
                openGeometryPanel(ctx, row);
            });
    };

    const done = (): void => {
        if (generation !== _generation) return;
        closeGeometryPanel();
        ctx.onDone();
    };

    // The buttons wear the dialogs' own button class: its sheet is adopted here, not left to
    // whichever module happened to adopt it first.
    adoptConfirmDialogSheet();
    _shell = createModalShell({
        panelClass: "gl-editor-geometry-panel",
        onDismiss: done,
        ...(ctx.returnFocusTo && { returnFocusTo: ctx.returnFocusTo }),
        fill: (panel) => {
            const title = createEl("h2", "gl-editor-geometry-panel__title");
            title.textContent = _getLabel("editor.keyboard.geometry.title");
            panel.appendChild(title);
            const list = createEl("div", "gl-editor-geometry-panel__list");
            const button = (text: string, onClick: () => void): HTMLButtonElement => {
                const b = createEl(
                    "button",
                    "gl-form-modal__btn gl-editor-geometry-panel__btn"
                ) as HTMLButtonElement;
                b.type = "button";
                b.textContent = text;
                b.addEventListener("click", onClick);
                list.appendChild(b);
                return b;
            };
            const rows = vertices.map((_v, i) => {
                const label = (key: string): string =>
                    _getLabel(key)
                        .replace("{index}", String(i + 1))
                        .replace("{count}", String(vertices.length));
                return button(label("editor.keyboard.vertex"), () =>
                    pick(label("editor.keyboard.vertexPrompt"), i, (p) =>
                        _withVertex(current(), i, toEngineCoord(p))
                    )
                );
            });
            const move = button(_getLabel("editor.keyboard.moveFeature"), () =>
                pick(_getLabel("editor.keyboard.movePrompt"), -1, (p) => _translated(current(), p))
            );
            panel.appendChild(list);
            const finish = button(_getLabel("editor.keyboard.done"), done);
            finish.classList.add("gl-editor-geometry-panel__done");
            panel.appendChild(finish);
            return { title, initialFocus: (focusRow < 0 ? move : rows[focusRow]) ?? move };
        },
    });
    return true;
}
