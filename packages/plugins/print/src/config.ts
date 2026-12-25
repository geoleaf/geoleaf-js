/*!
 * @geoleaf-plugins/print — Config
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { coreConfigGet } from "@geoleaf/host-runtime";

/** Default values for printConfig (mirrors CDC §1.6). */
const PRINT_CONFIG_DEFAULTS = {
    enabled: true,
    showButton: true,
    position: "left" as const,
    defaultFormat: "A4",
    availableFormats: ["A4", "A3"] as string[],
    dpi: 300,
    availableDpi: [300] as number[],
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    includeLegend: false,
    includeScale: true,
    includeNorthArrow: true,
    includeAnnotations: true,
    title: "",
    exportFormats: ["pdf", "jpg"] as string[],
    jpgQuality: 0.92,
    serverEndpoint: undefined as string | undefined,
    serverHeaders: {} as Record<string, string>,
    forceServer: false,
    maxCanvasPxMobile: 16_000_000,
} as const;

/**
 * Print options: page format, orientation, resolution and what is included.
 */
export interface PrintConfig {
    enabled: boolean;
    showButton: boolean;
    position: string;
    defaultFormat: string;
    availableFormats: string[];
    dpi: number;
    availableDpi: number[];
    margins: { top: number; right: number; bottom: number; left: number };
    includeLegend: boolean;
    includeScale: boolean;
    includeNorthArrow: boolean;
    /** Include measure annotations in the print output (only when plugin-measure is loaded). */
    includeAnnotations: boolean;
    title: string;
    exportFormats: string[];
    jpgQuality: number;
    serverEndpoint: string | undefined;
    serverHeaders: Record<string, string>;
    forceServer: boolean;
    maxCanvasPxMobile: number;
}

/** One declared member, or the default when it is not of the default's type. */
function _bool(declared: unknown, fallback: boolean): boolean {
    return typeof declared === "boolean" ? declared : fallback;
}

/** A declared text, or the default. */
function _text(declared: unknown, fallback: string): string {
    return typeof declared === "string" ? declared : fallback;
}

/** A declared finite number above zero, or the default — every numeric key here is a size. */
function _size(declared: unknown, fallback: number): number {
    return typeof declared === "number" && Number.isFinite(declared) && declared > 0
        ? declared
        : fallback;
}

/** A declared non-empty list whose entries all pass `accepts`, or the default. */
function _list<T>(
    declared: unknown,
    accepts: (entry: unknown) => entry is T,
    fallback: readonly T[]
): T[] {
    return Array.isArray(declared) && declared.length > 0 && declared.every(accepts)
        ? [...declared]
        : [...fallback];
}

const _isText = (entry: unknown): entry is string => typeof entry === "string";
const _isSize = (entry: unknown): entry is number =>
    typeof entry === "number" && Number.isFinite(entry) && entry > 0;

/** Whether a declared value is a JSON object. */
function _isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The four margins, each side falling back on its own default. */
function _margins(declared: unknown): PrintConfig["margins"] {
    const d = PRINT_CONFIG_DEFAULTS.margins;
    const m: Partial<Record<keyof PrintConfig["margins"], unknown>> = _isRecord(declared)
        ? declared
        : {};
    const side = (value: unknown, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
    return {
        top: side(m.top, d.top),
        right: side(m.right, d.right),
        bottom: side(m.bottom, d.bottom),
        left: side(m.left, d.left),
    };
}

/** The declared headers whose value is a text — the others cannot be sent. */
function _headers(declared: unknown): Record<string, string> {
    if (!_isRecord(declared)) return {};
    return Object.fromEntries(
        Object.entries(declared).filter((e): e is [string, string] => _isText(e[1]))
    );
}

/**
 * The print configuration: `modules.print` of the active profile over the defaults.
 *
 * ⚠️ Key by key, and each key in its own type. The profile's block used to be spread over
 * the defaults, so a key written `null`, or in another type, REPLACED its default:
 * `margins: null` threw at the first page laid out, `availableFormats: "A4"` offered the
 * letters « A » and « 4 ». A key that is not of its type keeps its default.
 *
 * @returns The configuration, every member present and of its type.
 */
export function getPrintConfig(): PrintConfig {
    const raw = coreConfigGet<unknown>("modules.print", {});
    const c: Partial<Record<keyof PrintConfig, unknown>> = _isRecord(raw) ? raw : {};
    const d = PRINT_CONFIG_DEFAULTS;
    return {
        enabled: _bool(c.enabled, d.enabled),
        showButton: _bool(c.showButton, d.showButton),
        position: _text(c.position, d.position),
        defaultFormat: _text(c.defaultFormat, d.defaultFormat),
        availableFormats: _list(c.availableFormats, _isText, d.availableFormats),
        dpi: _size(c.dpi, d.dpi),
        availableDpi: _list(c.availableDpi, _isSize, d.availableDpi),
        margins: _margins(c.margins),
        includeLegend: _bool(c.includeLegend, d.includeLegend),
        includeScale: _bool(c.includeScale, d.includeScale),
        includeNorthArrow: _bool(c.includeNorthArrow, d.includeNorthArrow),
        includeAnnotations: _bool(c.includeAnnotations, d.includeAnnotations),
        title: _text(c.title, d.title),
        exportFormats: _list(c.exportFormats, _isText, d.exportFormats),
        jpgQuality: _size(c.jpgQuality, d.jpgQuality),
        serverEndpoint: typeof c.serverEndpoint === "string" ? c.serverEndpoint : d.serverEndpoint,
        serverHeaders: _headers(c.serverHeaders),
        forceServer: _bool(c.forceServer, d.forceServer),
        maxCanvasPxMobile: _size(c.maxCanvasPxMobile, d.maxCanvasPxMobile),
    };
}
