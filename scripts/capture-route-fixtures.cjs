#!/usr/bin/env node
/**
 * @file capture-route-fixtures.cjs
 * @description Captures the routing-provider fixture corpus. Run BY HAND, never in CI.
 *
 * ## Why this file exists, and why nothing calls it
 *
 * The normalisation contract of `@geoleaf-plugins/routing` is only worth what the responses it
 * was frozen against are worth. Freezing a model first and inventing fixtures to match it proves
 * that the fixtures match the model — which is not the question. So the corpus is captured from
 * real providers, once, and versioned.
 *
 * 🛑 **No test ever calls a provider, and the capture scripts are the only code in the
 * repository that touches the network** — this one, `capture-elevation-fixtures.cjs` for the
 * elevation-profile plugin, and `capture-isochrone-fixtures.cjs` for
 * the isochrone plugin. That is not caution, it is the only shape that stays green unattended:
 * a test hitting a public instance is subject to a fair-use quota, and it makes the run
 * non-reproducible — a red would mean "the internet moved", which nobody can act on.
 *
 * **It is therefore deliberately absent from `ci-local.cjs` and from `ci.yml`.** If you find
 * yourself wiring it in, the thing to change is the reasoning, not the wiring.
 *
 * ## The trip, and why this one
 *
 * Three waypoints across Réunion — Saint-Denis, Saint-Paul, Saint-Pierre. Three, because two
 * would yield a single leg and the invariant that matters ("the legs sum to the total") is
 * vacuous on one leg. This island, because its road network is dense enough to produce a real
 * manoeuvre list and small enough that the capture stays a few tens of kilobytes.
 *
 * ## Why both providers answer the SAME trip
 *
 * A corpus of two unrelated trips would let a normaliser look correct while mapping two
 * different journeys onto two different shapes. Same waypoints on both sides is what makes the
 * two normalised results comparable — and comparing them is the only way to see that the shared
 * model is genuinely shared and not two models with one name.
 *
 * ## Why polyline geometry on BOTH sides
 *
 * OSRM can answer GeoJSON (`geometries=geojson`); Valhalla only ever emits an encoded polyline.
 * Asking OSRM for GeoJSON would therefore buy a second decoding path for the one provider that
 * does not need it, while the other still requires the decoder. Measured on this very trip:
 * 95 780 bytes in GeoJSON against 34 137 in polyline, for the same legs, the same steps and the
 * same totals. One path, and a third of the weight.
 *
 * ## The two trips added for hiking and for « no route »
 *
 * - **Flégère → Lac Blanc**, a mountain path: the same trip at three hiking difficulties,
 *   because the engine's default one refuses the path and answers a detour four times longer. OSRM
 *   answers it from an instance that serves walking — the public demo serves the car alone — and
 *   stops a kilometre short of the lake, which is the gap the plugin closes with a straight line.
 * - **Réunion → Mauritius**, two islands no road joins. Both engines say it with an HTTP 400, so
 *   these two files keep the status beside the body: `{ status, body }`.
 *
 * ## No credentials, and nothing to configure
 *
 * Both instances are public and unauthenticated. If a future provider needs a key, it does NOT
 * come here: a captured fixture is committed, and a key that reaches a committed file has left
 * the machine.
 *
 * ## This script is the ONLY formatter of the corpus
 *
 * The fixtures are written pretty-printed and listed in `.prettierignore`. That is not a
 * style preference: these files exist so that a RE-capture answers « did the provider change
 * its answer? », and a second formatter in the loop turns every such diff into noise the
 * first time the two disagree. Same class as the generated artefacts already listed there.
 *
 * Usage:  node scripts/capture-route-fixtures.cjs [--force]
 * Exit codes: 0 captured · 1 a provider refused or answered something unusable · 2 tooling error.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const registry = require("./lib/packages.cjs");
const ROOT = registry.ROOT;

/**
 * Where the corpus lands.
 *
 * ⚠️ At the package ROOT and NOT under `src/`, deliberately: the manifest ships `src/`
 * (`files: ["dist/", "src/", "LICENSE"]`), so a fixture placed there would travel to every npm
 * consumer for no reason. The tests reach it by a relative path; npm never sees it.
 */
const OUT_DIR = path.join(registry.requireByDirName("routing").absDir, "fixtures");

/** The trip. Longitude first in URLs, latitude first in Valhalla's JSON — see below. */
const WAYPOINTS = [
    { name: "Saint-Denis", lat: -20.8823, lon: 55.4504 },
    { name: "Saint-Paul", lat: -21.0096, lon: 55.2708 },
    { name: "Saint-Pierre", lat: -21.3393, lon: 55.4781 },
];

/** A mountain path: start of the trail, then the lake it leads to. */
const HIKE = [
    { name: "La Flégère", lat: 45.9606, lon: 6.8875 },
    { name: "Lac Blanc", lat: 45.981, lon: 6.892 },
];

/** Two stops on one island, the third on another. */
const ISLANDS = [
    { name: "Saint-Denis", lat: -20.8823, lon: 55.4504 },
    { name: "Saint-Paul", lat: -21.0096, lon: 55.2708 },
    { name: "Port-Louis", lat: -20.1609, lon: 57.5012 },
];

/**
 * An OSRM request.
 *
 * @param {string} base Instance and travel profile.
 * @param {{ lat: number, lon: number }[]} trip The stops.
 * @returns {{ method: string, url: string, body: null }} The request.
 */
function osrmRequest(base, trip) {
    const coords = trip.map((w) => `${w.lon},${w.lat}`).join(";");
    return {
        method: "GET",
        url: `${base}/${coords}?steps=true&overview=full&geometries=polyline`,
        body: null,
    };
}

/**
 * A Valhalla request, asking for the narrative in French.
 *
 * @param {{ lat: number, lon: number }[]} trip The stops.
 * @param {string} costing Travel mode.
 * @param {object} [extra] More members of the body.
 * @returns {{ method: string, url: string, body: object }} The request.
 */
function valhallaRequest(trip, costing, extra = {}) {
    return {
        method: "POST",
        url: "https://valhalla1.openstreetmap.de/route",
        body: {
            locations: trip.map((w) => ({ lat: w.lat, lon: w.lon })),
            costing,
            ...extra,
            // The narrative is asked of the SERVER in the interface language rather than
            // translated client-side: it is free, already written, and it spares the
            // plugin a corpus of turn phrases to maintain in every locale.
            directions_options: { units: "kilometers", language: "fr-FR" },
        },
    };
}

/**
 * One hiking capture on Valhalla.
 *
 * @param {number} difficulty The hardest path accepted, on the engine's 0 to 6 scale.
 * @returns {any} The capture.
 */
function valhallaHike(difficulty) {
    return {
        id: `valhalla-hike-t${difficulty}`,
        file: `valhalla-hike-t${difficulty}.json`,
        describe: () =>
            valhallaRequest(HIKE, "pedestrian", {
                costing_options: { pedestrian: { max_hiking_difficulty: difficulty } },
            }),
        /**
         * @param {any} json Parsed response.
         * @returns {string|null} Why it is unusable, or null.
         */
        reject: (json) =>
            json?.trip?.status === 0 && json.trip.legs?.length === 1
                ? null
                : "pas de trajet d'un tronçon",
    };
}

/**
 * The captures.
 *
 * ⚠️ The coordinate ORDER differs between the two, and it is the classic way to capture a trip
 * that is not the one you meant: OSRM takes `lon,lat` in its path, Valhalla takes `{lat, lon}`
 * in its body. Both are derived from the same `WAYPOINTS` here so they cannot drift apart.
 */
const CAPTURES = [
    {
        id: "osrm",
        file: "osrm-reunion-3-waypoints.json",
        describe: () => osrmRequest("https://router.project-osrm.org/route/v1/driving", WAYPOINTS),
        /**
         * @param {any} json Parsed response.
         * @returns {string|null} Why it is unusable, or null.
         */
        reject(json) {
            if (json?.code !== "Ok") return `code = ${JSON.stringify(json?.code)}`;
            const route = json?.routes?.[0];
            if (!route) return "aucune route";
            if (!Array.isArray(route.legs) || route.legs.length < 2)
                return `${route.legs?.length ?? 0} tronçon(s) — il en faut au moins 2`;
            if (route.legs.some((/** @type {any} */ l) => !l.steps?.length))
                return "un tronçon sans manœuvre";
            return null;
        },
    },
    {
        id: "valhalla",
        file: "valhalla-reunion-3-waypoints.json",
        describe: () => valhallaRequest(WAYPOINTS, "auto"),
        /**
         * @param {any} json Parsed response.
         * @returns {string|null} Why it is unusable, or null.
         */
        reject(json) {
            const trip = json?.trip;
            if (!trip) return "aucun `trip`";
            if (trip.status !== 0) return `status = ${trip.status} (${trip.status_message})`;
            if (!Array.isArray(trip.legs) || trip.legs.length < 2)
                return `${trip.legs?.length ?? 0} tronçon(s) — il en faut au moins 2`;
            if (trip.legs.some((/** @type {any} */ l) => !l.maneuvers?.length))
                return "un tronçon sans manœuvre";
            // The point of choosing this provider is that it localises. A capture that silently
            // came back in English would freeze the contract against the wrong thing.
            if (trip.language !== "fr-FR") return `language = ${JSON.stringify(trip.language)}`;
            return null;
        },
    },
    valhallaHike(1),
    valhallaHike(3),
    valhallaHike(6),
    {
        id: "osrm-hike",
        file: "osrm-hike.json",
        describe: () =>
            osrmRequest("https://routing.openstreetmap.de/routed-foot/route/v1/foot", HIKE),
        /**
         * @param {any} json Parsed response.
         * @returns {string|null} Why it is unusable, or null.
         */
        reject: (json) =>
            json?.code === "Ok" && json.routes?.[0]?.legs?.length === 1
                ? null
                : "pas de trajet d'un tronçon",
    },
    {
        id: "valhalla-no-route",
        file: "valhalla-no-route.json",
        refusal: true,
        describe: () => valhallaRequest(ISLANDS, "auto"),
        /**
         * @param {any} json Parsed response.
         * @returns {string|null} Why it is unusable, or null.
         */
        reject: (json) => (typeof json?.error_code === "number" ? null : "aucun `error_code`"),
    },
    {
        id: "osrm-no-route",
        file: "osrm-no-route.json",
        refusal: true,
        describe: () => osrmRequest("https://router.project-osrm.org/route/v1/driving", ISLANDS),
        /**
         * @param {any} json Parsed response.
         * @returns {string|null} Why it is unusable, or null.
         */
        reject: (json) => (json?.code === "NoRoute" ? null : `code = ${json?.code}`),
    },
];

const force = process.argv.includes("--force");

/** @returns {Promise<void>} */
async function main() {
    fs.mkdirSync(OUT_DIR, { recursive: true });

    /** @type {string[]} */
    const problems = [];

    for (const capture of CAPTURES) {
        const req = capture.describe();
        const out = path.join(OUT_DIR, capture.file);
        const rel = path.relative(ROOT, out);

        if (fs.existsSync(out) && !force) {
            console.log(
                `⏭️  ${capture.id} — ${rel} existe déjà, non réécrit (--force pour rejouer).`
            );
            console.log(`    requête gelée : ${req.method} ${req.url}`);
            continue;
        }

        console.log(`── ${capture.id} ──`);
        console.log(`   ${req.method} ${req.url}`);
        if (req.body) console.log(`   body: ${JSON.stringify(req.body)}`);

        let json;
        let status;
        try {
            const res = await fetch(req.url, {
                method: req.method,
                headers: req.body ? { "Content-Type": "application/json" } : undefined,
                body: req.body ? JSON.stringify(req.body) : undefined,
            });
            status = res.status;
            // A capture of a refusal WANTS the error, and the other way round.
            if (res.ok === Boolean(capture.refusal)) {
                problems.push(`${capture.id} — HTTP ${res.status}`);
                continue;
            }
            json = await res.json();
        } catch (err) {
            problems.push(`${capture.id} — ${err instanceof Error ? err.message : String(err)}`);
            continue;
        }

        const why = capture.reject(json);
        if (why) {
            // Refusing beats writing: a fixture that does not carry what the contract is frozen
            // against would make every assertion below it vacuously true.
            problems.push(`${capture.id} — réponse inexploitable : ${why}`);
            continue;
        }

        const kept = capture.refusal ? { status, body: json } : json;
        fs.writeFileSync(out, `${JSON.stringify(kept, null, 2)}\n`, "utf8");
        console.log(`   ✅ ${rel} — ${fs.statSync(out).size} octets, non retouché.`);
    }

    if (problems.length > 0) {
        console.error("");
        console.error("ERROR [ROUTE-FIXTURES]: capture incomplète —");
        for (const p of problems) console.error(`  ${p}`);
        console.error("");
        console.error(
            "  Rien n'a été écrit pour ces fournisseurs. Un corpus partiel ferait passer les\n" +
                "  tests de normalisation sur le seul côté capturé, ce qui est précisément la\n" +
                "  comparaison que ce corpus existe pour rendre possible."
        );
        process.exit(1);
    }

    console.log("");
    console.log(
        `✅ [ROUTE-FIXTURES] corpus dans ${path.relative(ROOT, OUT_DIR)} — ` +
            `${CAPTURES.length} captures.`
    );
}

main().catch((err) => {
    console.error(`ERROR [ROUTE-FIXTURES]: ${err instanceof Error ? err.stack : String(err)}`);
    process.exit(2);
});
