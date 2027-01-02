// @vitest-environment node
/*!
 * @geoleaf/profile-kit — files named like a member every object inherits
 * © 2026 Mattieu Pottier — MIT License
 *
 * A profile's file name is its author's: a plugin block named `constructor` is a module the kit
 * does not know, like any other unknown name, never a member of `Object.prototype`.
 */
import { describe, expect, it } from "vitest";

import {
    compileProfile,
    draftFromFiles,
    entryFor,
    loadDescriptor,
    loadValidators,
    mediaTypeOf,
    sortEntries,
} from "../index.js";

const INHERITED = ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"];
const bytesOf = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

async function compiledWith(module: string): Promise<string> {
    const { json } = sortEntries([
        { path: "profile.json", bytes: bytesOf({ id: "demo" }) },
        { path: `config/plugins/${module}.json`, bytes: bytesOf({ a: 1 }) },
    ]);
    const result = await compileProfile(draftFromFiles("demo", json, []), {
        descriptor: await loadDescriptor(),
        validators: await loadValidators(),
        digest: () => Promise.resolve("0".repeat(64)),
    });
    return result.kind;
}

describe("a file named like an inherited member", () => {
    it("is a module the descriptor does not know", async () => {
        const descriptor = await loadDescriptor();
        expect(entryFor(descriptor, "config/plugins/measure.json")).not.toBeNull();
        for (const name of ["unknown-module", ...INHERITED])
            expect(entryFor(descriptor, `config/plugins/${name}.json`), name).toBeNull();
    });

    it("compiles as any unknown module does", async () => {
        const unknown = await compiledWith("unknown-module");
        for (const name of INHERITED) expect(await compiledWith(name), name).toBe(unknown);
    });

    it("has no media type of its own", () => {
        expect(mediaTypeOf("icons/sprite.svg")).toBe("image/svg+xml");
        for (const name of INHERITED)
            expect(mediaTypeOf(`x.${name}`), name).toBe("application/octet-stream");
    });
});
