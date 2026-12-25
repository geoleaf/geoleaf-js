/**
 * Guard — the bundle carries the style document of EVERY layer, templated ones included.
 *
 * ## The trap this guard exists for
 *
 * The static-layer walk of the assembly (`staticLayersOf`) keeps the layers carrying a
 * `configFile`, so every `layerTemplates` INSTANCE is excluded by that filter — instances carry
 * only `{id, label, dataFile}` and inherit their styles from the template. An aggregation written on that patron returns the
 * static layers only: on a profile of 20 static documents and 24 templated ones that is 20 out
 * of 44, a plausible weight, and a green test.
 *
 * 🛑 **So the expected count is DERIVED from the profile sources, never written down.** A
 * hardcoded 44 would keep passing the day a layer gains a style, and would have passed at 20
 * had the naive version shipped. The derivation below walks the same two families the
 * compiler must walk — if they ever diverge, the mismatch is the point.
 *
 * ## Two profiles, two questions
 *
 * - The FIXTURE (`fixtures/templated-profile`) is assembled here, on every run: it is the one
 *   profile of the repository that declares templates whose instances have their style files,
 *   so it is where the templated family is counted.
 * - A DEPLOYED bundle is read when the deploy folder holds one: it tells that the artefact the
 *   deploy script wrote agrees with its sources. It needs a prior deploy build, hence `runIf`.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(__dirname, "../../../..");
// `packages.cjs` THROWS when a package is not found — no `packages/<name>` path written by hand.
const packages = createRequire(import.meta.url)(path.join(ROOT, "scripts/lib/packages.cjs"));
/** The bundle assembly, shared by the deploy script and the studio. */
const COMPILER = path.join(packages.byName("@geoleaf/profile-bundle").absDir, "src/index.ts");
/** A reduced profile: two static layers (three style files) and two templates (twelve and two instances). */
const FIXTURE = path.join(__dirname, "fixtures/templated-profile");
/** A deployed profile: the application's default one. */
const DEPLOYED = "reunion";
const DEPLOYED_SRC = path.join(ROOT, "profiles", DEPLOYED);
const BUNDLE = path.join(
    ROOT,
    "deploy",
    "deploy-core",
    "profiles",
    DEPLOYED,
    "profile-bundle.json"
);

type StyleDocuments = Record<string, Record<string, unknown>>;
interface LayersFile {
    layers?: { id?: string; configFile?: string }[];
    layerTemplates?: {
        template?: { styles?: Record<string, unknown> };
        instances?: { id?: string }[];
    }[];
}
/** The part of the assembly this suite calls. */
interface Assembly {
    assembleBundle(
        profile: Record<string, unknown>,
        profileId: string,
        read: (relativePath: string) => unknown
    ): { layerStyleDocuments?: StyleDocuments } | null;
}

const readJson = (abs: string): unknown => JSON.parse(fs.readFileSync(abs, "utf-8"));

/** How many style FILES the sources of a profile declare, both families counted apart. */
function expectedFromSources(src: string): { static: number; templated: number } {
    const layersFile = readJson(path.join(src, "config/core/layers.json")) as LayersFile;
    const filesOf = (styles: Record<string, unknown> | undefined): number => {
        if (!styles) return 0;
        const set = new Set<string>();
        for (const a of (styles.available as { file?: string }[]) ?? []) {
            if (a?.file) set.add(a.file);
        }
        if (typeof styles.default === "string") set.add(styles.default);
        return set.size;
    };

    const count = { static: 0, templated: 0 };
    for (const layer of layersFile.layers ?? []) {
        if (typeof layer?.configFile !== "string") continue;
        const cfg = readJson(path.join(src, layer.configFile)) as {
            styles?: Record<string, unknown>;
        };
        count.static += filesOf(cfg.styles);
    }
    for (const tpl of layersFile.layerTemplates ?? []) {
        count.templated += filesOf(tpl?.template?.styles) * (tpl?.instances?.length ?? 0);
    }
    return count;
}

const countOf = (docs: StyleDocuments): number =>
    Object.values(docs).reduce((n, styles) => n + Object.keys(styles).length, 0);

function expectSorted(docs: StyleDocuments): void {
    const layerIds = Object.keys(docs);
    expect(layerIds).toEqual([...layerIds].sort());
    for (const styles of Object.values(docs)) {
        const ids = Object.keys(styles);
        expect(ids).toEqual([...ids].sort());
    }
}

/** The style documents of the fixture, assembled from its files by the shared assembly. */
async function fixtureDocuments(): Promise<StyleDocuments> {
    const { assembleBundle } = (await import(pathToFileURL(COMPILER).href)) as Assembly;
    const read = (rel: string): unknown => {
        const abs = path.join(FIXTURE, rel);
        return fs.existsSync(abs) ? readJson(abs) : undefined;
    };
    const profile = read("profile.json") as Record<string, unknown>;
    return assembleBundle(profile, "templated-profile", read)?.layerStyleDocuments ?? {};
}

describe("profile bundle — layerStyleDocuments", () => {
    it("carries as many style documents as the sources declare — templated layers included", async () => {
        const expected = expectedFromSources(FIXTURE);
        // 🛑 Both families must be there, and the templated one in number: a fixture that lost
        // its instances would leave the count equal to the static layers' — the very trap.
        expect(expected.static, "the fixture declares no static style").toBeGreaterThan(0);
        expect(
            expected.templated,
            "the fixture lost its templated layers — the derivation measures nothing"
        ).toBeGreaterThan(10);
        expect(countOf(await fixtureDocuments())).toBe(expected.static + expected.templated);
    });

    it("gives every template instance its own entry", async () => {
        const layersFile = readJson(path.join(FIXTURE, "config/core/layers.json")) as LayersFile;
        const instances = (layersFile.layerTemplates ?? []).flatMap((t) =>
            (t.instances ?? []).map((i) => i.id)
        );
        const docs = await fixtureDocuments();
        for (const id of instances) expect(Object.keys(docs)).toContain(id);
    });

    it("sorts both key levels, so two builds agree", async () => {
        const layersFile = readJson(path.join(FIXTURE, "config/core/layers.json")) as LayersFile;
        // The sources are NOT in sorted order — otherwise a sorted output would prove nothing.
        const declared = (layersFile.layers ?? []).map((l) => l.id);
        expect(declared).not.toEqual([...declared].sort());
        expectSorted(await fixtureDocuments());
    });

    it.runIf(fs.existsSync(BUNDLE))(
        `the deployed bundle of ${DEPLOYED} agrees with its sources, both key levels sorted`,
        () => {
            const bundle = readJson(BUNDLE) as { layerStyleDocuments?: StyleDocuments };
            const docs = bundle.layerStyleDocuments ?? {};
            const expected = expectedFromSources(DEPLOYED_SRC);
            expect(
                expected.static + expected.templated,
                "the derivation itself returned nothing — it measures nothing"
            ).toBeGreaterThan(0);
            expect(countOf(docs)).toBe(expected.static + expected.templated);
            expectSorted(docs);
        }
    );

    it("never uses the name already taken by the offline subsystem", () => {
        const storage = fs.readFileSync(
            path.join(ROOT, "packages/core/src/capabilities/offline/cache/storage.ts"),
            "utf-8"
        );
        // `layerStyles` there maps a layer to its SELECTED style id — a different shape under
        // the same name would be a confusion for whoever reads the subsystem next.
        expect(storage).toContain("layerStyles");
        const compiler = fs.readFileSync(COMPILER, "utf-8");
        expect(compiler).toContain("layerStyleDocuments");
        expect(compiler).not.toMatch(/bundle\.layerStyles\b/);
    });
});
