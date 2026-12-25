/**
 * What `kernel/basemaps/terrain-clip-floor.ts` relies on inside MapLibre GL JS, read in the
 * sources of the INSTALLED engine. Red after an engine upgrade means one of its links moved.
 *
 * What to do then: open maplibre/maplibre-gl-js#9335. If it is fixed in the installed version,
 * delete the module, its two calls in `terrain.ts` and its tests, then check that
 * `e2e/177-terrain-horizon-band.spec.ts` stays green without it. If it is not, find where the
 * engine now reads the lowest elevation its far plane is placed from, and follow it there.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

const HINT =
    "Le moteur a changé là où terrain-clip-floor.ts s'appuie : relire maplibre/maplibre-gl-js#9335. " +
    "Corrigé dans la version installée → retirer le module ; sinon → suivre la nouvelle lecture.";

const require = createRequire(import.meta.url);
const root = path.dirname(require.resolve("maplibre-gl/package.json"));
const source = (file: string): string => readFileSync(path.join(root, "src", file), "utf8");

/** The body of a function or method, spaces flattened — empty when it is gone. */
function body(file: string, signature: RegExp): string {
    const text = source(file);
    const at = signature.exec(text);
    if (!at) return "";
    const from = at.index + at[0].length;
    const indent = /^ */.exec(text.slice(text.lastIndexOf("\n", at.index) + 1))?.[0] ?? "";
    return text.slice(from, text.indexOf(`\n${indent}}`, from)).replace(/\s+/g, " ");
}

describe("plancher de coupe — ce que le moteur installé lit encore", () => {
    it("le relief donne le point bas de la SEULE tuile sous le centre", () => {
        const min = body(
            "render/terrain.ts",
            /getMinTileElevationForLngLatZoom\(lnglat: LngLat, zoom: number\): number \{/
        );
        expect(min, HINT).toContain("return this.getMinMaxElevation(tileID).minElevation ?? 0;");
    });

    it("la caméra lit cette méthode sur l'instance, au centre de la vue", () => {
        const under = body(
            "camera/camera_terrain_utils.ts",
            /export function getMinElevationUnderCenter\([^)]*\): number \{/
        );
        expect(under, HINT).toContain("terrain.getMinTileElevationForLngLatZoom(view.center,");
        expect(
            body(
                "camera/camera_terrain_utils.ts",
                /export function getViewAsDrawn\([^)]*\): \w+ \{/
            ),
            HINT
        ).toContain("setMinElevationForCurrentTile(view, getMinElevationUnderCenter(");
    });

    it("le plan de coupe lointain descend de cette valeur", () => {
        const planes = body(
            "camera/mercator_camera_math.ts",
            /function calculateNearFarZ\([^)]*\): \w+ \{/
        );
        expect(planes, HINT).toMatch(
            /const minElevation = Math\.min\([^;]*metrics\.minElevationForCurrentTile/
        );
        expect(planes, HINT).toMatch(/const farZ = [^;]*lowestPlane/);
    });

    it("le point bas des tuiles dessinées est donné, exagération comprise", () => {
        expect(
            body("render/terrain.ts", /getCoverageIndex\(\): TerrainCoverageIndex \| null \{/),
            HINT
        ).toContain("return this.coverage.getIndex();");
        const build = body(
            "render/terrain_coverage.ts",
            /private _build\(ownDemOnly: boolean\): TerrainCoverageIndex \| null \{/
        );
        expect(build, HINT).toContain("of tileManager.getRenderableTiles()");
        expect(build, HINT).toContain(
            "Math.min(minElevation, (dem?.min ?? 0) * this.exaggeration)"
        );
    });

    it("les tuiles d'altitude tenues se lisent par leur gestionnaire", () => {
        expect(source("tile/terrain_tile_manager.ts"), HINT).toMatch(/\btileManager: TileManager;/);
        expect(
            body(
                "tile/tile_manager.ts",
                /getRenderableIds\(symbolLayer\?: boolean\): string\[\] \{/
            ),
            HINT
        ).toContain("this._inViewTiles.getRenderableIds(");
        expect(
            body("tile/tile_manager.ts", /getTileByID\(id: string\): Tile \| undefined \{/),
            HINT
        ).toContain("this._inViewTiles.getTileById(id)");
    });

    it("la boîte d'une tuile se lit sur l'altitude la plus fine chargée pour elle", () => {
        // What `terrain-tile-boxes.ts` widens. Gone here: replay `e2e/195-terrain-tile-boxes`
        // without that module, and drop it if the spec stays green.
        expect(
            source("geo/projection/mercator_covering_tiles_details_provider.ts"),
            HINT
        ).toContain("options.terrain.getMinMaxElevation(");
        expect(
            body("render/terrain.ts", /getMinMaxElevation\(tileID: OverscaledTileID\): \w+ \{/),
            HINT
        ).toContain("this.tileManager.getSourceTile(tileID, true)");
        expect(source("render/terrain_coverage.ts"), HINT).toContain(
            "samplerPerTile.set(`${wrap}/${canonical.z}/${canonical.x}/${canonical.y}`"
        );
    });

    it("la version livrée porte les deux méthodes sous leur nom", () => {
        const dist = readFileSync(path.join(root, "dist", "maplibre-gl.mjs"), "utf8");
        expect(dist, HINT).toContain("getMinTileElevationForLngLatZoom(");
        expect(dist, HINT).toContain("getCoverageIndex(");
        expect(dist, HINT).toContain("getMinMaxElevation(");
        expect(dist, HINT).toContain("getRenderableIds(");
        expect(dist, HINT).toContain("getTileByID(");
    });
});
