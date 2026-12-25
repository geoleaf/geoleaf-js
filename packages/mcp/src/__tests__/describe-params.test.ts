import { describe, expect, it } from "vitest";

import type { Param } from "@geoleaf/profile-kit";

import {
    MAX_KEYS,
    describe as describeFile,
    describeParamsTool,
} from "../tools/describe-params.js";
import { contextOn } from "./helpers.js";

const ctx = contextOn("/");
const param = (key: string, status = "used"): Param => ({
    key,
    type: "string",
    widget: "text",
    help: "",
    status,
});

describe("describe_params", () => {
    it.each(["constructor", "__proto__", "toString"])(
        "answers unknown-module for %s, a name every object inherits",
        async (module) => {
            const out = await describeParamsTool.run({ module }, ctx);
            expect(out).toMatchObject({ ok: false, code: "unknown-module" });
        }
    );

    it("lists the files and the modules without arguments", async () => {
        const out = await describeParamsTool.run({}, ctx);
        expect(out).toMatchObject({
            ok: true,
            data: { files: { layer: "layers/<id>/<id>_config.json" } },
        });
        expect(out.ok && JSON.stringify(out.data)).toContain('"legend"');
    });

    it("answers a long file by its groups, then one group by its keys", async () => {
        const all = await describeParamsTool.run({ file: "layer" }, ctx);
        expect(all).toMatchObject({
            ok: true,
            data: { groups: expect.arrayContaining([expect.objectContaining({ prefix: "data" })]) },
        });
        const group = await describeParamsTool.run(
            { file: "layer", prefix: "data.vectorTiles" },
            ctx
        );
        expect(group).toMatchObject({
            ok: true,
            data: {
                keys: expect.arrayContaining([
                    expect.objectContaining({ key: "data.vectorTiles.layerName" }),
                ]),
            },
        });
    });

    it("describes a module's file, and refuses an unknown module", async () => {
        expect(await describeParamsTool.run({ module: "legend" }, ctx)).toMatchObject({
            ok: true,
            data: { file: "config/plugins/legend.json" },
        });
        expect(await describeParamsTool.run({ module: "nope" }, ctx)).toMatchObject({
            ok: false,
            code: "unknown-module",
        });
    });
});

describe("describe", () => {
    it("keeps only the keys the code reads", () => {
        expect(describeFile([param("a"), param("b", "orphan"), param("c", "partial")], "")).toEqual(
            {
                keys: [
                    { key: "a", type: "string", help: "" },
                    { key: "c", type: "string", help: "" },
                ],
            }
        );
    });

    it("folds beyond its ceiling: lone keys stay keys, the others become groups", () => {
        const many = [param("x"), ...Array.from({ length: MAX_KEYS }, (_, i) => param(`g.k${i}`))];
        expect(describeFile(many, "")).toMatchObject({
            keys: [{ key: "x" }],
            groups: [{ prefix: "g", keys: MAX_KEYS }],
        });
    });
});
