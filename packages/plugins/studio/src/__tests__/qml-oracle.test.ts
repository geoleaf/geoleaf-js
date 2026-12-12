/*!
 * @geoleaf-plugins/studio — the QGIS import against the styles the profiles already carry
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Every `.qml` of the profiles has a `.json` style beside it, converted by hand and by a tool
 * outside the repository: the oracle of the import. Each `.qml` is converted, validated against
 * the style schema, and compared with its `.json` rule by rule.
 *
 * What the conversion meets in the profiles — re-measured, not assumed:
 * - renderers: categorized, single symbol, graduated; no rule-based renderer;
 * - symbol layers: simple fill, simple line, simple marker; a line over a wider one (a casing);
 *   a fill drawn by a simple line only;
 * - brushes: solid, none, `dense3` to `dense6`, `f_diagonal`;
 * - units: millimetres, and points for a few outlines;
 * - a layer opacity below 1 on four styles; a size driven by a field on one marker.
 *
 * The oracle is not the truth. A difference is either a defect of the conversion, or a choice
 * the oracle made by hand — and then it is named below with its reason, file by file. A
 * difference not named fails; a named one that no longer shows fails too.
 */

import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { JsonObject, JsonValue } from "../domain/json.js";
import { readQml } from "../domain/qml-read.js";
import { convertQml } from "../domain/qml-style.js";
import { loadValidators } from "../services/validate.js";

// The test environment serves modules over http, so the repository is found from the working
// directory: the package's own when run alone, the root's when run by the workspace.
const PROFILES = ((): string => {
    for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
        if (fs.existsSync(path.join(dir, "profiles", "_reference")))
            return path.join(dir, "profiles");
        if (path.dirname(dir) === dir)
            throw new Error("profiles/ not found above the working directory");
    }
})();

const parse = (text: string): Document => new DOMParser().parseFromString(text, "application/xml");

/** Every `.qml` under the profiles, by profile-relative path. */
function qmlFiles(): string[] {
    const out: string[] = [];
    const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const abs = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(abs);
            else if (entry.name.endsWith(".qml"))
                out.push(path.relative(PROFILES, abs).split(path.sep).join("/"));
        }
    };
    walk(PROFILES);
    return out.sort();
}

const HALF_SCALE =
    "seuils recalés de moitié par le correctif d'échelle du core (tuiles de 512 px) pour garder leurs zooms ; le .qml dit l'échelle vraie, que le core dessine désormais";
const HAND_LABELS = "libellés de légende réécrits à la main dans l'oracle";
const SHOWCASE_LABELS =
    "étiquettes masquées au chargement par choix de la vitrine ; QGIS les montre";
const DASH_PX =
    "l'oracle écrit des tirets en pixels ; le core passe `dashArray` à `line-dasharray`, en largeurs de trait, comme Qt compte ses tirets";
const HAND_SCALE =
    "seuils d'échelle choisis à la main dans l'oracle, sans rapport fixe avec le .qml";
const HAND_LINES = "largeurs et couleurs des traits retouchées à la main dans l'oracle";
const BIG_MARKERS =
    "points grossis à la main dans l'oracle (rayon 8) ; le .qml dessine 1 mm de diamètre";
const HAIRLINE =
    "contour de largeur 0 : trait le plus fin chez QGIS (1 px), aucun trait dans l'oracle";

/**
 * The differences the oracle made by hand, by file and aspect. An aspect is `style.<key>`,
 * `legend`, `when`, `scaleConfig` or `labelScale` (`:half` when the oracle holds exactly half
 * of each bound), or `label.<key>`.
 */
const EXPECTED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    "tourism/layers/aires_protegees_nationales_sib/styles/defaut.qml": {
        "scaleConfig:half": HALF_SCALE,
        "labelScale:half": HALF_SCALE,
        "label.visibleByDefault": SHOWCASE_LABELS,
    },
    "tourism/layers/cultures/styles/defaut.qml": {
        "style.radius": BIG_MARKERS,
        "style.weight": HAIRLINE,
    },
    "tourism/layers/departements/styles/defaut.qml": {
        scaleConfig: HAND_SCALE,
        "style.dashArray": DASH_PX,
    },
    "tourism/layers/hebergements/styles/defaut.qml": {
        "style.radius": BIG_MARKERS,
        "style.weight": HAIRLINE,
    },
    "tourism/layers/pays/styles/defaut.qml": {
        "style.casing": "l'oracle écrit un liseré désactivé ; le .qml n'en a pas",
        "style.dashArray": DASH_PX,
    },
    "tourism/layers/pluviometrie_aout/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_avril/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_decembre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_fevrier/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_janvier/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_juillet/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_juin/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_mai/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_mars/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_novembre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_octobre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/pluviometrie_septembre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/provinces/styles/defaut.qml": {
        "scaleConfig:half": HALF_SCALE,
        "labelScale:half": HALF_SCALE,
        "label.visibleByDefault": SHOWCASE_LABELS,
        "style.dashArray": DASH_PX,
    },
    "tourism/layers/provinces/styles/par_population.qml": {
        when: "champ renommé dans l'oracle pour lire la colonne jointe ; le .qml nomme celle de sa propre source",
        legend: "les plages de l'oracle portent toutes le nom de la couche ; le .qml les libelle",
        "label.visibleByDefault": SHOWCASE_LABELS,
    },
    "tourism/layers/reseau_ferroviaire/styles/defaut.qml": {
        "scaleConfig:half": HALF_SCALE,
        "style.casing": HAND_LINES,
        "style.color": HAND_LINES,
        "style.dashArray": DASH_PX,
        "style.weight": HAND_LINES,
    },
    "tourism/layers/routes_principales/styles/defaut.qml": {
        "scaleConfig:half": HALF_SCALE,
        "labelScale:half": HALF_SCALE,
        "label.visibleByDefault": SHOWCASE_LABELS,
        "style.casing": HAND_LINES,
        "style.weight": HAND_LINES,
    },
    "tourism/layers/sites_de_conservation_wdpa/styles/defaut.qml": {
        "scaleConfig:half": HALF_SCALE,
        "labelScale:half": HALF_SCALE,
        "label.visibleByDefault": SHOWCASE_LABELS,
    },
    "tourism/layers/temperature_aout/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_avril/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_decembre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_fevrier/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_janvier/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_juillet/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_juin/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_mai/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_mars/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_novembre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_octobre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/temperature_septembre/styles/defaut.qml": {
        legend: HAND_LABELS,
    },
    "tourism/layers/villes_principales/styles/defaut.qml": {
        "scaleConfig:half": HALF_SCALE,
        "labelScale:half": HALF_SCALE,
    },
    "tourism/layers/villes_principales/styles/population.qml": {
        scaleConfig: "l'oracle borne une couche que le .qml montre à toute échelle",
        "labelScale:half": HALF_SCALE,
        "label.visibleByDefault": SHOWCASE_LABELS,
    },
    "tourism/layers/zones_de_conservation_wdpa/styles/defaut.qml": {
        "scaleConfig:half": HALF_SCALE,
        "style.hatch":
            "trame de l'oracle espacée à la main (10 px au lieu de 8) ; même angle, le core tenant 45° par défaut",
    },
};

/** What an oracle rule means, written the way the conversion writes it. */
function normalWhen(when: JsonValue | undefined): JsonValue | undefined {
    if (!isObject(when)) return when;
    const all = when["all"];
    if (Array.isArray(all) && all.length === 2 && isObject(all[0]) && isObject(all[1])) {
        // `>= lower` and `< upper` is how the oracle wrote a range; the conversion writes
        // `between`, both bounds included, the first matching rule winning — QGIS's own reading.
        if (all[0]["operator"] === ">=" && all[1]["operator"] === "<") {
            return {
                field: field(all[0]["field"]),
                range: [all[0]["value"] ?? null, all[1]["value"] ?? null],
            };
        }
    }
    if (when["operator"] === "between")
        return { field: field(when["field"]), range: when["value"] ?? null };
    return { ...when, field: field(when["field"]) };
}

/** A rule field: the map reads `properties.x` and `x` alike. */
function field(value: JsonValue | undefined): JsonValue {
    return typeof value === "string" ? value.replace(/^properties\./, "") : (value ?? null);
}

/** A flat style as the map draws it. */
function drawn(base: JsonObject, style: JsonValue | undefined): JsonObject {
    let out: JsonObject = isObject(style) ? { ...style } : {};
    if (out["extends"] === "base") out = { ...base, ...out };
    delete out["extends"];
    // A pattern-only hatch replaces the fill; an invisible fill has no colour to compare.
    const hatch = out["hatch"];
    if (isObject(hatch) && hatch["renderMode"] === "pattern_only") {
        delete out["fillColor"];
        delete out["fillOpacity"];
    }
    if (out["fillOpacity"] === 0) delete out["fillColor"];
    // `shape` is inert in the schema; the oracle wrote it, the conversion does not.
    delete out["shape"];
    return out;
}

function styleAspects(oracle: JsonObject, mine: JsonObject, aspects: Set<string>): void {
    for (const key of new Set([...Object.keys(oracle), ...Object.keys(mine)])) {
        // Join and cap come from QGIS; the oracle never wrote them.
        if (!(key in oracle) && (key === "lineJoin" || key === "lineCap")) continue;
        if (JSON.stringify(oracle[key]) !== JSON.stringify(mine[key])) aspects.add(`style.${key}`);
    }
}

function scaleAspect(
    name: string,
    oracle: JsonValue | undefined,
    mine: JsonValue | undefined,
    aspects: Set<string>
): void {
    const bounds = (v: JsonValue | undefined): Array<number | null> =>
        ["minScale", "maxScale"].map((k) =>
            isObject(v) && typeof v[k] === "number" && v[k] !== 0 ? (v[k] as number) : null
        );
    const [o, m] = [bounds(oracle), bounds(mine)];
    if (o.every((v, i) => v === m[i])) return;
    const half = o.every((v, i) => v === (m[i] === null ? null : (m[i] as number) / 2));
    aspects.add(half ? `${name}:half` : name);
}

/** The aspects in which a conversion differs from its oracle. */
function aspectsOf(oracle: JsonObject, mine: JsonObject): Set<string> {
    const aspects = new Set<string>();
    const base = isObject(oracle["style"]) ? oracle["style"] : {};
    const oRules = Array.isArray(oracle["styleRules"]) ? oracle["styleRules"] : [];
    const mRules = Array.isArray(mine["styleRules"]) ? mine["styleRules"] : [];
    if (oRules.length !== mRules.length) aspects.add("rules");
    if (!oRules.length) styleAspects(drawn({}, base), drawn({}, mine["style"]), aspects);
    oRules.forEach((o, i) => {
        const m = mRules[i];
        if (!isObject(o) || !isObject(m)) return;
        if (JSON.stringify(normalWhen(o["when"])) !== JSON.stringify(normalWhen(m["when"])))
            aspects.add("when");
        if (legendOf(o) !== legendOf(m)) aspects.add("legend");
        styleAspects(drawn(base, o["style"]), drawn({}, m["style"]), aspects);
    });
    scaleAspect("scaleConfig", oracle["scaleConfig"], mine["scaleConfig"], aspects);
    scaleAspect("labelScale", oracle["labelScale"], mine["labelScale"], aspects);
    const oLabel = isObject(oracle["label"]) ? oracle["label"] : {};
    const mLabel = isObject(mine["label"]) ? mine["label"] : {};
    for (const key of new Set([...Object.keys(oLabel), ...Object.keys(mLabel)])) {
        if (JSON.stringify(oLabel[key]) !== JSON.stringify(mLabel[key]))
            aspects.add(`label.${key}`);
    }
    return aspects;
}

function legendOf(rule: JsonObject): JsonValue {
    const legend = rule["legend"];
    return isObject(legend) ? (legend["label"] ?? null) : null;
}

function isObject(value: JsonValue | undefined): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

const FILES = qmlFiles();

describe("the QGIS import, against the styles of the profiles", () => {
    it("finds the style files, each with its oracle beside it", () => {
        expect(FILES.length).toBeGreaterThan(0);
        for (const file of FILES) {
            expect(fs.existsSync(path.join(PROFILES, file.replace(/\.qml$/, ".json"))), file).toBe(
                true
            );
        }
    });

    it.each(FILES)("%s converts into a style the schema accepts", async (file) => {
        const read = readQml(fs.readFileSync(path.join(PROFILES, file), "utf8"), parse);
        expect(read.ok, file).toBe(true);
        if (!read.ok) return;
        const style = (await loadValidators())["style"];
        expect(style).toBeTypeOf("function");
        const valid = style?.(convertQml(read.doc).file);
        expect(style?.errors ?? [], file).toEqual([]);
        expect(valid).toBe(true);
    });

    it.each(FILES)("%s differs from its oracle only where the oracle chose by hand", (file) => {
        const read = readQml(fs.readFileSync(path.join(PROFILES, file), "utf8"), parse);
        if (!read.ok) throw new Error(`${file}: ${read.reason}`);
        const oracle = JSON.parse(
            fs.readFileSync(path.join(PROFILES, file.replace(/\.qml$/, ".json")), "utf8")
        ) as JsonObject;
        const aspects = [...aspectsOf(oracle, convertQml(read.doc).file)].sort();
        expect(aspects).toEqual(Object.keys(EXPECTED[file] ?? {}).sort());
    });
});
