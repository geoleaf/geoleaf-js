/**
 * @file first-screen-data.guard.test.ts
 * @description Guard test — the first-screen payload counts a data file the profile serves
 * itself, whichever key names it.
 *
 * Why this guard exists (24/12/2026)
 * --------------------------------------
 * `deriveFirstScreenData` (`scripts/lib/boot-assets.cjs`) feeds the application payload
 * gate. It only knew `data.file`: a layer declared by a `data.url` RELATIVE to the profile —
 * how a FlatGeobuf file is declared — fell with the third-party sources, "remote", and
 * weighed nothing. The default theme of the default profile had five such files, 735 KB on
 * disk, and the gate printed "6 remote" with a data weight of 21 KB.
 *
 * A weight that drops for a reason nobody chose is the failure this gate names itself: it
 * goes green while measuring less.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

interface FirstScreen {
    profileId: string;
    themeId: string;
    files: string[];
    remote: string[];
}
interface BootAssets {
    deriveFirstScreenData(variantDir: string): FirstScreen;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const require_ = createRequire(import.meta.url);
const { deriveFirstScreenData } = require_(
    path.resolve(here, "../../../../scripts/lib/boot-assets.cjs")
) as BootAssets;

let variant = "";

function write(rel: string, content: string): void {
    const file = path.join(variant, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, "utf-8");
}

beforeAll(() => {
    variant = fs.mkdtempSync(path.join(os.tmpdir(), "gl-first-screen-"));
    write("profiles/geoleaf.config.json", JSON.stringify({ data: { activeProfile: "p" } }));
    write("profiles/p/layers/byfile/data/a.geojson", "{}");
    write("profiles/p/layers/byurl/data/b.fgb", "fgb");
    const layer = (id: string): { id: string; visible: boolean } => ({ id, visible: true });
    write(
        "profiles/p/profile-bundle.json",
        JSON.stringify({
            themes: {
                config: { defautTheme: "t" },
                themes: [
                    {
                        id: "t",
                        layers: ["byfile", "byurl", "third", "absent", "escape"].map(layer),
                    },
                ],
            },
            layerConfigs: {
                byfile: { data: { directory: "data", file: "a.geojson" } },
                byurl: { data: { url: "layers/byurl/data/b.fgb" } },
                third: { data: { url: "https://example.org/items.geojson" } },
                absent: { data: { url: "layers/absent/data/none.fgb" } },
                escape: { data: { url: "../../geoleaf.config.json" } },
            },
        })
    );
});

afterAll(() => {
    fs.rmSync(variant, { recursive: true, force: true });
});

describe("deriveFirstScreenData — what the profile serves itself is weighed", () => {
    it("🛑 counts a file named by a `data.url` relative to the profile", () => {
        const { files, remote } = deriveFirstScreenData(variant);
        expect(files).toContain("profiles/p/layers/byurl/data/b.fgb");
        expect(remote).not.toContain("byurl");
    });

    it("still counts a file named by `data.file`", () => {
        expect(deriveFirstScreenData(variant).files).toContain(
            "profiles/p/layers/byfile/data/a.geojson"
        );
    });

    it("leaves a third-party address, and a relative one with no file behind it, remote", () => {
        const { remote } = deriveFirstScreenData(variant);
        expect(remote).toEqual(expect.arrayContaining(["third", "absent"]));
    });

    it("does not follow a relative address out of the profile", () => {
        const { files, remote } = deriveFirstScreenData(variant);
        expect(files.some((f) => f.endsWith("geoleaf.config.json"))).toBe(false);
        expect(remote).toContain("escape");
    });
});
