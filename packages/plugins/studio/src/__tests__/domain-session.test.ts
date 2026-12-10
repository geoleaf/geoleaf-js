// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — history, modifications, tabs and snapshots
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import { addLayer, addModule, removeLayer } from "../domain/commands/structure.js";
import { createEmptyDraft, createFile } from "../domain/draft.js";
import { execute, modifiedPaths, redo, startSession, undo } from "../domain/session.js";
import { fromSnapshot, toSnapshot } from "../domain/snapshot.js";
import { ADD_TAB, OVERVIEW_TAB, childrenOf, normalizeRoute } from "../domain/tree.js";

const empty = createEmptyDraft("demo");
/** The depth of the history, as promised to the user — written here, not read from the module. */
const HISTORY_LIMIT = 100;
/** The format version a draft is stored under, read off a stored draft. */
const SNAPSHOT_VERSION = toSnapshot(empty).version;

describe("session — undo and redo", () => {
    it("undoes and redoes a command, returning the command for the announcement", () => {
        const s1 = execute(startSession(empty), addLayer("sites"));
        const undone = undo(s1);
        expect(undone?.session.draft).toBe(empty);
        expect(undone?.command.labelParams).toEqual({ id: "sites" });
        const redone = redo(undone!.session);
        expect(redone?.session.draft).toBe(s1.draft);
        expect(redo(redone!.session)).toBeNull();
    });

    it("has nothing to undo on a fresh session", () => {
        expect(undo(startSession(empty))).toBeNull();
        expect(redo(startSession(empty))).toBeNull();
    });

    it("drops the redo branch on a new command", () => {
        const s1 = execute(startSession(empty), addLayer("a"));
        const back = undo(s1)!.session;
        const s2 = execute(back, addLayer("b"));
        expect(s2.future).toEqual([]);
        expect(redo(s2)).toBeNull();
    });

    it("records no step for a command that changes nothing", () => {
        const s1 = execute(startSession(empty), addLayer("a"));
        expect(execute(s1, addLayer("a"))).toBe(s1);
        expect(execute(s1, removeLayer("nope"))).toBe(s1);
    });

    it(`forgets the oldest step beyond ${HISTORY_LIMIT}`, () => {
        let session = startSession(empty);
        for (let i = 0; i <= HISTORY_LIMIT; i += 1) session = execute(session, addLayer(`l${i}`));
        expect(session.past).toHaveLength(HISTORY_LIMIT);
        expect(session.past[0]?.command.labelParams).toEqual({ id: "l1" });
    });
});

describe("session — what is modified", () => {
    it("is nothing on a fresh session, and the added, removed or changed paths after", () => {
        let session = startSession(addLayer("old").apply(empty));
        expect(modifiedPaths(session).size).toBe(0);
        session = execute(session, addLayer("new"));
        session = execute(session, removeLayer("old"));
        expect([...modifiedPaths(session)].sort()).toEqual([
            "config/core/layers.json",
            "layers/new/new_config.json",
            "layers/new/styles/default.json",
            "layers/old/old_config.json",
            "layers/old/styles/default.json",
        ]);
    });

    it("is nothing again once every command is undone", () => {
        const s = execute(startSession(empty), addModule("table"));
        expect(modifiedPaths(undo(s)!.session).size).toBe(0);
    });
});

describe("tree — the tabs mirror the files", () => {
    it("lists the top level, the core files, and the growing lists with their + tab", () => {
        const draft = addModule("table").apply(addLayer("sites").apply(empty));
        expect(childrenOf(draft, []).map((t) => t.id)).toEqual([
            "profile",
            "core",
            "plugins",
            "layers",
            "icons",
            "_validation",
            "_export",
        ]);
        expect(childrenOf(draft, ["core"]).map((t) => t.id)).toEqual([
            "basemaps",
            "features",
            "layers",
            "themes",
            "ui",
        ]);
        expect(childrenOf(draft, ["plugins"]).map((t) => t.id)).toEqual(["table", ADD_TAB]);
        expect(childrenOf(draft, ["layers"]).map((t) => t.id)).toEqual([
            OVERVIEW_TAB,
            "sites",
            ADD_TAB,
        ]);
        expect(childrenOf(draft, ["layers", "sites"]).map((t) => t.id)).toEqual([
            "config",
            "data",
            "styles",
        ]);
    });

    it("lists the styles of a layer, and nothing under a missing layer or a leaf", () => {
        const style = createFile("layers/sites/styles/default.json", {});
        const base = addLayer("sites").apply(empty);
        const draft = {
            id: base.id,
            files: new Map([...base.files, [style.path, style]]),
            assets: new Map(),
        };
        expect(childrenOf(draft, ["layers", "sites", "styles"]).map((t) => t.id)).toEqual([
            OVERVIEW_TAB,
            "default",
            ADD_TAB,
        ]);
        expect(childrenOf(draft, ["layers", "gone"])).toEqual([]);
        expect(childrenOf(draft, ["layers", "sites", "config"])).toEqual([]);
        expect(childrenOf(draft, ["profile"])).toEqual([]);
    });

    it("completes a route, and repairs one whose layer is gone", () => {
        const draft = addLayer("sites").apply(empty);
        expect(normalizeRoute(draft, [])).toEqual(["profile"]);
        expect(normalizeRoute(draft, ["layers", "sites"])).toEqual(["layers", "sites", "config"]);
        expect(normalizeRoute(empty, ["layers", "sites", "styles"])).toEqual([
            "layers",
            OVERVIEW_TAB,
        ]);
        expect(normalizeRoute(draft, ["nowhere"])).toEqual(["profile"]);
    });
});

describe("snapshot — what is stored and read back", () => {
    const draft = addModule("table").apply(addLayer("sites").apply(empty));

    it("round-trips a draft", () => {
        const back = fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(draft))));
        expect(back?.id).toBe("demo");
        expect([...back!.files.keys()]).toEqual([...draft.files.keys()]);
        expect(back!.files.get("layers/sites/sites_config.json")?.base).toEqual(
            draft.files.get("layers/sites/sites_config.json")?.base
        );
    });

    it("round-trips the overrides", () => {
        const file = {
            ...createFile("config/plugins/table.json", {}),
            overrides: new Map([["/a", 1]]),
        };
        const withOverride = { id: "demo", files: new Map([[file.path, file]]), assets: new Map() };
        const back = fromSnapshot(toSnapshot(withOverride));
        expect([...back!.files.get(file.path)!.overrides]).toEqual([["/a", 1]]);
    });

    it.each([
        ["another version", { ...toSnapshot(draft), version: SNAPSHOT_VERSION + 1 }],
        ["a bad id", { ...toSnapshot(draft), id: "../x" }],
        ["no file list", { version: SNAPSHOT_VERSION, id: "demo" }],
        [
            "a traversing path",
            {
                version: SNAPSHOT_VERSION,
                id: "demo",
                files: [{ path: "../x", base: {}, overrides: [] }],
            },
        ],
        [
            "a duplicated path",
            {
                version: SNAPSHOT_VERSION,
                id: "demo",
                files: [
                    { path: "a.json", base: {}, overrides: [] },
                    { path: "a.json", base: {}, overrides: [] },
                ],
            },
        ],
        [
            "a base that is not an object",
            {
                version: SNAPSHOT_VERSION,
                id: "demo",
                files: [{ path: "a.json", base: [], overrides: [] }],
            },
        ],
        [
            "a malformed override",
            {
                version: SNAPSHOT_VERSION,
                id: "demo",
                files: [{ path: "a.json", base: {}, overrides: [["/a"]] }],
            },
        ],
        [
            "a file that is not an object",
            { version: SNAPSHOT_VERSION, id: "demo", files: ["a.json"] },
        ],
        ["nothing", null],
    ])("refuses %s, whole", (_name, stored) => {
        expect(fromSnapshot(stored)).toBeNull();
    });

    it("drops a polluting key from a stored base", () => {
        const stored = JSON.parse(
            `{"version":${SNAPSHOT_VERSION},"id":"demo","files":[{"path":"a.json","base":{"__proto__":{"polluted":1},"k":1},"overrides":[]}]}`
        ) as unknown;
        const back = fromSnapshot(stored);
        expect(back?.files.get("a.json")?.base).toEqual({ k: 1 });
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });
});
