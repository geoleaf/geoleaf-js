/*!
 * @geoleaf-plugins/print — Print flow
 *
 * Shows the print panel over the current view, lets the user choose another area on the map, and
 * hands the exported page back. One flow at a time: another one opened ends the first.
 *
 * The area is a tool of the map: the panel stays beside it on a wide screen, and gives way to the
 * map on a phone, then comes back.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import {
    getGeoLeaf,
    getMapAccess,
    hidePane,
    isPaneShown,
    isToolRunning,
    parkElements,
    registerPane,
    registerTool,
    showPane,
    startTool,
    stopTool,
    type PluginToolOption,
    type PluginToolZone,
} from "@geoleaf/host-runtime";
import { createAreaSelector } from "./area-selector.js";
import { empriseFromBounds } from "./emprise-result.js";
import { createPageFrame } from "./page-frame.js";
import { createPrintPanel, type PrintPanel } from "./print-panel.js";
import { preloadOverlays } from "./layout-composer.js";
import { preloadPdfWriter } from "./exporters/pdf-exporter.js";
import { _getNativeMap } from "./internal.js";
import type { PrintFlowOptions } from "./types.js";

/** The panel, by the id of the menu function that opens it. */
const PANE = "print.panel";
/** The tool that chooses the area. No menu function starts it: the panel does. */
const AREA_TOOL = "print.area";

/** What one flow holds while its panel is there. */
interface Flow {
    readonly panel: PrintPanel;
    readonly frame: ReturnType<typeof createPageFrame>;
    readonly selector: ReturnType<typeof createAreaSelector>;
    readonly resolve: (result: Blob | null) => void;
}

let flow: Flow | null = null;
/** What `openPrintFlow` was asked, until the panel is built for it. */
let asked: { opts: PrintFlowOptions; resolve: Flow["resolve"] } | null = null;

const label = (key: string): string => getGeoLeaf()?.I18n?.getLabel?.(key) ?? key;

/** Ends the flow: everything it put on the page goes, and its promise resolves. */
function finish(result: Blob | null): void {
    const ended = flow;
    if (!ended) return;
    flow = null;
    stopTool(AREA_TOOL);
    ended.selector.destroy();
    ended.frame.destroy();
    ended.panel.destroy();
    hidePane(PANE);
    ended.resolve(result);
}

/** Builds the panel over the current view, when no flow is under way. */
function build(): void {
    const map = _getNativeMap();
    if (flow || !map) return;
    // Ahead of the composition, which says a failure if it still lacks it.
    preloadOverlays();
    preloadPdfWriter();
    const { opts, resolve } = asked ?? { opts: {}, resolve: () => undefined };
    asked = null;
    const view = map.getBounds();
    const frame = createPageFrame(map);
    const panel = createPrintPanel(
        empriseFromBounds(map, {
            north: view.getNorth(),
            south: view.getSouth(),
            east: view.getEast(),
            west: view.getWest(),
        }),
        opts,
        {
            onEnd: finish,
            onChooseArea: () => startTool(AREA_TOOL),
            onPage: (bbox) => frame.show(isToolRunning(AREA_TOOL) ? null : bbox),
        }
    );
    const selector = createAreaSelector(map.getContainer(), (area) => panel.setArea(area));
    parkElements(panel.element);
    flow = { panel, frame, selector, resolve };
}

/** Asks the core for the area: the current view, or two corners given without a pointer. */
function chooseWithoutPointer(): void {
    const map = _getNativeMap();
    const current = flow;
    if (!map || !current) return;
    current.selector.deactivate();
    void getMapAccess()
        ?.pickExtent({ prompt: label("print.emprise.prompt") })
        .then((bounds: Parameters<typeof empriseFromBounds>[1] | null) => {
            if (flow !== current) return;
            if (bounds) current.panel.setArea(empriseFromBounds(map, bounds));
            stopTool(AREA_TOOL);
        })
        .catch(() => stopTool(AREA_TOOL));
}

/** What the area tool offers beside the drawing itself. */
function areaOptions(): PluginToolOption[] {
    // On a touch screen « click and drag » is not the gesture: the finger has its own words.
    const isTouch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    return [
        { text: label(isTouch ? "print.emprise.hint.touch" : "print.emprise.hint") },
        ...(getMapAccess()
            ? [
                  {
                      label: label("print.emprise.keyboard"),
                      icon: "keyboard",
                      run: chooseWithoutPointer,
                  },
              ]
            : []),
        { label: label("print.emprise.done"), run: () => stopTool(AREA_TOOL) },
    ];
}

function startArea(zone: PluginToolZone): void {
    flow?.frame.show(null);
    flow?.selector.activate();
    zone.show(areaOptions());
}

/** The area is chosen, or kept: the panel comes back where the map had taken its place. */
function stopArea(): void {
    flow?.selector.deactivate();
    if (!flow || isPaneShown(PANE) || !showPane(PANE)) return;
    // The focus goes back to the button that asked for the area, not to the head of the panel.
    flow.panel.element.querySelector<HTMLElement>(".gl-print-area")?.focus({ preventScroll: true });
}

/** Declares the panel and the area tool to the interface. */
export function registerPrint(): void {
    registerPane({
        id: PANE,
        labelKey: "print.toolbar.button",
        selector: ".gl-print-panel",
        isAvailable: () => _getNativeMap() !== null,
        onOpen: build,
        // Closed to leave the map to the area tool, the flow goes on.
        onClose: () => {
            if (!isToolRunning(AREA_TOOL)) finish(null);
        },
    });
    registerTool({
        id: AREA_TOOL,
        labelKey: "print.emprise.prompt",
        start: startArea,
        stop: stopArea,
    });
}

/**
 * Opens the print panel on the current view: the user may choose another area, sets the page and
 * exports it. Resolves with the exported Blob, or `null` if the panel is closed first — or if the
 * application is unmounted, or has no interface to show the panel in.
 *
 * @param opts - Optional flow configuration (format, title, what the page carries).
 */
export function openPrintFlow(opts: PrintFlowOptions = {}): Promise<Blob | null> {
    return new Promise<Blob | null>((resolve) => {
        finish(null);
        asked = { opts, resolve };
        if (showPane(PANE)) return;
        asked = null;
        console.warn("[GeoLeaf.Print] openPrintFlow: no map, or no interface to print from");
        resolve(null);
    });
}

/**
 * Ends the print flow if one is open — its promise resolves `null`, as when the panel is closed.
 *
 * Called when the application is torn down (`GeoLeaf.mount()`'s `unmount()`, through the module
 * the entry registers): the selector and the frame stand in the map container, and an off-screen
 * map is behind the panel.
 */
export function closePrintFlows(): void {
    finish(null);
}
