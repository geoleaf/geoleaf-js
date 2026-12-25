/*!
 * @geoleaf/mcp — the documents the server serves
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Four documents, read where the build copied them (`dist/resources/`) and never written there by
 * hand: the configuration guide and the profile schema reference of this GeoLeaf version, and the
 * cartographic rules and the sources guide of this package.
 *
 * A document short enough to read whole is served whole at `geoleaf://<name>`. A longer one — the
 * configuration guide does not fit a model's context — is served there as an index of its
 * sections, and each section at `geoleaf://<name>/<section>`.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
    type McpServer,
    ResourceNotFoundError,
    ResourceTemplate,
} from "@modelcontextprotocol/server";

/** One document the server serves. */
interface DocumentDef {
    /** Its name in the address. */
    readonly name: string;
    /** Its file in the resources folder. */
    readonly file: string;
    readonly title: string;
    /** What it holds and when to read it — read by the model. */
    readonly description: string;
}

/** The documents, in the order a client lists them. The build copies each `file`. */
export const DOCUMENTS: readonly DocumentDef[] = [
    {
        name: "rules",
        file: "CARTOGRAPHIC_RULES.md",
        title: "Cartographic rules",
        description:
            "Which map for which data: rates as choropleths, counts as proportional symbols, class methods, palettes. Read before set_style.",
    },
    {
        name: "sources",
        file: "SOURCES_GUIDE.md",
        title: "Sources guide",
        description:
            "Where to find data: direct endpoints with their licence and attribution, and MCP servers, recommended (tried, dated), official or listed. An MCP server is third-party software that only the user decides to connect; official and listed ones were not tried by GeoLeaf. recommend_sources filters it by theme and extent.",
    },
    {
        name: "guide",
        file: "GEOLEAF-JS_GUIDE_CONFIGURATIONS_COMPLET.md",
        title: "GeoLeaf configuration guide",
        description:
            "Every parameter an integrator sets, file by file and module by module. Served as an index: read one section at a time.",
    },
    {
        name: "schema",
        file: "PROFILE_SCHEMA_REFERENCE.md",
        title: "Profile schema reference",
        description:
            "The JSON schema of each profile file, key by key, as validate_profile checks it.",
    },
];

/** Beyond this many characters, a document is served as an index of its sections. */
const WHOLE_CHARS = 64 * 1024;

/** One section of a Markdown document, by its level-2 heading. */
export interface Section {
    /** A slug of the heading, unique in the document. */
    readonly id: string;
    readonly title: string;
    readonly text: string;
}

function slug(title: string, taken: Set<string>): string {
    const base =
        title
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 60) || "section";
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return id;
}

/**
 * Splits a Markdown document at its level-2 headings. A heading inside fenced code is not split
 * on. The text before the first heading is the section `intro`.
 *
 * @param markdown - The document.
 * @returns Its sections, in order.
 * @example
 * sectionsOf("Intro\n## Map\nText"); // [{ id: "intro", … }, { id: "map", title: "Map", … }]
 */
export function sectionsOf(markdown: string): Section[] {
    const sections: Section[] = [];
    const taken = new Set<string>(["intro"]);
    let title = "Introduction";
    let id = "intro";
    let lines: string[] = [];
    let isFenced = false;
    const close = (): void => {
        const text = lines.join("\n").trim();
        if (text !== "") sections.push({ id, title, text });
    };
    for (const line of markdown.split("\n")) {
        if (line.startsWith("```")) isFenced = !isFenced;
        if (!isFenced && line.startsWith("## ")) {
            close();
            title = line.slice(3).trim();
            id = slug(title, taken);
            lines = [line];
        } else lines.push(line);
    }
    close();
    return sections;
}

/** A document, read once. */
interface Loaded {
    readonly text: string;
    readonly sections: readonly Section[];
}

function indexText(doc: DocumentDef, sections: readonly Section[]): string {
    const lines = sections.map(
        (s) =>
            `- \`geoleaf://${doc.name}/${s.id}\` — ${s.title} (${Math.ceil(s.text.length / 1024)} KB)`
    );
    return [
        `# ${doc.title}`,
        "",
        "This document is served by section. Read the one you need at its address:",
        "",
        ...lines,
    ].join("\n");
}

/**
 * Registers the documents on a server: one resource per document, one template per document for
 * its sections.
 *
 * @param server - The server being configured.
 * @param dir - The resources folder. A document missing from it is answered as not found.
 */
export function registerResources(server: McpServer, dir: string): void {
    const cache = new Map<string, Promise<Loaded>>();
    const load = (doc: DocumentDef, uri: string): Promise<Loaded> => {
        let loaded = cache.get(doc.name);
        if (loaded === undefined) {
            loaded = readFile(join(dir, doc.file), "utf8").then((text) => ({
                text,
                sections: sectionsOf(text),
            }));
            cache.set(doc.name, loaded);
        }
        return loaded.catch(() => {
            cache.delete(doc.name);
            throw new ResourceNotFoundError(uri, `${doc.file} is not in this build`);
        });
    };
    for (const doc of DOCUMENTS) {
        const meta = { title: doc.title, description: doc.description, mimeType: "text/markdown" };
        server.registerResource(doc.name, `geoleaf://${doc.name}`, meta, async (uri) => {
            const { text, sections } = await load(doc, uri.href);
            const body = text.length <= WHOLE_CHARS ? text : indexText(doc, sections);
            return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: body }] };
        });
        const template = new ResourceTemplate(`geoleaf://${doc.name}/{section}`, {
            // A document missing from the build lists no section: the other documents stay listed.
            list: async () => {
                const loaded = await load(doc, `geoleaf://${doc.name}`).catch(() => null);
                const sections = loaded?.sections ?? [];
                return {
                    resources: sections.map((s) => ({
                        name: `${doc.name}/${s.id}`,
                        uri: `geoleaf://${doc.name}/${s.id}`,
                        title: `${doc.title} — ${s.title}`,
                        mimeType: "text/markdown",
                    })),
                };
            },
            complete: {
                section: async (value) => {
                    const { sections } = await load(doc, `geoleaf://${doc.name}`);
                    return sections.map((s) => s.id).filter((id) => id.startsWith(value));
                },
            },
        });
        server.registerResource(`${doc.name}-section`, template, meta, async (uri, vars) => {
            const { sections } = await load(doc, uri.href);
            const wanted = Array.isArray(vars["section"]) ? vars["section"][0] : vars["section"];
            const section = sections.find((s) => s.id === wanted);
            if (section === undefined) {
                throw new ResourceNotFoundError(uri.href, `no section "${String(wanted)}"`);
            }
            return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: section.text }] };
        });
    }
}
