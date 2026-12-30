#!/usr/bin/env node
/**
 * check-config-coverage.cjs — coverage guard for the config parameter inventory.
 *
 * Fails (exit 1) if a config key declared in a schema (or a known code-only key) for an
 * ACTIVE inventory family has no row in `inventaire_config_parametres.md`. Realises the
 * garde-fou: "every code/schema key is inventoried".
 *
 * Checks BOTH directions (S7):
 *   - schema → inventory  (missing rows)      → blocking
 *   - inventory → schema  (stale rows)        → warning; blocking under --fail-stale
 * The reverse direction was unguarded until S7, which is how the inventory kept rows for
 * keys deleted by the POI dissolution, taxonomy v3 and the legacy mapping.json while the
 * gate stayed green. Green on one direction never implied the inventory was accurate.
 *
 * Scope grew family by family across Phase B (S3 → S9). ACTIVE: B1 + B2 + B3 + B4 + B5 + B6 + B7
 * (root: geoleaf.config.json + profile.json ; features: config/core/features.json ;
 * ui + menu: config/core/{ui,menu}.json ; B4: config/core/{basemaps,themes,taxonomy}.json ;
 * B5: config/core/layers.json + layers/<id>/<id>_config.json ;
 * B6: layers/<id>/styles/<style>.json ;
 * B7: config/plugins/<id>.json → modules.<id> [derived from the code, see derivedModuleLeaves] +
 *     config/core/mapping.json).
 * Phase B complete (B1→B7) → WIRED into the pre-commit gate (.husky/pre-commit, S9). Run manually:
 *     node scripts/check-config-coverage.cjs
 *
 * It also holds the studio's settings descriptor equal to these same sources (S8 below): the
 * descriptor is generated from the inventory, the schemas and the module code, and a source
 * that moved without regeneration — or that contradicts another — fails here. Widening this
 * gate rather than adding one is the admission rule: the class it guards is the same.
 *
 * Testability: set CONFIG_INVENTORY to point at an alternate inventory file.
 */
const fs = require("fs");
const path = require("path");

const docsPaths = require("./lib/docs-paths.cjs");
const {
    readCapabilitySchemas,
    readPluginDefaults,
    moduleLeaves,
} = require("./lib/module-config-read.cjs");
const studioDescriptor = require("./gen-studio-descriptor.cjs");

const ROOT = path.resolve(__dirname, "..");
const SCHEMA_DIR = path.join(ROOT, "profiles", "schemas");
const INVENTORY = process.env.CONFIG_INVENTORY
    ? path.resolve(process.env.CONFIG_INVENTORY)
    : docsPaths.reference("inventaire_config_parametres.md");

/**
 * Inventory families. Each active family declares: the schema files whose leaf keys must
 * be inventoried (with the top-level keys to skip because they belong to another family),
 * the code-only keys (read by the code but absent from any schema), and the heading that
 * opens the family's section in the inventory.
 */
const FAMILIES = {
    B1: {
        label: "B1 — racine (geoleaf.config.json + profile.json)",
        sectionHeading: "## B1 —",
        schemas: [
            { file: "geoleaf-config.schema.json", excludeTop: ["modules"] },
            {
                file: "profile.schema.json",
                // modules → B7.
                // clusteringConfig / poiConfig removed from the schema: no key left to
                // exclude, the exclusion would be a silent vestige. `performance` was
                // excluded too ("→ B2, features") while the block had left both schemas:
                // the day it came back to this one, with the one key the code reads, the
                // vestige hid it — a schema key with no inventory row went green.
                excludeTop: ["modules"],
            },
        ],
        codeOnly: ["data.useProfilePoiMapping", "data.useMapping"],
        // The `map.sky` block has a row of its own (the guide states its default), on top
        // of its seven leaves, which flattenLeaves reaches.
        explicitLeaves: ["map.sky"],
    },
    B2: {
        label: "B2 — features (config/core/features.json)",
        sectionHeading: "## B2 —",
        schemas: [{ file: "features.schema.json", excludeTop: [] }],
        // Every features.json leaf key is schema-declared: mapOptions lives only here.
        // `performance` is still vestigially declared in profile.schema.json (hence its
        // excludeTop entry in B1); `clusteringConfig` and `poiConfig` no longer are —
        // both blocks were removed since.
        // Geocoding extracted to modules.geocoding (B7).
        // No code-only keys.
        codeOnly: [],
    },
    B3: {
        label: "B3 — ui + menu (config/core/{ui,menu}.json)",
        sectionHeading: "## B3 —",
        schemas: [
            { file: "ui.schema.json", excludeTop: [] },
            { file: "menu.schema.json", excludeTop: ["tabs"] },
        ],
        // menu.json: a tab and its items are array items, which flattenLeaves cannot reach.
        // `main`, `bottom` and `settings` hold the same items as a tab: one row each.
        explicitLeaves: [
            "tabs[].id",
            "tabs[].label",
            "tabs[].icon",
            "tabs[].items[].function",
            "tabs[].items[].label",
            "tabs[].items[].icon",
            "tabs[].items[].separator",
        ],
        // RESOLVED — showSearch/interactiveShapes added to ui.schema.json (now schema
        // leaves). showShareButton migrated → modules.permalink.share.enabled (B7;
        // in-core capability). ui.scaleType: the `ui/scale-control` duplicate was
        // DELETED. No code-only key left in B3.
        codeOnly: [],
    },
    B4: {
        label: "B4 — basemaps + themes (config/core/)",
        sectionHeading: "## B4 —",
        // basemaps/themes describe their entries via $ref + additionalProperties +
        // array items, which flattenLeaves cannot traverse. excludeTop drops the opaque
        // container leaves (basemaps/themes) so the schemas still drive the SHALLOW
        // keys (themes config.* + defaultTheme), while the per-entry leaves are listed
        // explicitly below (explicitLeaves).
        schemas: [
            { file: "basemaps.schema.json", excludeTop: ["basemaps"] },
            { file: "themes.schema.json", excludeTop: ["themes"] },
        ],
        // Per-entry schema leaves (suffix [] = a field of each basemap/theme/category entry).
        explicitLeaves: [
            // basemaps[] (schema)
            "basemaps[].id",
            "basemaps[].label",
            "basemaps[].type",
            "basemaps[].url",
            "basemaps[].tiles",
            "basemaps[].style",
            "basemaps[].fallbackUrl",
            "basemaps[].encoding",
            "basemaps[].attribution",
            "basemaps[].minZoom",
            "basemaps[].maxZoom",
            "basemaps[].subdomains",
            "basemaps[].tileSize",
            "basemaps[].defaultBasemap",
            "basemaps[].offline",
            "basemaps[].offlineBounds",
            "basemaps[].cacheMinZoom",
            "basemaps[].cacheMaxZoom",
            "basemaps[].wmts.getCapabilitiesUrl",
            "basemaps[].wmts.layer",
            "basemaps[].wmts.tileMatrixSet",
            "basemaps[].wmts.format",
            "basemaps[].wms.url",
            "basemaps[].wms.layers",
            "basemaps[].wms.format",
            "basemaps[].wms.version",
            "basemaps[].wms.transparent",
            "basemaps[].imageSource.url",
            "basemaps[].imageSource.coordinates",
            "basemaps[].imageSource.opacity",
            "basemaps[].hillshade.demUrl",
            "basemaps[].hillshade.demEncoding",
            "basemaps[].hillshade.demMaxZoom",
            "basemaps[].hillshade.demAttribution",
            "basemaps[].hillshade.exaggeration",
            "basemaps[].hillshade.illuminationDirection",
            "basemaps[].hillshade.highlightColor",
            "basemaps[].hillshade.shadowColor",
            "basemaps[].hillshade.accentColor",
            "basemaps[].hillshade.illuminationAnchor",
            "basemaps[].hillshade.overlay",
            "basemaps[].hillshade.onlyWithTerrain",
            "basemaps[].hillshade.beforeLayer",
            "basemaps[].terrain.enabled",
            "basemaps[].terrain.demUrl",
            "basemaps[].terrain.demEncoding",
            "basemaps[].terrain.exaggeration",
            "basemaps[].terrain.default3D",
            "basemaps[].terrain.pitch",
            "basemaps[].terrain.bearing",
            "basemaps[].terrain.activation",
            "basemaps[].terrain.activateFromPitch",
            "basemaps[].terrain.deactivateBelowPitch",
            // One row for the block: its seven keys are those of `map.sky` (B1), and `false`
            // turns it off — a leaf, not a container, for this inventory.
            "basemaps[].sky",
            "basemaps[].terrain.demMaxZoom",
            "basemaps[].terrain.demAttribution",
            "basemaps[].wms.crs",
            "basemaps[].wms.styles",
            "basemaps[].wms.tileSize",
            // themes[] (schema)
            "themes[].id",
            "themes[].label",
            "themes[].type",
            "themes[].description",
            "themes[].icon",
            "themes[].layers",
            "themes[].layers[].id",
            "themes[].layers[].visible",
            "themes[].layers[].style",
            "themes[].view.bounds",
            "themes[].view.center",
            "themes[].view.zoom",
        ],
        // Keys read by LIVE code but ABSENT from the hardened schemas (additionalProperties:false
        // ⇒ inconfigurable). Consigned ANO-042→047. Each still needs an inventory row.
        codeOnly: [
            "basemaps[].apiKey",
            "basemaps[].apiKeyRequired",
            "basemaps[].demUrl",
            "basemaps[].demEncoding",
            "basemaps[].demMaxZoom",
        ],
    },
    B5: {
        label: "B5 — layers + {id}_config (config/core/layers.json + layers/<id>/<id>_config.json)",
        sectionHeading: "## B5 —",
        // layers.json: layers[]/layerTemplates[] entries are array items ($ref/items
        // not traversed by flattenLeaves) → excludeTop drops the opaque containers and
        // their per-entry fields are listed in explicitLeaves. layer-config.json: its
        // shallow object leaves ARE flattened; the polymorphic array leaves
        // (styles.available, table.columns, tooltip/popup.fields, sidepanelConfig.detailLayout)
        // surface as single leaves and are inventoried as one row each.
        schemas: [
            { file: "layers.schema.json", excludeTop: ["layers", "layerTemplates"] },
            { file: "layer-config.schema.json", excludeTop: [] },
        ],
        explicitLeaves: [
            // layers.json index (layers[] + layerTemplates[] + instances[])
            "layers[].id",
            "layers[].configFile",
            "layers[].layerManagerId",
            "layers[].label",
            "layerTemplates[].templateId",
            "layerTemplates[].layerManagerId",
            "layerTemplates[].template",
            "layerTemplates[].instances",
            "layerTemplates[].instances[].id",
            "layerTemplates[].instances[].label",
            "layerTemplates[].instances[].dataFile",
        ],
        // No code-only leaves remain: the `sidepanelFields` root alias (ANO-057) disappeared
        // with the S9 render slice (geojson/loader/profile.ts normalization removed); the
        // legacy `popup`/`tooltip`/`sidepanelConfig`/`tooltipMode` keys were dropped from the
        // schema (rendering now lives under the plugin-owned `capabilities.feature-info`, B7).
        codeOnly: [],
    },
    B6: {
        label: "B6 — styles (layers/<id>/styles/<style>.json)",
        sectionHeading: "## B6 —",
        // style.schema.json: label (oneOf string|object), style (flatStyle $ref) and styleRules
        // (array of $ref styleRule) cannot be traversed by flattenLeaves → excludeTop drops these
        // opaque containers and their leaves are listed in explicitLeaves. The shallow leaves
        // (id, description, scaleConfig.*, labelScale.*, legend.label, legend.items) ARE flattened.
        schemas: [{ file: "style.schema.json", excludeTop: ["label", "style", "styleRules"] }],
        explicitLeaves: [
            // label.* (oneOf object form)
            "label.enabled",
            "label.visibleByDefault",
            "label.field",
            "label.font.sizePt",
            "label.color",
            "label.opacity",
            "label.buffer.enabled",
            "label.buffer.color",
            "label.buffer.sizePx",
            "label.offset.placement",
            "label.offset.distancePx",
            // label.font.{family,weight,bold,italic} and label.buffer.{noFill,opacity} left the
            // schema with their rows: no renderer ever read them.
            // label.background.* stays removed from the schema (dead). label.offset.*
            // came BACK: the keys are declared again and are now rendered (text-anchor +
            // text-radial-offset). ⚠️ These two entries are what makes the gate ask for their
            // inventory rows at all — `label` sits in excludeTop, so flattenLeaves never reaches
            // its leaves and forgetting them here goes GREEN in silence, not red.
            // style.* (flatStyle $ref)
            "style.extends",
            "style.fillColor",
            "style.fillOpacity",
            "style.color",
            "style.weight",
            "style.opacity",
            "style.lineColor",
            "style.lineOpacity",
            "style.lineWidth",
            "style.dashArray",
            "style.lineCap",
            "style.lineJoin",
            "style.radius",
            "style.shape",
            "style.hatch.enabled",
            "style.hatch.type",
            "style.hatch.spacingPx",
            "style.hatch.angleDeg",
            "style.hatch.renderMode",
            "style.hatch.stroke.color",
            "style.hatch.stroke.opacity",
            "style.hatch.stroke.widthPx",
            "style.casing.enabled",
            "style.casing.color",
            "style.casing.opacity",
            "style.casing.widthPx",
            "style.casing.dashArray",
            "style.casing.lineCap",
            "style.casing.lineJoin",
            "style.paint",
            "style.expressionPaint",
            "style.fillExtrusionColor",
            "style.fillExtrusionOpacity",
            "style.fillExtrusionHeight",
            "style.fillExtrusionBase",
            // styleRules[] (array items $ref styleRule)
            "styleRules[].when.field",
            "styleRules[].when.operator",
            "styleRules[].when.value",
            "styleRules[].when.all",
            "styleRules[].label",
            "styleRules[].style",
            "styleRules[].legend.label",
            "styleRules[].legend.order",
        ],
        // Keys read by LIVE code but ABSENT from the hardened style schema
        // (additionalProperties:false ⇒ inconfigurable). Consigned ANO-060/068/069/072 (S8).
        codeOnly: [
            "layerScale",
            "style.sizePx",
            "style.casing.dashArray",
            "style.casing.lineCap",
            "style.casing.lineJoin",
            "styleRules[].legend.description",
        ],
    },
    B7: {
        label: "B7 — plugins modules.<id> + mapping.json légacy (config/plugins/<id>.json + config/core/mapping.json)",
        sectionHeading: "## B7 —",
        // Module blocks (modules.<id>.*) have NO JSON schema: profile.schema.json keeps each
        // `modules.<id>` open. Their keys are what the CODE states — an in-core capability's
        // `configSchema`, a plugin's defaults table — and `derivedModuleLeaves` reads both
        // (lib/module-config-read.cjs, through the TypeScript AST). That derivation replaced a
        // hand-kept list of 221 keys, which had already missed `modules.studio.*`,
        // `modules.map-access.*` and four more: a key added to a capability's schema or to a
        // plugin's defaults now needs its inventory row, with no list to update.
        // mapping.json DOES have a schema (mapping.schema.json) → its leaves are schema-driven
        // like B1–B6 (`mapping` opaque additionalProperties = 1 leaf).
        derivedModuleLeaves: true,
        schemas: [{ file: "mapping.schema.json", excludeTop: [] }],
        // What the derivation cannot see: an OPTIONAL plugin key the code reads but gives no
        // default, so it appears in no defaults table — and the members of two open maps whose
        // entries a capability declares without `properties` (`modules.route.layers`, the
        // named strategies of `modules.cluster.clusterStrategies`). Each line here is read by
        // the code; none can be derived.
        explicitLeaves: [
            'modules.cluster.clusterStrategies["by-source"].sources.geojson',
            'modules.cluster.clusterStrategies["json-only"].geojsonClustering',
            "modules.editor.api.baseUrl",
            "modules.geocoding.bbox",
            "modules.geocoding.countrycodes",
            "modules.geocoding.placeholder",
            "modules.position-share.channel",
            "modules.position-share.endpoint",
            "modules.position-share.receive.layerId",
            "modules.route.layers[].end",
            "modules.route.layers[].showEnd",
            "modules.route.layers[].showStart",
            "modules.route.layers[].start",
            "modules.table.pageSize",
            "modules.table.virtualScrolling",
        ],
        // mapping.json keys read by code but absent from mapping.schema.json: none (the only
        // consumed key, `mapping`, IS a schema leaf — normalization.ts).
        codeOnly: [],
    },
};
const ACTIVE = ["B1", "B2", "B3", "B4", "B5", "B6", "B7"];

/**
 * Stale rows are reported but never block by default: the reverse direction was unguarded
 * until S7, so the pre-existing backlog would have frozen every commit — the same
 * "permanently red gate" anti-pattern already avoided for check-orphan-exports and
 * audit-dev-report. Pass --fail-stale once the backlog is cleared to close the ratchet.
 */
const FAIL_STALE = process.argv.includes("--fail-stale");

/** Flatten a JSON-schema object into dotted leaf paths (a leaf has no nested `properties`). */
function flattenLeaves(schema, prefix, excludeTop) {
    const out = [];
    const props = (schema && schema.properties) || {};
    for (const [key, val] of Object.entries(props)) {
        if (key.startsWith("$")) continue; // JSON-schema meta-keys ($schema, $id…) are not config params
        if (prefix === "" && excludeTop.includes(key)) continue;
        const dotted = prefix ? `${prefix}.${key}` : key;
        if (val && typeof val === "object" && val.properties) {
            out.push(...flattenLeaves(val, dotted, []));
        } else {
            out.push(dotted);
        }
    }
    return out;
}

/**
 * A `###` sub-section whose heading is struck through (`~~…~~`) is a migration archive:
 * it deliberately keeps the rows of a retired structure so the old→new mapping stays
 * readable (e.g. B4 `taxonomy.json`, retired 11/07, kept as the taxonomy-v3 migration
 * record). Those rows describe keys that no longer exist by design — they must neither
 * satisfy coverage nor be reported as stale.
 */
function isArchivedHeading(line) {
    return line.startsWith("###") && line.includes("~~");
}

/**
 * Extract the keys listed (column 2, backtick-wrapped) in a family's inventory section.
 * Rows under a struck-through sub-section are skipped (see isArchivedHeading).
 */
function inventoryKeys(md, heading) {
    const start = md.indexOf(heading);
    if (start === -1) return null;
    const after = md.indexOf("\n## ", start + heading.length);
    const section = md.slice(start, after === -1 ? undefined : after);
    const keys = new Set();
    let archived = false;
    for (const line of section.split("\n")) {
        if (line.startsWith("###")) archived = isArchivedHeading(line);
        if (archived || !line.startsWith("|")) continue;
        // cells: ["", Fichier, Clé, …] → column index 2 is the key cell.
        const cell = (line.split("|").map((c) => c.trim())[2] || "").match(/^`([^`]+)`$/);
        if (cell) keys.add(cell[1]);
    }
    return keys;
}

/** @returns {Set<string>} The module keys the code states (see `derivedModuleLeaves`). */
function derivedLeaves() {
    const opts = { tag: "CONFIG-COVERAGE" };
    return moduleLeaves(readCapabilitySchemas(opts), readPluginDefaults(opts).defaults);
}

/**
 * S8 — the studio's descriptor is the generator's output for the CURRENT sources, and the
 * sources agree with each other.
 *
 * @returns {number} 1 on failure, 0 otherwise.
 */
function checkStudioDescriptor() {
    const r = studioDescriptor.render({ inventory: INVENTORY });
    const problems = [...r.unparsed, ...r.errors];
    if (problems.length) {
        console.error(
            `✗ [descripteur du studio] ${problems.length} contradiction(s) entre les sources :`
        );
        for (const p of problems) console.error(`    - ${p}`);
        return 1;
    }
    if (!studioDescriptor.isFresh(r.text)) {
        console.error(
            `✗ [descripteur du studio] ${path.relative(ROOT, studioDescriptor.OUT)} périmé — ` +
                "Run: npm run gen:studio-descriptor"
        );
        return 1;
    }
    console.log(`✓ [descripteur du studio] ${r.count} paramètres, égal à ses sources`);
    return 0;
}

function main() {
    const md = fs.readFileSync(INVENTORY, "utf8");
    let failures = 0;
    let staleTotal = 0;

    for (const fam of ACTIVE) {
        const cfg = FAMILIES[fam];
        const expected = new Set(cfg.codeOnly);
        // explicitLeaves: keys whose schema position ($ref / additionalProperties / array
        // items) flattenLeaves cannot reach — listed by hand (B4+). No-op for B1–B3.
        for (const k of cfg.explicitLeaves || []) expected.add(k);
        if (cfg.derivedModuleLeaves) for (const k of derivedLeaves()) expected.add(k);
        for (const s of cfg.schemas) {
            const schema = JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, s.file), "utf8"));
            for (const leaf of flattenLeaves(schema, "", s.excludeTop)) expected.add(leaf);
        }
        const found = inventoryKeys(md, cfg.sectionHeading);
        if (found === null) {
            console.error(
                `✗ [${fam}] section "${cfg.sectionHeading}" introuvable dans l'inventaire`
            );
            failures++;
            continue;
        }
        const missing = [...expected].filter((k) => !found.has(k)).sort();
        if (missing.length) {
            console.error(`✗ [${cfg.label}] ${missing.length} clé(s) sans ligne d'inventaire :`);
            for (const k of missing) console.error(`    - ${k}`);
            failures++;
        } else {
            console.log(`✓ [${cfg.label}] ${expected.size} clés couvertes`);
        }

        // Reverse direction: an inventory row whose key is neither schema-declared nor
        // code-only. Three distinct causes, only the first is a purge candidate:
        //   1. stale row — the key was dropped from the schema (POI-era, legacy mapping.json)
        //   2. orphan — the key IS read by the code but was never schema-declared (an
        //      anomaly tracked in archives/registre_anomalies_config.md, NOT dead weight)
        //   3. intermediate node — a parent key listed for readability above its own leaves
        // Triage is required before removing anything: "annoncé mort ≠ mort".
        const stale = [...found].filter((k) => !expected.has(k)).sort();
        if (stale.length) {
            staleTotal += stale.length;
            console.warn(
                `⚠ [${cfg.label}] ${stale.length} ligne(s) sans clé de schéma ni codeOnly :`
            );
            for (const k of stale) console.warn(`    - ${k}`);
        }
    }

    if (staleTotal) {
        const verdict = FAIL_STALE ? "Échec" : "Avertissement";
        console.warn(
            `\n${verdict} lignes périmées : ${staleTotal} ligne(s) d'inventaire sans clé correspondante.`
        );
        if (!FAIL_STALE) {
            console.warn("  (non bloquant — trier avant de purger ; --fail-stale pour bloquer)");
        }
    }

    failures += checkStudioDescriptor();

    if (failures) {
        console.error(`\nÉchec couverture config : ${failures} famille(s) incomplète(s).`);
        process.exit(1);
    }
    if (staleTotal && FAIL_STALE) process.exit(1);
    console.log(`\nCouverture config OK (familles actives : ${ACTIVE.join(", ")}).`);
}

main();
