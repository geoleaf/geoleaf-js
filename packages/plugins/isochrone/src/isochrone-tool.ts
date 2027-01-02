/*!
 * @geoleaf-plugins/isochrone — The tool
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The options of the tool: how one travels, for how long, from where, and the zones drawn.
 *
 * - **Three ways to give the point.** A click on the map, armed when the tool starts; the core's
 *   pointer when the profile embarks it — arrows, typed coordinates, an address when geocoding is
 *   loaded; « my position », read from the core's GPS and hidden where the profile turns it off.
 * - **One point, one computation.** The click is asked for again after each: a press meant for the
 *   map must not send another request.
 * - **Busy, only « Cancel » is offered.** It stands where the point was asked for, so the focus of
 *   the button that has just gone lands on it.
 * - **Leaving the tool** gives up the point and the position being sought. A computation under way
 *   still draws its zones, and the zones stay.
 */
import {
    announce,
    getMapAccess,
    getUINotifications,
    isGeolocationEnabled,
    Log,
    registerTool,
    requestUserPosition,
    type PluginTool,
    type PluginToolOption,
    type PluginToolZone,
} from "@geoleaf/host-runtime";
import { getPluginConfig } from "./config.js";
import {
    cancelComputation,
    computeIsochrone,
    isComputing,
    listLayers,
    onStackChange,
} from "./controller.js";
import type { ComputeResult, TravelMode } from "./model.js";
import { pickOriginOnMap, type PickMode } from "./pick-on-map.js";
import { label, modeLabel, refusalMessage } from "./ui/messages.js";
import { zonesElement } from "./zones-list.js";

/** The menu function of the plugin, and the tool it starts. */
export const TOOL = "isochrone.tool";

/** `[lon, lat]`. */
type Origin = [lon: number, lat: number];

const MODE_ICONS: Readonly<Record<TravelMode, string>> = {
    car: "M4 16v-4l2-5h12l2 5v4zM7 16v2M17 16v2M4 12h16",
    foot: "M13 4.5a1.5 1.5 0 1 0 0 .01M9 21l3-6-2-3 1-5 4 3 3 1M12 15l3 6M11 7l-4 3-1 3",
    bike: "M6 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM18 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM6 17l4-8h5l3 8M9 6h3M10 9l4 8h-2",
};
const POSITION_ICON = "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4";

const CANCEL_ICON = "M6 6l12 12M18 6 6 18";

let zone: PluginToolZone | null = null;
let unsubscribe: (() => void) | null = null;
/** The choices made, kept from one start of the tool to the next. */
let mode: TravelMode | null = null;
let minutes: number[] | null = null;
let status = "";
let picking: PickMode | null = null;
/** A point or a position asked for and given up is told by its ticket: what comes late is dropped. */
let ticket = 0;
let isLocating = false;

const chosenMode = (): TravelMode => mode ?? getPluginConfig().mode;
const chosenMinutes = (): number[] => minutes ?? [...getPluginConfig().durations];

function say(message: string): void {
    status = message;
    announce(message, { key: "isochrone:status" });
    draw();
}

/** A failure is a message of the application: it has to be read, wherever the user looks. */
function fail(message: string): void {
    status = "";
    if (message) getUINotifications()?.error(message);
    draw();
}

function report(result: ComputeResult): void {
    if (result.ok) say(label("isochrone.status.done", { count: result.ids.length }));
    else if (result.reason === "aborted") say(label("isochrone.status.cancelled"));
    else fail(refusalMessage(result));
}

function run(origin: Origin): void {
    const asked = chosenMinutes();
    if (asked.length === 0) {
        fail(label("isochrone.error.noDuration"));
        return;
    }
    const computation = computeIsochrone({ origin, mode: chosenMode(), minutes: asked });
    say(label("isochrone.status.computing"));
    computation.then(report).catch((err: unknown) => {
        Log.warn("[GeoLeaf.Isochrone] The zones could not be drawn:", err);
        fail(refusalMessage({ ok: false, reason: "malformed" }));
    });
}

function stopPicking(): void {
    picking?.stop();
    picking = null;
}

/** Gives up what is being asked for: a point, or the position of the device. */
function giveUp(): void {
    ticket += 1;
    isLocating = false;
    stopPicking();
}

function pickWithClick(): void {
    giveUp();
    const armed = pickOriginOnMap((origin) => {
        picking = null;
        run(origin);
    });
    if (!armed.active) {
        fail(refusalMessage({ ok: false, reason: "no-map" }));
        return;
    }
    picking = armed;
    say(label("isochrone.status.picking"));
}

function togglePicking(): void {
    if (!picking) {
        pickWithClick();
        return;
    }
    giveUp();
    say("");
}

function pickWithPointer(): void {
    const access = getMapAccess();
    if (!access) return;
    giveUp();
    const mine = ticket;
    say(label("isochrone.status.pickingPointer"));
    const opener = document.activeElement;
    access
        .pickPoint({
            prompt: label("isochrone.form.pickPrompt"),
            ...(opener instanceof HTMLElement && { returnFocusTo: opener }),
        })
        .then((point) => {
            if (mine !== ticket) return;
            if (point) run([point.lng, point.lat]);
            else say("");
        })
        .catch(() => {
            if (mine === ticket) fail(refusalMessage({ ok: false, reason: "no-map" }));
        });
}

/** The core's watch is never stopped from here: a request given up is only forgotten. */
function locate(): void {
    giveUp();
    const mine = ticket;
    isLocating = true;
    say(label("isochrone.status.locating"));
    const land = (fix: { lng: number; lat: number } | null): void => {
        if (mine !== ticket) return;
        isLocating = false;
        if (fix) run([fix.lng, fix.lat]);
        else fail(label("isochrone.error.noPosition"));
    };
    requestUserPosition()
        .then(land)
        .catch(() => land(null));
}

function cancel(): void {
    if (isLocating) {
        giveUp();
        say(label("isochrone.status.cancelled"));
        return;
    }
    cancelComputation();
}

/** The gestures that give the point, or « Cancel » alone while one is being served. */
function originOptions(): PluginToolOption[] {
    if (isComputing() || isLocating) {
        return [{ label: label("isochrone.form.cancel"), iconPath: CANCEL_ICON, run: cancel }];
    }
    const options: PluginToolOption[] = [
        {
            label: label("isochrone.form.pick"),
            icon: "pin",
            isPressed: picking !== null,
            run: togglePicking,
        },
    ];
    if (getMapAccess()) {
        options.push({
            label: label("isochrone.form.type"),
            icon: "keyboard",
            run: pickWithPointer,
        });
    }
    if (isGeolocationEnabled()) {
        options.push({
            label: label("isochrone.form.myPosition"),
            iconPath: POSITION_ICON,
            run: locate,
        });
    }
    return options;
}

function draw(): void {
    if (!zone) return;
    const config = getPluginConfig();
    const asked = chosenMinutes();
    zone.show([
        { heading: label("isochrone.mode.label") },
        ...config.modes.map((id): PluginToolOption => ({
            label: modeLabel(id),
            iconPath: MODE_ICONS[id],
            isPressed: id === chosenMode(),
            run: () => {
                mode = id;
                draw();
            },
        })),
        { heading: label("isochrone.form.durations") },
        ...config.durations.map((value): PluginToolOption => ({
            label: label("isochrone.form.minutes", { minutes: value }),
            isPressed: asked.includes(value),
            run: () => {
                minutes = asked.includes(value)
                    ? asked.filter((m) => m !== value)
                    : [...asked, value];
                draw();
            },
        })),
        { heading: label("isochrone.origin.label") },
        ...originOptions(),
        ...(status ? [{ text: status }] : []),
        { heading: label("isochrone.list.label") },
        { element: zonesElement() },
    ]);
}

/** Redraws after a change of the zones. « Zones added » says nothing once they are all gone. */
function followStack(): void {
    if (listLayers().length === 0 && !isComputing()) status = "";
    draw();
}

/** The tool, for the interface. */
function createIsochroneTool(): PluginTool {
    return {
        id: TOOL,
        start(shown) {
            zone = shown;
            unsubscribe = onStackChange(followStack);
            if (isComputing()) say(label("isochrone.status.computing"));
            else pickWithClick();
        },
        stop() {
            zone = null;
            unsubscribe?.();
            unsubscribe = null;
            giveUp();
            status = "";
        },
    };
}

/** Declares the tool to the interface. */
export function registerIsochroneTool(): void {
    registerTool(createIsochroneTool());
}

/** Forgets the choices: another profile may offer others. */
export function resetTool(): void {
    giveUp();
    mode = null;
    minutes = null;
    status = "";
}
