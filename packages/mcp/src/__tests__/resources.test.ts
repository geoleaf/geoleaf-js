import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DOCUMENTS, sectionsOf } from "../resources.js";
import { createServerFactory } from "../server.js";
import { contextOn, tempRoot } from "./helpers.js";

/** A guide long enough to be served by section. */
const LONG_GUIDE = [
    "Read me first.",
    "## Carte et fond",
    "x".repeat(40_000),
    "```md",
    "## not a heading, inside code",
    "```",
    "## Couches",
    "y".repeat(40_000),
    "## Couches",
    "the same title again",
].join("\n");

let dir: string;
let cleanup: () => Promise<void>;
const closers: Array<() => Promise<void>> = [];

beforeEach(async () => {
    ({ root: dir, cleanup } = await tempRoot());
});
afterEach(async () => {
    for (const close of closers.splice(0)) await close();
    await cleanup();
});

async function documents(files: Record<string, string>): Promise<string> {
    const resources = join(dir, "resources");
    await mkdir(resources, { recursive: true });
    for (const [name, text] of Object.entries(files)) await writeFile(join(resources, name), text);
    return resources;
}

async function connect(resources: string): Promise<Client> {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const handle = serveStdio(
        createServerFactory({ name: "t", version: "0" }, [], contextOn(dir), resources),
        { transport: serverSide }
    );
    const client = new Client({ name: "test", version: "0" });
    await client.connect(clientSide);
    closers.push(
        () => client.close(),
        () => handle.close()
    );
    return client;
}

const fileOf = (name: string): string => DOCUMENTS.find((d) => d.name === name)?.file ?? "";

describe("sectionsOf", () => {
    it("splits at level-2 headings, not inside code, with unique ascii ids", () => {
        const sections = sectionsOf(LONG_GUIDE);
        expect(sections.map((s) => s.id)).toEqual([
            "intro",
            "carte-et-fond",
            "couches",
            "couches-2",
        ]);
        expect(sections[1]?.text).toContain("## not a heading, inside code");
    });
});

describe("resources", () => {
    it("says, of the sources guide, that connecting an MCP server is the user's decision", () => {
        const sources = DOCUMENTS.find((d) => d.name === "sources")?.description ?? "";
        expect(sources).toMatch(/only the user decides to connect/);
        expect(sources).toMatch(/not tried by GeoLeaf/);
        expect(sources).not.toMatch(/to plug in\b/);
    });

    it("lists one resource per document and one template per document", async () => {
        const client = await connect(await documents({}));
        const { resources } = await client.listResources();
        const documentsOnly = resources.filter(
            (r) => !r.uri.slice("geoleaf://".length).includes("/")
        );
        expect(documentsOnly.map((r) => r.uri)).toEqual(
            DOCUMENTS.map((d) => `geoleaf://${d.name}`)
        );
        const { resourceTemplates } = await client.listResourceTemplates();
        expect(resourceTemplates.map((t) => t.uriTemplate)).toEqual(
            DOCUMENTS.map((d) => `geoleaf://${d.name}/{section}`)
        );
    });

    it("serves a short document whole, a long one as an index, and each section alone", async () => {
        const client = await connect(
            await documents({ [fileOf("rules")]: "# Rules\nShort.", [fileOf("guide")]: LONG_GUIDE })
        );
        const rules = await client.readResource({ uri: "geoleaf://rules" });
        expect(rules.contents[0]).toMatchObject({
            text: "# Rules\nShort.",
            mimeType: "text/markdown",
        });
        const index = await client.readResource({ uri: "geoleaf://guide" });
        const text = String((index.contents[0] as { text: string }).text);
        expect(text).toContain("`geoleaf://guide/couches-2`");
        expect(text).not.toContain("x".repeat(100));
        const section = await client.readResource({ uri: "geoleaf://guide/couches-2" });
        expect((section.contents[0] as { text: string }).text).toBe(
            "## Couches\nthe same title again"
        );
    });

    it("answers not found for an unknown section and for a document missing from the build", async () => {
        const client = await connect(await documents({ [fileOf("guide")]: LONG_GUIDE }));
        await expect(client.readResource({ uri: "geoleaf://guide/nowhere" })).rejects.toThrow(
            /nowhere/
        );
        await expect(client.readResource({ uri: "geoleaf://schema" })).rejects.toThrow(
            /not in this build/
        );
    });
});
