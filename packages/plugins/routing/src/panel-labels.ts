/*!
 * @geoleaf-plugins/routing — Panel labels
 *
 * Every string the itinerary panel renders, resolved in the interface language, and the figures
 * written the way a reader expects them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getActiveLang, tLabel } from "@geoleaf/host-runtime";
import type { PanelLabels } from "./ui/itinerary-panel.js";

/**
 * The failures that all mean « no server to calculate »: the user can do the same thing about each.
 */
const NO_SERVER: ReadonlySet<string> = new Set(["timeout", "network", "http", "refused"]);

/**
 * Every string the panel renders, in the interface language.
 *
 * @returns The labels.
 */
export function panelLabels(): PanelLabels {
    const t = (k: string, fallback?: string) => tLabel(`routing.${k}`, fallback);
    // A reason is kebab-case, it reads as data; a key is camelCase, like every other one here. A
    // reason with no sentence of its own — a provider the host registered may answer any — gets the
    // general one, never a key.
    const said = (family: string, reason: string, general: string) =>
        t(`${family}.${camelCase(reason)}`, t(`${family}.${general}`));
    return {
        useMyPosition: t("origin.you"),
        clear: t("panel.clear"),
        compute: t("panel.compute"),
        startGuidance: t("panel.startGuidance"),
        exportGpx: t("panel.exportGpx"),
        empty: t("panel.empty"),
        missing: t("step.missing"),
        origin: t("step.origin"),
        via: t("step.via"),
        destination: t("step.destination"),
        list: t("steps.label"),
        moveUp: (name) => t("step.moveUp").replace("{name}", name),
        moveDown: (name) => t("step.moveDown").replace("{name}", name),
        remove: (name) => t("step.remove").replace("{name}", name),
        moved: (name, rank, count) =>
            t("step.moved")
                .replace("{name}", name)
                .replace("{rank}", String(rank))
                .replace("{count}", String(count)),
        leg: (metres, seconds, straight) =>
            `${formatDistance(metres)} · ${straight ? t("leg.straight") : formatDuration(seconds)}`,
        // No time at all when no engine gave one: « 0 min » would read as an estimate.
        total: (metres, seconds) =>
            seconds > 0
                ? `${formatDistance(metres)} · ${formatDuration(seconds)}`
                : formatDistance(metres),
        straight: (kind) => t(kind === "leg" ? "straight.leg" : "straight.gap"),
        mode: { group: t("mode.label"), name: (mode) => t(`mode.${mode}`) },
        failure: (reason) =>
            t(
                NO_SERVER.has(reason) ? "error.noServer" : `error.${camelCase(reason)}`,
                t("error.noServer")
            ),
        input: {
            field: t("add.field"),
            add: t("add.submit"),
            pickOnMap: t("add.pick"),
            picking: t("add.picking"),
            hint: t("add.hint"),
            found: (count) =>
                count === 1
                    ? t("add.resultOne")
                    : t("add.resultMany").replace("{0}", String(count)),
            refusal: (reason) => said("add", reason, "notCoordinates"),
        },
    };
}

/** `no-route` → `noRoute`. */
function camelCase(reason: string): string {
    return reason.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase());
}

/**
 * A distance, in the unit a reader expects at that magnitude.
 *
 * @param metres The distance.
 * @returns The text.
 */
function formatDistance(metres: number): string {
    if (metres < 1000) return `${Math.round(metres)} m`;
    // ⚠️ In the interface language and not `toFixed`, which always writes a point: the guidance
    // banner writes the same figure with the locale's own separator.
    const km = (metres / 1000).toLocaleString(getActiveLang(), {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
    });
    return `${km} km`;
}

/**
 * A duration, in whole minutes — the precision a travel estimate can honestly carry.
 *
 * @param seconds The duration.
 * @returns The text.
 */
function formatDuration(seconds: number): string {
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}
