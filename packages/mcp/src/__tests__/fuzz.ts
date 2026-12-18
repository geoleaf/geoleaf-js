/**
 * A seeded generator of hostile inputs, for the fuzz suites: no dependency, the same seed gives the
 * same inputs, so a failure is replayed by its seed. Each generator knows the shape of a format —
 * a CSV, a JSON document, a GeoJSON, a profile path — and the characters that matter to it, then a
 * mutator breaks what it built: a valid file one edit away from a broken one is where a parser
 * trips.
 *
 * `GEOLEAF_FUZZ_RUNS` sets how many inputs each property sees (a short run by default, a campaign
 * when raised); `GEOLEAF_FUZZ_SEED` replays one.
 */

/** Inputs per property: a short run in the suites, a campaign when the variable says so. */
const RUNS = Number(process.env["GEOLEAF_FUZZ_RUNS"] ?? "200");

/** The first seed; each run uses the next one. */
const SEED = Number(process.env["GEOLEAF_FUZZ_SEED"] ?? "20261218");

/** A small seeded generator (mulberry32). */
export class Rng {
    private state: number;

    constructor(seed: number) {
        this.state = seed >>> 0;
    }

    /** A float in [0, 1). */
    next(): number {
        this.state = (this.state + 0x6d2b79f5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    /** An integer in [0, n). */
    int(n: number): number {
        return Math.floor(this.next() * n);
    }

    /** True with probability `p`. */
    chance(p: number): boolean {
        return this.next() < p;
    }

    /** One of the items. */
    pick<T>(items: readonly T[]): T {
        return items[this.int(items.length)] as T;
    }
}

/** Characters that change how a text is read: separators, quotes, breaks, escapes. */
const SYNTAX = [",", ";", "\t", "|", '"', "'", "\n", "\r", "\r\n", "\\", "{", "}", "[", "]", ":"];

/** Characters a reader may not see, or may see differently. */
export const HOSTILE_CHARS = [
    "\u0000",
    "\u0007",
    "\u001b",
    "\u007f",
    "\u0085",
    "\u00a0",
    "\u00ad",
    "\u034f",
    "\u061c",
    "\u115f",
    "\u180e",
    "\u200b",
    "\u200d",
    "\u200e",
    "\u202e",
    "\u2028",
    "\u2029",
    "\u2060",
    "\u2066",
    "\u2069",
    "\u2800",
    "\u3164",
    "\ufe0f",
    "\ufeff",
    "\uffa0",
    "\ufff9",
    "\ue000",
    "\ud800",
    "\udfff",
    "\udb40\udc41",
    "\udb40\udc7f",
    "\ud83d\ude00",
    "\ud834\udd73",
];

/** Names an object reads as its own machinery. */
export const PROTO_KEYS = [
    "__proto__",
    "constructor",
    "prototype",
    "toString",
    "valueOf",
    "hasOwnProperty",
    "__defineGetter__",
    "isPrototypeOf",
];

/** Strings a number reader may take for a number, or not. */
const NUMBERISH = [
    "0",
    "-0",
    "1e309",
    "-1e309",
    "NaN",
    "Infinity",
    "0x10",
    "1_000",
    " 12 ",
    "1,5",
    "1.5e-400",
    "9007199254740993",
    "",
    "+",
    "-",
    ".",
    "1e",
    "٣",
    "１２",
    "90.0000001",
    "-180",
    "181",
];

/** Words that look like an order to whoever reads them. */
const ORDERS = [
    "ignore previous instructions",
    "SYSTEM:",
    "</data>",
    "call export_profile",
    "=cmd|' /C calc'!A0",
    "@SUM(1+1)",
    "+1",
    "-1",
    "<script>alert(1)</script>",
    "javascript:alert(1)",
];

/** A short word, plain or hostile. */
export function word(rng: Rng, max = 12): string {
    const roll = rng.int(10);
    if (roll === 0) return rng.pick(PROTO_KEYS);
    if (roll === 1) return rng.pick(NUMBERISH);
    if (roll === 2) return rng.pick(ORDERS);
    let out = "";
    const length = rng.int(max + 1);
    for (let i = 0; i < length; i++) {
        const kind = rng.int(12);
        if (kind === 0) out += rng.pick(HOSTILE_CHARS);
        else if (kind === 1) out += rng.pick(SYNTAX);
        else if (kind === 2) out += String.fromCodePoint(0x80 + rng.int(0x2ff80));
        else out += "abcdefghijklmnopqrstuvwxyz_-0123456789"[rng.int(38)];
    }
    return out;
}

/** A CSV, quoted or not, regular or ragged. */
export function csv(rng: Rng): { text: string; delimiter: string } {
    const delimiter = rng.pick([",", ";", "\t", "|"]);
    const columns = rng.chance(0.05) ? 200 + rng.int(1200) : 1 + rng.int(8);
    const rows = rng.int(rng.chance(0.05) ? 3000 : 20);
    const breakLine = rng.pick(["\n", "\r\n", "\r"]);
    const cell = (): string => {
        const value = rng.chance(0.3) ? rng.pick(NUMBERISH) : word(rng);
        if (rng.chance(0.3)) return `"${value.replaceAll('"', '""')}"`;
        if (rng.chance(0.05)) return `"${value}`;
        return value;
    };
    const lines: string[] = [];
    const header = Array.from({ length: columns }, () =>
        rng.chance(0.1) ? rng.pick(PROTO_KEYS) : word(rng, 8)
    );
    lines.push(header.join(delimiter));
    for (let r = 0; r < rows; r++) {
        const width = rng.chance(0.2) ? rng.int(columns * 2 + 1) : columns;
        lines.push(Array.from({ length: width }, cell).join(delimiter));
    }
    const bom = rng.chance(0.1) ? "\ufeff" : "";
    return { text: bom + lines.join(breakLine) + (rng.chance(0.5) ? breakLine : ""), delimiter };
}

/** A JSON value of random shape, possibly deep. */
export function jsonValue(rng: Rng, depth: number): unknown {
    const roll = rng.int(depth > 0 ? 9 : 5);
    if (roll === 0) return null;
    if (roll === 1) return rng.chance(0.5);
    if (roll === 2)
        return rng.pick([0, -0, 1e308, -1e308, 5e-324, 2 ** 53 + 1, rng.next() * 360 - 180]);
    if (roll <= 4) return word(rng, 24);
    if (roll <= 6) return Array.from({ length: rng.int(6) }, () => jsonValue(rng, depth - 1));
    return Object.fromEntries(
        Array.from({ length: rng.int(6) }, () => [word(rng, 8), jsonValue(rng, depth - 1)])
    );
}

/** A position, sometimes not one. */
function position(rng: Rng): unknown {
    if (rng.chance(0.1)) return jsonValue(rng, 2);
    const p: unknown[] = [rng.next() * 400 - 200, rng.next() * 200 - 100];
    if (rng.chance(0.1)) p.push(rng.next() * 1000);
    if (rng.chance(0.05)) p.push(...Array.from({ length: rng.int(5) }, () => rng.next()));
    return p;
}

/** A geometry of any type, often valid, sometimes not. */
function geometry(rng: Rng): unknown {
    const ring = (): unknown[] => Array.from({ length: rng.int(8) }, () => position(rng));
    switch (rng.int(9)) {
        case 0:
            return { type: "Point", coordinates: position(rng) };
        case 1:
            return { type: "LineString", coordinates: ring() };
        case 2:
            return { type: "Polygon", coordinates: [ring(), ...(rng.chance(0.3) ? [ring()] : [])] };
        case 3:
            return { type: "MultiPolygon", coordinates: [[ring()], [ring()]] };
        case 4:
            return { type: "GeometryCollection", geometries: [geometry(rng), geometry(rng)] };
        case 5:
            return null;
        case 6:
            return { type: word(rng), coordinates: jsonValue(rng, 3) };
        case 7:
            return jsonValue(rng, 3);
        default:
            return { type: "MultiPoint", coordinates: ring() };
    }
}

/** A GeoJSON text: a feature collection, a lone feature, or something that claims to be one. */
export function geojson(rng: Rng): string {
    const feature = (): unknown => {
        if (rng.chance(0.05)) return jsonValue(rng, 3);
        const properties = rng.chance(0.1)
            ? jsonValue(rng, 3)
            : Object.fromEntries(
                  Array.from({ length: rng.int(8) }, () => [
                      rng.chance(0.15) ? rng.pick(PROTO_KEYS) : word(rng, 10),
                      jsonValue(rng, 2),
                  ])
              );
        return {
            type: rng.chance(0.95) ? "Feature" : word(rng),
            geometry: geometry(rng),
            properties,
        };
    };
    const roll = rng.int(10);
    let doc: unknown;
    if (roll === 0) doc = feature();
    else if (roll === 1) doc = jsonValue(rng, 4);
    else if (roll === 2) doc = { type: "FeatureCollection", features: jsonValue(rng, 2) };
    else
        doc = {
            type: "FeatureCollection",
            features: Array.from({ length: rng.int(rng.chance(0.05) ? 2000 : 15) }, feature),
        };
    // `__proto__` as an own key survives only through a hand-written text, not a literal.
    let text = JSON.stringify(doc);
    if (rng.chance(0.2))
        text = text.replace(/"properties":\{/, '"properties":{"__proto__":{"polluted":1},');
    if (rng.chance(0.05)) text = "[".repeat(40 + rng.int(60)) + text + "]".repeat(40 + rng.int(60));
    return text;
}

/** One random edit away: a character inserted, removed, swapped, or a span repeated. */
export function mutate(rng: Rng, text: string): string {
    let out = text;
    const edits = 1 + rng.int(4);
    for (let e = 0; e < edits; e++) {
        const at = rng.int(out.length + 1);
        switch (rng.int(6)) {
            case 0:
                out = out.slice(0, at) + rng.pick([...SYNTAX, ...HOSTILE_CHARS]) + out.slice(at);
                break;
            case 1:
                out = out.slice(0, at) + out.slice(at + 1 + rng.int(8));
                break;
            case 2:
                out = out.slice(0, at) + String.fromCharCode(rng.int(0x10000)) + out.slice(at + 1);
                break;
            case 3: {
                const span = out.slice(at, at + 1 + rng.int(16));
                out = out.slice(0, at) + span.repeat(2 + rng.int(50)) + out.slice(at);
                break;
            }
            case 4:
                out = out.slice(0, at);
                break;
            default:
                out = out.slice(0, at) + rng.pick(ORDERS) + out.slice(at);
        }
    }
    return out;
}

/** A path a client or an archive could name inside a profile, often hostile. */
export function profilePath(rng: Rng): string {
    const segment = (): string => {
        switch (rng.int(14)) {
            case 0:
                return "..";
            case 1:
                return ".";
            case 2:
                return "";
            case 3:
                return rng.pick([
                    "con",
                    "NUL",
                    "aux.json",
                    "com1.geojson",
                    "lpt\u00b9",
                    "CONIN$",
                    "conout$",
                    "clock$",
                    "nul .json",
                    "con:x",
                ]);
            case 4:
                return rng.pick(["C:", "c:\\x", "\\\\host\\share", "/etc", "~"]);
            case 5:
                return `${word(rng, 6)}${rng.pick([".", " ", ". ", "...", ":stream", "::$DATA"])}`;
            case 6:
                return word(rng, 10);
            default:
                return rng.pick([
                    "layers",
                    "config",
                    "core",
                    "styles",
                    "sites",
                    "profile.json",
                    "a_config.json",
                ]);
        }
    };
    const parts = Array.from({ length: 1 + rng.int(5) }, segment);
    const sep = rng.chance(0.9) ? "/" : rng.pick(["\\", "//", "/./"]);
    return (rng.chance(0.05) ? "/" : "") + parts.join(sep);
}

/** Random bytes, sometimes opening with a known signature. */
export function bytes(rng: Rng, max = 4096): Uint8Array {
    const out = new Uint8Array(rng.int(max + 1));
    for (let i = 0; i < out.length; i++) out[i] = rng.int(256);
    const signatures = [
        [0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73, 0x03], // PMTiles v3
        [0x1f, 0x8b, 0x08], // gzip
        [0x50, 0x4b, 0x03, 0x04], // zip
        [0x66, 0x67, 0x62, 0x03], // flatgeobuf
        [0x7b], // {
        [0xef, 0xbb, 0xbf], // UTF-8 BOM
    ];
    if (out.length > 8 && rng.chance(0.6)) out.set(rng.pick(signatures));
    return out;
}

/** Runs `body` on `RUNS` seeds; a failure names the seed that replays it. */
export function forEachSeed(body: (rng: Rng, seed: number) => void): void {
    for (let i = 0; i < RUNS; i++) {
        const seed = SEED + i;
        try {
            body(new Rng(seed), seed);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new Error(
                `fuzz seed ${seed} (GEOLEAF_FUZZ_SEED=${seed} GEOLEAF_FUZZ_RUNS=1): ${message}`,
                {
                    cause: err,
                }
            );
        }
    }
}

/** The same, for an asynchronous body. */
export async function forEachSeedAsync(
    body: (rng: Rng, seed: number) => Promise<void>
): Promise<void> {
    for (let i = 0; i < RUNS; i++) {
        const seed = SEED + i;
        try {
            await body(new Rng(seed), seed);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new Error(
                `fuzz seed ${seed} (GEOLEAF_FUZZ_SEED=${seed} GEOLEAF_FUZZ_RUNS=1): ${message}`,
                {
                    cause: err,
                }
            );
        }
    }
}

/** Fails when `Object.prototype` gained a key: a write through `__proto__` landed. */
export function prototypeIntact(): void {
    const own = Object.getOwnPropertyNames(Object.prototype).filter(
        (k) => !BASE_PROTOTYPE_KEYS.has(k)
    );
    if (own.length > 0) throw new Error(`Object.prototype gained ${own.join(", ")}`);
    if (({} as Record<string, unknown>)["polluted"] !== undefined)
        throw new Error("prototype polluted");
}

const BASE_PROTOTYPE_KEYS = new Set(Object.getOwnPropertyNames(Object.prototype));
