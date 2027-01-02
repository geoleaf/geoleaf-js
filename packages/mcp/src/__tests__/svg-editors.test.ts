/*!
 * @geoleaf/mcp — the files the editors people draw icons with write
 * © 2026 Mattieu Pottier — MIT License
 */
/**
 * A list of what is allowed is only worth what it lets through: a real export carries a document
 * type, metadata, attributes of the editor's own. One file per editor, in the shape that editor
 * writes it, and every sprite the repository ships.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { activeSvgFile } from "../profile/svg-check.js";
import { EDITOR_EXPORTS } from "./svg-editor-exports.js";

const PROFILES = fileURLToPath(new URL("../../../../profiles/", import.meta.url));

const sprites = readdirSync(PROFILES).flatMap((profile) => {
    const icons = join(PROFILES, profile, "icons");
    if (!existsSync(icons)) return [];
    return readdirSync(icons)
        .filter((name) => name.endsWith(".svg"))
        .map((name) => join(icons, name));
});

describe("a drawing as its editor wrote it", () => {
    it("holds a set worth reading", () => {
        expect(EDITOR_EXPORTS.length).toBeGreaterThanOrEqual(10);
        expect(sprites.length).toBeGreaterThanOrEqual(6);
    });

    it.each(EDITOR_EXPORTS)("passes: %s", (_, text) => {
        expect(activeSvgFile(Buffer.from(text))).toBeNull();
    });

    it.each(EDITOR_EXPORTS)("is refused with a script inside: %s", (_, text) => {
        const hostile = text.replace(/<\/svg>\s*$/, "<script>alert(1)</script></svg>");
        expect(hostile).not.toBe(text);
        expect(activeSvgFile(Buffer.from(hostile))).toBe("a script");
    });

    it.each(sprites)("passes: %s", (path) => {
        expect(activeSvgFile(readFileSync(path))).toBeNull();
    });
});
