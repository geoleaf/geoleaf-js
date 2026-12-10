/*!
 * @geoleaf-plugins/studio — the validation and export actions, end to end in the studio
 * © 2026 Mattieu Pottier — MIT License
 *
 * The actions the two tabs call: validation that a later edit makes stale, an archive handed to
 * the browser, and a publication to a server held in memory — written, stopped, refused on
 * another profile's folder, and cleaned up after a layer is removed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dialogs = vi.hoisted(() => ({
    confirm: vi.fn(async () => true),
    download: vi.fn(async () => undefined),
}));

vi.mock("@geoleaf/host-runtime", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@geoleaf/host-runtime")>()),
    confirmDialog: dialogs.confirm,
    downloadBlob: dialogs.download,
}));

import { createOutputActions, type OutputActions } from "../app/output-actions.js";
import { addLayer, removeLayer } from "../domain/commands/structure.js";
import { createEmptyDraft, createFile, type ProfileDraft } from "../domain/draft.js";
import { loadDescriptor } from "../services/descriptor.js";
import { createMemoryAssetStore } from "../services/persistence.js";

/** A server holding files under the profiles folder; `refuse` makes a PUT of that name fail. */
function memoryServer(refuse?: RegExp) {
    const files = new Map<string, Uint8Array>();
    const methods: string[] = [];
    const fetchStub = vi.fn(async (input: string, init: RequestInit = {}) => {
        const path = new URL(input).pathname.replace(/^\/profiles\/demo\//, "");
        const method = init.method ?? "GET";
        methods.push(`${method} ${path}`);
        if (method === "PUT") {
            if (refuse?.test(path)) return new Response(null, { status: 500 });
            const body = init.body as Blob;
            files.set(path, new Uint8Array(await body.arrayBuffer()));
            return new Response(null, { status: 201 });
        }
        if (method === "DELETE") {
            return new Response(null, { status: files.delete(path) ? 204 : 404 });
        }
        const bytes = files.get(path);
        if (!bytes) return new Response(null, { status: 404 });
        return new Response(method === "HEAD" ? null : new Uint8Array(bytes), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchStub);
    return { files, methods };
}

const demo = (): ProfileDraft => addLayer("sites").apply(createEmptyDraft("demo"));

function harness(start: ProfileDraft) {
    let draft = start;
    const said: string[] = [];
    const host = {
        draft: () => draft,
        bytes: createMemoryAssetStore(),
        descriptor: loadDescriptor,
        say: (message: string) => void said.push(message),
        redraw: vi.fn(),
        published: vi.fn(),
    };
    const actions: OutputActions = createOutputActions(host);
    return {
        actions,
        host,
        said,
        edit: (next: ProfileDraft) => void (draft = next),
    };
}

beforeEach(() => {
    dialogs.confirm.mockReset().mockResolvedValue(true);
    dialogs.download.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("validate", () => {
    it("judges the draft, and an edit makes the judgment stale", async () => {
        const { actions, said, edit } = harness(demo());
        expect(actions.validation().findings).toBeNull();
        await actions.validate();
        expect(actions.validation().findings).not.toBeNull();
        expect(actions.exportView().errors).toBe(0);
        expect(said.at(-1)).toContain("studio.validate.summary");
        edit(addLayer("roads").apply(demo()));
        expect(actions.validation().findings).toBeNull();
        expect(actions.exportView().errors).toBeNull();
    });

    it("counts the errors of a draft the schemas refuse", async () => {
        const broken = demo();
        const files = new Map(broken.files).set(
            "profile.json",
            createFile("profile.json", { id: "demo", label: 3 })
        );
        const { actions } = harness({ ...broken, files });
        await actions.validate();
        expect(actions.exportView().errors).toBeGreaterThan(0);
    });
});

describe("exportZip", () => {
    it("hands the archive to the browser under the profile's name", async () => {
        const { actions, said } = harness(demo());
        await actions.exportZip();
        expect(dialogs.download).toHaveBeenCalledTimes(1);
        const [blob, name] = dialogs.download.mock.calls[0] as unknown as [Blob, string];
        expect(name).toBe("demo.zip");
        expect(blob.type).toBe("application/zip");
        expect(said.at(-1)).toContain("studio.export.done");
    });

    it("does not export a draft with errors, and says how many", async () => {
        const broken = demo();
        const files = new Map(broken.files).set(
            "profile.json",
            createFile("profile.json", { id: "demo", label: 3 })
        );
        const { actions, said } = harness({ ...broken, files });
        await actions.exportZip();
        expect(dialogs.download).not.toHaveBeenCalled();
        expect(said.at(-1)).toContain("studio.export.blocked");
    });

    it("says the export failed when the browser refuses the file", async () => {
        dialogs.download.mockRejectedValue(new Error("refused"));
        const { actions, said } = harness(demo());
        await actions.exportZip();
        expect(said.at(-1)).toBe("studio.export.failed");
    });
});

describe("publish", () => {
    it("writes the profile, profile.json last, and tells the session", async () => {
        const server = memoryServer();
        const { actions, host, said } = harness(demo());
        expect(actions.exportView().canPublish).toBe(true);
        await actions.publish();
        const puts = server.methods.filter((m) => m.startsWith("PUT"));
        expect(puts.at(-1)).toBe("PUT profile.json");
        expect(server.files.has("profile.json")).toBe(true);
        expect(host.published).toHaveBeenCalledTimes(1);
        expect(actions.exportView().published?.every((l) => l.ok)).toBe(true);
        expect(actions.exportView().orphans).toEqual([]);
        expect(said.at(-1)).toContain("studio.publish.done");
        expect(said).toContain("studio.publish.started");
    });

    it("says where a long publication is, by quarters", async () => {
        memoryServer();
        let draft = demo();
        for (const id of ["a", "b", "c", "d"]) draft = addLayer(id).apply(draft);
        const { actions, said } = harness(draft);
        await actions.publish();
        const progress = said.filter((m) => m === "studio.publish.progress");
        expect(progress.length).toBe(3);
        expect(said.at(-1)).toContain("studio.publish.done");
    });

    it("stops at the first refused file, names it, and leaves profile.json unwritten", async () => {
        const server = memoryServer(/^profile-bundle\./);
        const { actions, host, said } = harness(demo());
        await actions.publish();
        expect(server.files.has("profile.json")).toBe(false);
        expect(host.published).not.toHaveBeenCalled();
        const lines = actions.exportView().published ?? [];
        expect(lines.at(-1)?.ok).toBe(false);
        expect(said.at(-1)).toContain("studio.publish.stopped");
    });

    it("refreshes the compressed copies before profile.json, and says so when its own copy is refused", async () => {
        const server = memoryServer(/^profile\.json\.gz$/);
        const old = new Uint8Array([1]);
        server.files.set("layers/sites/sites_config.json.gz", old);
        server.files.set("profile.json.gz", old);
        const { actions, said } = harness(demo());
        await actions.publish();
        const puts = server.methods.filter((m) => m.startsWith("PUT"));
        expect(puts.indexOf("PUT layers/sites/sites_config.json.gz")).toBeLessThan(
            puts.indexOf("PUT profile.json")
        );
        expect(puts.at(-1)).toBe("PUT profile.json.gz");
        expect(said.at(-1)).toContain("studio.publish.stoppedAfterProfile");
    });

    it("says the publication could not start when the server cannot be read, and writes nothing", async () => {
        const fetchStub = vi.fn(async (_input: string, init: RequestInit = {}) =>
            init.method === "PUT"
                ? new Response(null, { status: 201 })
                : new Response(null, { status: 500 })
        );
        vi.stubGlobal("fetch", fetchStub);
        const { actions, host, said } = harness(demo());
        await expect(actions.publish()).resolves.toBeUndefined();
        expect(fetchStub.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
        expect(host.published).not.toHaveBeenCalled();
        expect(said.at(-1)).toContain("studio.publish.planFailed");
    });

    it("drops the report of an earlier publication when the next one cannot start", async () => {
        memoryServer();
        const { actions } = harness(demo());
        await actions.publish();
        expect(actions.exportView().published).toBeDefined();
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response(null, { status: 500 }))
        );
        await actions.publish();
        // « Nothing was written » never sits above the files of the publication before.
        expect(actions.exportView().published).toBeUndefined();
        expect(actions.exportView().orphans).toBeUndefined();
    });

    it("asks before replacing another profile served in the folder, and writes nothing on no", async () => {
        const server = memoryServer();
        server.files.set("profile.json", new TextEncoder().encode('{"id":"other","label":"O"}'));
        dialogs.confirm.mockResolvedValue(false);
        const { actions, host } = harness(demo());
        await actions.publish();
        expect(dialogs.confirm).toHaveBeenCalledTimes(1);
        expect(server.methods.some((m) => m.startsWith("PUT"))).toBe(false);
        expect(host.published).not.toHaveBeenCalled();
    });

    it("lists what a removed layer left on the server, and removes it once confirmed", async () => {
        const server = memoryServer();
        const { actions, said, edit } = harness(demo());
        await actions.publish();
        const before = [...server.files.keys()].filter((p) => p.startsWith("layers/sites/"));
        expect(before.length).toBeGreaterThan(0);

        edit(removeLayer("sites").apply(demo()));
        await actions.publish();
        const orphans = actions.exportView().orphans ?? [];
        expect(orphans).toEqual(expect.arrayContaining(before));

        dialogs.confirm.mockResolvedValueOnce(false);
        await actions.removeOrphans();
        expect(server.methods.some((m) => m.startsWith("DELETE"))).toBe(false);

        await actions.removeOrphans();
        expect([...server.files.keys()].some((p) => p.startsWith("layers/sites/"))).toBe(false);
        expect(actions.exportView().orphans).toEqual([]);
        expect(said.at(-1)).toContain("studio.publish.cleaned");
    });

    it("forgets every outcome on reset", async () => {
        memoryServer();
        const { actions } = harness(demo());
        await actions.publish();
        actions.reset();
        const view = actions.exportView();
        expect(view.published).toBeUndefined();
        expect(view.orphans).toBeUndefined();
        expect(actions.validation().findings).toBeNull();
    });
});
