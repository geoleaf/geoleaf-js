/** The images of an answer: in order, bounded together, the cut said. */

import { describe, expect, it } from "vitest";

import { toCallResult } from "../server.js";
import { ok, type ToolImage } from "../tool.js";

/** The server's bounds, written out: a change there has to be meant here too. */
const MAX_IMAGES = 20;
const MAX_IMAGES_CHARS = 800_000;

const image = (length: number, letter = "A"): ToolImage => ({
    data: letter.repeat(length),
    mimeType: "image/jpeg",
});
const answer = (images: readonly ToolImage[]) =>
    toCallResult(ok({ n: 1 }, images)).content.slice(1);

describe("the images of an answer", () => {
    it("follow its text in the order the tool gave them", () => {
        expect(answer([image(4, "A"), image(4, "B")])).toEqual([
            { type: "image", data: "AAAA", mimeType: "image/jpeg" },
            { type: "image", data: "BBBB", mimeType: "image/jpeg" },
        ]);
        expect(answer([])).toEqual([]);
    });

    it("are cut in number and in weight, and the cut is said", () => {
        const many = answer(Array.from({ length: MAX_IMAGES + 3 }, () => image(4)));
        expect(many).toHaveLength(MAX_IMAGES + 1);
        expect(many.at(-1)).toMatchObject({
            type: "text",
            text: expect.stringMatching(/^3 images/),
        });
        const half = Math.ceil(MAX_IMAGES_CHARS / 2);
        const heavy = answer([image(half), image(half), image(half)]);
        expect(heavy.map((c) => c.type)).toEqual(["image", "image", "text"]);
    });

    it("keep the first one whatever it weighs: a capture alone is worth having", () => {
        expect(answer([image(MAX_IMAGES_CHARS + 4)])).toHaveLength(1);
    });
});
