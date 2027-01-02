/**
 * @security Where a direct write may go: the address is judged at each send, by the rule the
 * core applies to the writes it queues. Real core on the other side: only `fetch` is replaced.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sync } from "../../../../core/src/api/geoleaf.sync.js";
import { createPersistenceAdapter } from "../persistence/adapter-factory.js";
import { PersistenceError } from "../persistence/adapter-interface.js";
import type { EditorFeature, EditorPersistenceAdapter } from "../persistence/adapter-interface.js";
import type { EditorConfig } from "../types.js";

const HOST = "https://api.host.example";
const THIRD = "https://third.example";
const FEATURE: EditorFeature = {
    id: "7",
    geometry: { type: "Point", coordinates: [2, 48] },
    properties: { name: "private" },
};

let fetchMock: ReturnType<typeof vi.fn>;
let warn: ReturnType<typeof vi.fn>;

beforeEach(() => {
    warn = vi.fn();
    vi.stubGlobal("GeoLeaf", { Sync, Log: { warn }, Storage: { mayEdit: () => true } });
    fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    Sync.setWriteOrigins(null);
    vi.unstubAllGlobals();
});

type Persistence = NonNullable<EditorConfig["persistence"]>;

function adapterTo(baseUrl: string, persistence: Persistence = { mode: "online" }) {
    return createPersistenceAdapter({ api: { baseUrl }, persistence });
}

/** What the write is refused with. */
async function refusal(write: Promise<unknown>): Promise<PersistenceError> {
    const err = await write.then(
        () => null,
        (e: unknown) => e
    );
    expect(err).toBeInstanceOf(PersistenceError);
    return err as PersistenceError;
}

describe("@security a direct write outside the listed origins", () => {
    it.each<Persistence>([
        { mode: "online", dialect: "rest" },
        { mode: "online", dialect: "collection" },
        { mode: "auto", dialect: "rest" },
        { dialect: "collection" },
    ])("is refused and nothing leaves (%j)", async (persistence) => {
        Sync.setWriteOrigins([HOST]);
        const err = await refusal(adapterTo(THIRD, persistence).save(FEATURE, "L"));
        expect(err.kind).toBe("target-refused");
        expect(err.message).toBe("editor.error.writeTargetRefused");
        expect(fetchMock).not.toHaveBeenCalled();
        // The reason is for the integrator: in the console, with the origin.
        expect(warn.mock.calls.flat().join(" ")).toContain(THIRD);
    });

    it("holds for an update and a deletion too", async () => {
        Sync.setWriteOrigins([HOST]);
        const adapter = adapterTo(THIRD);
        expect((await refusal(adapter.update(FEATURE, "L"))).kind).toBe("target-refused");
        expect((await refusal(adapter.delete("7", "L"))).kind).toBe("target-refused");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("is judged at each send: a list set after the adapter was built counts", async () => {
        const adapter: EditorPersistenceAdapter = adapterTo(THIRD);
        await adapter.save(FEATURE, "L");
        expect(fetchMock).toHaveBeenCalledOnce();
        Sync.setWriteOrigins([HOST]);
        await refusal(adapter.save(FEATURE, "L"));
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("leaves a listed origin, and the page's own, as they were", async () => {
        Sync.setWriteOrigins([HOST]);
        await adapterTo(`${HOST}/v1/`).delete("7", "L");
        await adapterTo("").save(FEATURE, "L");
        await adapterTo("/api").save(FEATURE, "L");
        expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
            `${HOST}/v1/features/7?layerId=L`,
            "/features?layerId=L",
            "/api/features?layerId=L",
        ]);
    });
});

describe("@security a base address that would displace the path", () => {
    it.each([
        `${HOST}/admin/purge#`,
        `${HOST}/admin/purge?x=`,
        "ftp://api.host.example",
        "javascript:alert(1)",
    ])("refuses %s, with or without a list", async (baseUrl) => {
        for (const list of [null, [HOST]]) {
            Sync.setWriteOrigins(list);
            expect((await refusal(adapterTo(baseUrl).delete("7", "L"))).kind).toBe(
                "target-refused"
            );
        }
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe("without a list", () => {
    it("writes to another origin, and says so once", async () => {
        const other = "https://said-once.example";
        const adapter = adapterTo(other);
        await adapter.save(FEATURE, "L");
        await adapter.save(FEATURE, "L");
        expect(fetchMock).toHaveBeenCalledTimes(2);
        const said = warn.mock.calls.flat().filter((text: unknown) => String(text).includes(other));
        expect(said).toHaveLength(1);
        expect(String(said[0])).toContain("setWriteOrigins");
    });

    it("says nothing for the page's own origin, nor when a list is set", async () => {
        await adapterTo("/api").save(FEATURE, "L");
        Sync.setWriteOrigins(["https://listed.example"]);
        await adapterTo("https://listed.example").save(FEATURE, "L");
        expect(warn.mock.calls.flat().join(" ")).not.toContain("setWriteOrigins");
    });
});

it("@security a redirection is not followed: the capture would leave for the address it names", async () => {
    for (const dialect of ["rest", "collection"] as const) {
        await adapterTo(HOST, { mode: "online", dialect }).save(FEATURE, "L");
    }
    for (const [, init] of fetchMock.mock.calls) {
        expect((init as RequestInit).redirect).toBe("error");
    }
});
