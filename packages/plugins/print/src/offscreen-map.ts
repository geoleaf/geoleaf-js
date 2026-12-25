/*!
 * @geoleaf-plugins/print — Off-screen map
 *
 * The hidden MapLibre instance a sheet is drawn with.
 *
 * 🛑 THE SHEET IS A SCREEN SEEN CLOSER, NOT A LARGER SCREEN. The container measures the printed
 * map in CSS pixels — 1/96 inch, the pixel the scale of the screen is computed with — and the
 * resolution comes from the density (`pixelRatio`). Every size a style states in pixels — radius,
 * stroke, dash, icon, halo, text, offset, constant or computed by an expression — then keeps on
 * paper the size it has on screen, and the zoom is the screen's: same tiles, same filters by zoom.
 * A container sized in print pixels at density 1 drew all of them 300/96 times too small.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type * as MaplibreGL from "maplibre-gl";
import { _liveTransformRequest } from "./internal.js";
import { SCREEN_DPI, mmToPx, type MapViewport } from "./page-format.js";

/** An off-screen map and the element that holds it. */
export interface OffscreenMap {
    map: MaplibreGL.Map;
    container: HTMLElement;
}

/** The side MapLibre keeps a canvas under when it is not told otherwise. */
const DEFAULT_CANVAS_SIDE_PX = 4096;

/**
 * The longest canvas side the graphics card draws, read from the live map's own context.
 *
 * MapLibre lowers the density of a canvas past `maxCanvasSize`, 4 096 px by default: an A3 sheet
 * at 300 dpi is 4 724 px long. Cards since 2012 draw 8 192 px and most 16 384. Past the real
 * limit, MapLibre lowers the density of both sides alike: the sheet loses resolution, never its
 * proportions.
 */
function _longestCanvasSide(liveMap: MaplibreGL.Map | null): number {
    const gl = liveMap?.getCanvas?.()?.getContext?.("webgl2") as WebGL2RenderingContext | null;
    if (!gl?.getParameter) return DEFAULT_CANVAS_SIDE_PX;
    // WebGL types every parameter `any`: each limit is checked below.
    const read = (parameter: number): unknown => gl.getParameter(parameter);
    const viewport = read(gl.MAX_VIEWPORT_DIMS) as ArrayLike<number> | null;
    const limits = [
        read(gl.MAX_TEXTURE_SIZE),
        read(gl.MAX_RENDERBUFFER_SIZE),
        ...Array.from(viewport ?? []),
    ].filter((n): n is number => typeof n === "number" && n > 0);
    return limits.length > 0 ? Math.min(...limits) : DEFAULT_CANVAS_SIDE_PX;
}

/**
 * The live style, for paper: without its relief, its raster basemaps one zoom level finer. The
 * live style itself is left alone.
 *
 * The sheet is drawn from straight above, and its bar states one scale for the whole of it. With
 * the terrain carried over, ground nearer the camera was drawn larger: up to 0.6 % measured
 * between two points 830 m apart on a 1:10 000 sheet, more on a steeper slope. The shaded relief
 * is a layer, and stays.
 *
 * A raster tile has the resolution of a screen and no density changes it: a photograph came out
 * blurred. Said to be half its size, it is asked for one level deeper. No further: the names
 * written in it shrink as much, to the size a paper map gives them.
 */
function _styleForPaper(style: unknown): unknown {
    if (typeof style !== "object" || style === null) return style;
    const { terrain: _terrain, ...flat } = style as Partial<MaplibreGL.StyleSpecification>;
    const sources = Object.entries(flat.sources ?? {}).map(
        ([id, source]): [string, MaplibreGL.SourceSpecification] => [
            id,
            source.type === "raster"
                ? { ...source, tileSize: (source.tileSize ?? 512) / 2 }
                : source,
        ]
    );
    return { ...flat, sources: Object.fromEntries(sources) };
}

/**
 * Gives the off-screen map the images the live one received at run time — the markers' icons, the
 * hatches —, which no style document carries: `getStyle()` leaves them out, and a sheet came out
 * without them. Copied when asked for, as the map meets them.
 *
 * ⚠️ Through the resolver, where the host's MapLibre has one (6.23): the `styleimagemissing` event
 * comes too late there, and an image added by its listener does not serve the tile that asked for
 * it. Earlier versions have the event alone, and read the image again once it is fired.
 */
function _lendImages(map: MaplibreGL.Map, liveMap: MaplibreGL.Map | null): void {
    const lend = (id: string): void => {
        const image = liveMap?.getImage?.(id);
        // An image drawn by the graphics card has no pixels to lend.
        if (!image?.data || map.hasImage(id)) return;
        const { data, pixelRatio, stretchX, stretchY, content, textFitWidth, textFitHeight } =
            image;
        map.addImage(
            id,
            { width: data.width, height: data.height, data: new Uint8Array(data.data) },
            {
                pixelRatio,
                sdf: image.sdf,
                ...(stretchX && { stretchX }),
                ...(stretchY && { stretchY }),
                ...(content && { content }),
                ...(textFitWidth && { textFitWidth }),
                ...(textFitHeight && { textFitHeight }),
            }
        );
    };
    const { setMissingStyleImageResolver }: Partial<MaplibreGL.Map> = map;
    if (setMissingStyleImageResolver) setMissingStyleImageResolver.call(map, lend);
    else map.on("styleimagemissing", ({ id }) => lend(id));
}

/** The container's size, in CSS pixels: whole ones, never less than the printed map. */
function _cssSize(view: MapViewport): { width: number; height: number } {
    const px = (mm: number): number => Math.ceil((mm / 25.4) * SCREEN_DPI);
    return { width: px(view.widthMm), height: px(view.heightMm) };
}

/** Sizes the element that holds an off-screen map. */
function _sizeContainer(container: HTMLElement, view: MapViewport): void {
    const { width, height } = _cssSize(view);
    Object.assign(container.style, { width: `${width}px`, height: `${height}px` });
}

/** Gives an off-screen map another size, density or camera. Its style and its tiles stay. */
export function reframe({ map, container }: OffscreenMap, view: MapViewport): void {
    _sizeContainer(container, view);
    map.setPixelRatio(view.dpi / SCREEN_DPI);
    map.resize();
    map.jumpTo({ center: view.center, zoom: view.zoom, bearing: 0, pitch: 0 });
}

/**
 * Creates and appends a hidden off-screen MapLibre instance, in a container placed far off-screen.
 *
 * @param liveMap - The map on screen: its style, its request transform, its images.
 * @param view - Size, density and camera.
 */
export function createOffscreenMap(
    liveMap: MaplibreGL.Map | null,
    view: MapViewport
): OffscreenMap {
    const style: unknown = liveMap?.getStyle?.() ?? {};
    const transformRequest = _liveTransformRequest(liveMap);
    // maplibre-gl is loaded as a UMD global by the host page — access via globalThis.
    const maplibre = (globalThis as { maplibregl?: typeof MaplibreGL }).maplibregl;
    if (!maplibre) throw new Error("[GeoLeaf.Print] maplibre-gl global not found.");

    const container = document.createElement("div");
    Object.assign(container.style, {
        position: "fixed",
        left: "-99999px",
        top: "0",
        visibility: "hidden",
        pointerEvents: "none",
    });
    _sizeContainer(container, view);
    document.body.appendChild(container);

    const side = _longestCanvasSide(liveMap);
    const map = new maplibre.Map({
        container,
        style: _styleForPaper(style) as MaplibreGL.StyleSpecification,
        center: view.center,
        zoom: view.zoom,
        bearing: 0,
        pitch: 0,
        pixelRatio: view.dpi / SCREEN_DPI,
        maxCanvasSize: [side, side],
        // MapLibre reads the WebGL context attributes from `canvasContextAttributes` only:
        // a top-level `preserveDrawingBuffer` is silently ignored and the context is created
        // with the default, `false` — the canvas could then be read back empty.
        canvasContextAttributes: { preserveDrawingBuffer: true },
        attributionControl: false,
        interactive: false,
        ...(transformRequest && { transformRequest }),
    });
    _lendImages(map, liveMap);
    return { map, container };
}

/**
 * Copies the printed map out of the off-screen one: the canvas returned covers `widthMm` ×
 * `heightMm` exactly, without the fraction of a pixel the container adds.
 *
 * Its resolution is the one the map was REALLY drawn at, which MapLibre may have lowered to what
 * the graphics card holds. The page reads it from the copy's width, never from what was asked.
 *
 * A copy also outlives the map, and does not carry a WebGL context.
 */
export function copyPrintedMap({ map }: OffscreenMap, view: MapViewport): HTMLCanvasElement {
    const src = map.getCanvas();
    const drawnDpi = (src.width / _cssSize(view).width) * SCREEN_DPI;
    const width = Math.min(src.width, mmToPx(view.widthMm, drawnDpi));
    const height = Math.min(src.height, mmToPx(view.heightMm, drawnDpi));
    const dest = document.createElement("canvas");
    dest.width = width;
    dest.height = height;
    const ctx = dest.getContext("2d");
    if (!ctx) throw new Error("[GeoLeaf.Print] Cannot get 2D context for canvas copy.");
    const sx = Math.round((src.width - width) / 2);
    const sy = Math.round((src.height - height) / 2);
    ctx.drawImage(src, sx, sy, width, height, 0, 0, width, height);
    return dest;
}
