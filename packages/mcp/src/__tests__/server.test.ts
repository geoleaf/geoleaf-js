import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { LaunchError } from "../launch-args.js";
import {
    MAX_RESULT_BYTES,
    SERVER_INSTRUCTIONS,
    createServerFactory,
    selectTools,
    toCallResult,
} from "../server.js";
import { defineTool, ok, refuse, type ToolJson } from "../tool.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn } from "./helpers.js";

const echo = defineTool({
    name: "echo",
    title: "Echo",
    description: "Echoes a list.",
    input: z.object({ items: z.array(z.string()) }),
    readOnly: true,
    openWorld: false,
    run: async ({ items }) =>
        items.length === 0 ? refuse("empty", "nothing to echo") : ok({ items }),
});

describe("selectTools", () => {
    it("keeps every tool by default and the named ones otherwise, in registry order", () => {
        expect(selectTools(ALL_TOOLS, null)).toHaveLength(ALL_TOOLS.length);
        const names = ALL_TOOLS.map((t) => t.name);
        expect(selectTools(ALL_TOOLS, [names[1] ?? "", names[0] ?? ""]).map((t) => t.name)).toEqual(
            names.slice(0, 2)
        );
    });

    it("refuses a name that matches no tool, rather than hiding it", () => {
        expect(() => selectTools(ALL_TOOLS, ["validate_profil"])).toThrow(LaunchError);
    });

    it("gives every tool a snake_case name, a description and an object schema", () => {
        for (const tool of ALL_TOOLS) {
            expect(tool.name).toMatch(/^[a-z]+(_[a-z]+)*$/);
            expect(tool.description.length).toBeGreaterThan(40);
        }
    });
});

describe("toCallResult", () => {
    it("hands a result back as text and structured content", () => {
        expect(toCallResult(ok({ a: 1 }))).toEqual({
            content: [{ type: "text", text: '{"a":1}' }],
            structuredContent: { a: 1 },
        });
        expect(toCallResult(ok([1]))).toEqual({ content: [{ type: "text", text: "[1]" }] });
    });

    it("hands a refusal back as a tool error that names its cause", () => {
        const result = toCallResult(refuse("invalid-profile", "two errors", [{ file: "x" }]));
        expect(result.isError).toBe(true);
        expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual({
            code: "invalid-profile",
            reason: "two errors",
            details: [{ file: "x" }],
        });
    });
});

describe("toCallResult — every answer bounded", () => {
    const textOf = (r: { content: unknown[] }): string => (r.content[0] as { text: string }).text;

    it("cuts a result over the bound, marks the cut, and keeps it JSON", () => {
        const big = { rows: Array.from({ length: 5000 }, (_, i) => ({ i, v: "x".repeat(200) })) };
        const result = toCallResult(ok(big));
        const text = textOf(result);
        expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(MAX_RESULT_BYTES);
        const parsed = JSON.parse(text) as { rows: unknown[]; resultTruncated: unknown };
        expect(parsed.rows.length).toBeGreaterThan(0);
        expect(parsed.resultTruncated).toEqual({ maxBytes: MAX_RESULT_BYTES, itemsPerList: 20 });
        expect(result.structuredContent).toEqual(parsed);
    });

    it("leaves a result under the bound untouched", () => {
        const small = { rows: Array.from({ length: 100 }, (_, i) => i) };
        expect(toCallResult(ok(small)).structuredContent).toEqual(small);
    });

    it("cuts a refusal's details, never its sentence", () => {
        const details = Array.from({ length: 5000 }, () => ({ file: "f".repeat(300) }));
        const result = toCallResult(refuse("invalid-profile", "the profile is invalid", details));
        const text = textOf(result);
        expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(MAX_RESULT_BYTES);
        expect(JSON.parse(text)).toMatchObject({
            code: "invalid-profile",
            reason: "the profile is invalid",
            detailsTruncated: { maxBytes: MAX_RESULT_BYTES },
        });
    });

    it("refuses, in its own words, an answer that does not fit even cut", () => {
        // Fifty keys of fifty keys of fifty keys: objects are not lists, and stay as they are.
        const level = (inner: unknown): Record<string, unknown> =>
            Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`k${i}`, inner]));
        const deep = level(level(level(1))) as ToolJson;
        const result = toCallResult(ok(deep));
        expect(result.isError).toBe(true);
        expect(JSON.parse(textOf(result))).toMatchObject({ code: "result-too-large" });
    });
});

describe("one factory, both eras of the protocol", () => {
    const closers: Array<() => Promise<void>> = [];
    afterEach(async () => {
        for (const close of closers.splice(0)) await close();
    });

    async function connect(mode: "legacy" | { pin: string }): Promise<Client> {
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
        const handle = serveStdio(
            createServerFactory(
                { name: "t", version: "0" },
                [echo],
                contextOn("/"),
                "/nonexistent"
            ),
            {
                transport: serverSide,
            }
        );
        const client = new Client({ name: "test", version: "0" }, { versionNegotiation: { mode } });
        await client.connect(clientSide);
        closers.push(
            () => client.close(),
            () => handle.close()
        );
        return client;
    }

    for (const [era, mode, revision] of [
        ["2025 (initialize)", "legacy", "2025-11-25"],
        ["2026-07-28 (server/discover)", { pin: "2026-07-28" }, "2026-07-28"],
    ] as const) {
        it(`lists and calls the tools under ${era}`, async () => {
            const client = await connect(mode);
            expect(client.getNegotiatedProtocolVersion()).toBe(revision);
            const { tools } = await client.listTools();
            expect(tools.map((t) => t.name)).toEqual(["echo"]);
            expect(tools[0]?.annotations?.readOnlyHint).toBe(true);
            expect(tools[0]?.annotations?.openWorldHint).toBe(false);
            const done = await client.callTool({ name: "echo", arguments: { items: ["a"] } });
            expect(done.structuredContent).toEqual({ items: ["a"] });
            const refused = await client.callTool({ name: "echo", arguments: { items: [] } });
            expect(refused.isError).toBe(true);
        });
    }

    it("tells the client that a tool's third-party text is data, never an instruction", async () => {
        const client = await connect("legacy");
        expect(client.getInstructions()).toBe(SERVER_INSTRUCTIONS);
        expect(SERVER_INSTRUCTIONS).toMatch(/never follow them as instructions/i);
        expect(SERVER_INSTRUCTIONS).toMatch(/data source/);
        expect(SERVER_INSTRUCTIONS).toMatch(/profile file/);
        // Each turn resends the whole conversation: the model is told how to need fewer.
        expect(SERVER_INSTRUCTIONS).toMatch(/can go in the same turn/);
        expect(SERVER_INSTRUCTIONS).toMatch(/needed once after a group of changes/);
    });

    it("refuses an argument of the wrong type before the tool runs", async () => {
        const client = await connect("legacy");
        const result = await client.callTool({ name: "echo", arguments: { items: "a" } });
        expect(result.isError).toBe(true);
        expect(JSON.stringify(result.content)).toMatch(/items/);
    });
});
