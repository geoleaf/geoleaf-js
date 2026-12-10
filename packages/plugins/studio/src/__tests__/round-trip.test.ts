/*!
 * @geoleaf-plugins/studio — the round trip
 * © 2026 Mattieu Pottier — MIT License
 *
 * The deployed profiles of the repository, opened from their files, exported, and compared with what they
 * were: every JSON document equal as a value, every data and companion file equal byte for byte,
 * the derived manifest equal to the declared one, the bundle the one the deploy script assembles
 * from the same files — and the extracted archive valid for `validate:profiles`.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { assembleBundle } from "@geoleaf/profile-bundle";
import { afterAll, describe, expect, it } from "vitest";

import { digestHex } from "../adapters/files.js";
import type { ReadEntry } from "../domain/open-draft.js";
import type { JsonObject } from "../domain/json.js";
import { compileProfile } from "../services/compile.js";
import { loadDescriptor } from "../services/descriptor.js";
import { archiveFiles } from "../services/export.js";
import { openProfile } from "../services/open.js";
import type { AssetStore } from "../services/persistence.js";
import { loadValidators } from "../services/validate.js";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");
const PROFILES = path.join(REPO, "profiles");
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "studio-round-trip-"));

afterAll(() => fs.rmSync(OUT, { recursive: true, force: true }));

/** The files of a profile as git tracks them, paths relative to its folder. */
function trackedFiles(id: string): string[] {
    const listed = execFileSync("git", ["ls-files", "-z", `profiles/${id}`], {
        cwd: REPO,
        encoding: "utf-8",
    });
    return listed
        .split("\0")
        .filter(Boolean)
        .map((p) => p.slice(`profiles/${id}/`.length));
}

function memoryStore(): AssetStore {
    const bag = new Map<string, Blob>();
    return {
        get: async (key) => bag.get(key),
        put: async (key, blob) => void bag.set(key, blob),
        prune: async () => undefined,
    };
}

const t = (key: string): string => key;

/** Opens a profile of the repository, exports it, and writes the archive's files out. */
async function roundTrip(id: string) {
    const files = trackedFiles(id);
    const entries: ReadEntry[] = files.map((rel) => ({
        path: rel,
        bytes: new Uint8Array(fs.readFileSync(path.join(PROFILES, id, rel))),
    }));
    const store = memoryStore();
    // The host's SVG sanitiser is not here, and is not what this trip measures (its own suites
    // do): the icons pass through untouched, so they come back byte for byte too.
    const opened = await openProfile(entries, id, {
        digest: digestHex,
        store,
        sanitizeSvg: (text) => text,
    });
    if (opened.kind !== "opened") throw new Error(`not opened: ${opened.reason}`);
    const compiled = await compileProfile(opened.draft, {
        descriptor: await loadDescriptor(),
        validators: await loadValidators(),
        digest: digestHex,
    });
    if (compiled.kind !== "compiled") {
        throw new Error(`blocked: ${JSON.stringify(compiled.validation.errors.slice(0, 5))}`);
    }
    const archive = await archiveFiles(compiled.profile, opened.draft, store, t);
    for (const [rel, bytes] of archive) {
        const abs = path.join(OUT, rel);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, bytes);
    }
    return { files, opened, profile: compiled.profile };
}

const readJson = (abs: string): JsonObject =>
    JSON.parse(fs.readFileSync(abs, "utf-8")) as JsonObject;

// `_reference` is left out: a documentation profile, never deployed, whose id the studio refuses
// (a leading `_` is kept for the studio's own tabs).
describe.each(["tourism", "statistiques", "reunion-eclairage"])("the round trip of %s", (id) => {
    let trip: Awaited<ReturnType<typeof roundTrip>>;

    it("opens every file, setting none aside", async () => {
        trip = await roundTrip(id);
        expect(trip.opened.setAside).toEqual([]);
    }, 120_000);

    it("writes every file back, JSON equal as a value, the rest byte for byte", () => {
        const differing: string[] = [];
        for (const rel of trip.files) {
            const source = path.join(PROFILES, id, rel);
            const written = path.join(OUT, id, rel);
            if (!fs.existsSync(written)) {
                differing.push(`${rel} (absent)`);
                continue;
            }
            if (rel === "profile.json") continue; // compared below: it gains its bundle name
            const same = rel.endsWith(".json")
                ? JSON.stringify(readJson(source)) === JSON.stringify(readJson(written))
                : Buffer.compare(fs.readFileSync(source), fs.readFileSync(written)) === 0;
            if (!same) differing.push(rel);
        }
        expect(differing).toEqual([]);
    });

    it("derives the very manifest the profile declares, and names its bundle", () => {
        const { bundleFile, ...written } = readJson(path.join(OUT, id, "profile.json"));
        const { bundleFile: _declared, ...source } = readJson(
            path.join(PROFILES, id, "profile.json")
        );
        expect(written).toEqual(source);
        expect(bundleFile).toBe(trip.profile.bundleFile);
    });

    it("compiles the bundle the deploy script assembles from the same files", () => {
        const read = (rel: string): JsonObject | undefined => {
            const abs = path.join(PROFILES, id, rel);
            return fs.existsSync(abs) ? readJson(abs) : undefined;
        };
        const expected = assembleBundle(
            readJson(path.join(PROFILES, id, "profile.json")),
            id,
            read
        );
        expect(readJson(path.join(OUT, id, trip.profile.bundleFile))).toEqual(expected);
    });

    it("passes validate:profiles once extracted", () => {
        const run = () =>
            execFileSync(
                process.execPath,
                [path.join(REPO, "scripts/validate-profiles.cjs"), "--root", OUT],
                { encoding: "utf-8" }
            );
        expect(run()).toContain(`✓ ${id}`);
    });
});
