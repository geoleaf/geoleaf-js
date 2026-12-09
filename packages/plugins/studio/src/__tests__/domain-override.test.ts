/*!
 * @geoleaf-plugins/studio — per-key switch and minimal write
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { setValue, switchOff } from "../domain/commands/override.js";
import { type DraftFile, type ProfileDraft, createFile } from "../domain/draft.js";
import { formatPointer, getAt, parsePointer, removeAt, setAt } from "../domain/json-pointer.js";
import type { JsonObject, JsonValue } from "../domain/json.js";
import { type DefaultLookup, keyState, materialize } from "../domain/materialize.js";
import { execute, redo, startSession, undo } from "../domain/session.js";
import { fromSnapshot, toSnapshot } from "../domain/snapshot.js";

// The test environment serves modules over http, so the repository is found from the working
// directory: the package's own when run alone, the root's when run by the workspace.
const PROFILES = ((): string => {
    for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
        if (fs.existsSync(path.join(dir, "profiles", "_reference")))
            return path.join(dir, "profiles");
        if (path.dirname(dir) === dir)
            throw new Error("profiles/ not found above the working directory");
    }
})();
const PATH = "config/core/ui.json";
const noDefault: DefaultLookup = () => undefined;

function draftOf(base: JsonObject): ProfileDraft {
    const file = createFile(PATH, base);
    return { id: "demo", files: new Map([[PATH, file]]), assets: new Map() };
}

function fileOf(draft: ProfileDraft): DraftFile {
    return draft.files.get(PATH) as DraftFile;
}

/** Every JSON file of a profile folder, by profile-relative path. */
function profileFiles(id: string): Map<string, JsonObject> {
    const root = path.join(PROFILES, id);
    const out = new Map<string, JsonObject>();
    const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const abs = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(abs);
            else if (entry.name.endsWith(".json")) {
                const value = JSON.parse(fs.readFileSync(abs, "utf8")) as JsonValue;
                if (value && typeof value === "object" && !Array.isArray(value)) {
                    out.set(path.relative(root, abs).split(path.sep).join("/"), value);
                }
            }
        }
    };
    walk(root);
    return out;
}

describe("JSON pointers", () => {
    it("escape and unescape `/` and `~`", () => {
        expect(formatPointer(["a/b", "c~d"])).toBe("/a~1b/c~0d");
        expect(parsePointer("/a~1b/c~0d")).toEqual(["a/b", "c~d"]);
        expect(parsePointer("")).toEqual([]);
        expect(parsePointer("no-slash")).toBeNull();
    });

    it.each(["/__proto__", "/a/constructor", "/prototype/x"])("refuse %s", (pointer) => {
        expect(parsePointer(pointer)).toBeNull();
    });

    it("write a copy, never the argument, and only at an existing array index", () => {
        const root = { a: { list: [1, 2] } };
        const out = setAt(root, ["a", "list", "1"], 9);
        expect(out).toEqual({ a: { list: [1, 9] } });
        expect(root).toEqual({ a: { list: [1, 2] } });
        expect(setAt(root, ["a", "list", "5"], 9)).toBe(root);
        expect(setAt(root, ["a", "list", "0", "x"], 9)).toBe(root);
    });

    it("remove a key with the containers it leaves empty, and only those", () => {
        const root = { keep: {}, a: { b: { c: 1 } }, d: 2 };
        expect(removeAt(root, ["a", "b", "c"])).toEqual({ keep: {}, d: 2 });
        expect(removeAt(root, ["missing"])).toBe(root);
        expect(getAt(root, ["a", "b", "c"])).toBe(1);
    });
});

describe("opening then writing without a gesture", () => {
    it.each(["_reference", "tourism"])("gives back every file of %s byte for byte", (id) => {
        const files = profileFiles(id);
        expect(files.size).toBeGreaterThan(3);
        // The harshest lookup: every key the file holds is "at its default". The file must
        // still come back whole — only a value the USER set is weighed against a default.
        const everythingDefault: DefaultLookup = () => ({ value: null });
        for (const [rel, content] of files) {
            const out = materialize(createFile(rel, content), everythingDefault);
            expect(JSON.stringify(out, null, 2)).toBe(JSON.stringify(content, null, 2));
        }
    });
});

describe("switching a key on and off", () => {
    const atDefault: DefaultLookup = (p) => (p === "/ui/theme" ? { value: "auto" } : undefined);

    it("switched on at its default, writes nothing", () => {
        const draft = setValue(PATH, "/ui/theme", "auto").apply(draftOf({}));
        expect(materialize(fileOf(draft), atDefault)).toEqual({});
        expect(keyState(fileOf(draft), "/ui/theme")).toEqual({
            on: true,
            value: "auto",
            touched: true,
        });
    });

    it("switched on with another value, writes it", () => {
        const draft = setValue(PATH, "/ui/theme", "dark").apply(draftOf({}));
        expect(materialize(fileOf(draft), atDefault)).toEqual({ ui: { theme: "dark" } });
    });

    it("switched off, removes the key the file had and the container it empties", () => {
        const draft = switchOff(PATH, "/ui/theme").apply(draftOf({ ui: { theme: "dark" } }));
        expect(materialize(fileOf(draft), noDefault)).toEqual({});
        expect(keyState(fileOf(draft), "/ui/theme")).toEqual({
            on: false,
            value: undefined,
            touched: true,
        });
    });

    it("switched off then on again, writes the new value", () => {
        let draft = draftOf({ ui: { theme: "dark", lang: "fr" } });
        draft = switchOff(PATH, "/ui").apply(draft);
        draft = setValue(PATH, "/ui/theme", "light").apply(draft);
        expect(materialize(fileOf(draft), noDefault)).toEqual({ ui: { theme: "light" } });
    });

    it("keeps the keys the studio does not know", () => {
        const draft = setValue(PATH, "/ui/theme", "dark").apply(draftOf({ x_custom: { a: 1 } }));
        expect(materialize(fileOf(draft), noDefault)).toEqual({
            x_custom: { a: 1 },
            ui: { theme: "dark" },
        });
    });

    it("reads a key inside a collection set as a whole", () => {
        const draft = setValue(PATH, "/list", [{ id: "a" }]).apply(draftOf({}));
        expect(keyState(fileOf(draft), "/list/0/id")).toMatchObject({ on: true, value: "a" });
    });

    it("changes nothing when the value is already held or the key already off", () => {
        const once = setValue(PATH, "/ui/theme", "dark").apply(draftOf({}));
        expect(setValue(PATH, "/ui/theme", "dark").apply(once)).toBe(once);
        const off = switchOff(PATH, "/ui").apply(draftOf({}));
        expect(switchOff(PATH, "/ui").apply(off)).toBe(off);
    });

    it("undoes and redoes through the session", () => {
        let session = startSession(draftOf({ ui: { theme: "dark" } }));
        session = execute(session, setValue(PATH, "/ui/theme", "light"));
        session = execute(session, switchOff(PATH, "/ui/theme"));
        expect(materialize(fileOf(session.draft), noDefault)).toEqual({});
        session = undo(session)!.session;
        expect(materialize(fileOf(session.draft), noDefault)).toEqual({ ui: { theme: "light" } });
        session = undo(session)!.session;
        expect(materialize(fileOf(session.draft), noDefault)).toEqual({ ui: { theme: "dark" } });
        session = redo(session)!.session;
        expect(materialize(fileOf(session.draft), noDefault)).toEqual({ ui: { theme: "light" } });
    });
});

describe("an unsafe pointer", () => {
    it.each(["/__proto__/polluted", "/constructor/prototype/x", ""])(
        "is refused before a command exists: %s",
        (pointer) => {
            expect(() => setValue(PATH, pointer, true)).toThrow(/Unsafe or empty/);
            expect(() => switchOff(PATH, pointer)).toThrow(/Unsafe or empty/);
        }
    );

    it("read back from the store, rejects the whole snapshot", () => {
        const snapshot = toSnapshot(draftOf({}));
        const tampered = JSON.parse(JSON.stringify(snapshot)) as {
            files: { overrides: unknown[]; removed: unknown[] }[];
        };
        tampered.files[0]!.overrides = [["/__proto__/polluted", true]];
        expect(fromSnapshot(tampered)).toBeNull();
        tampered.files[0]!.overrides = [];
        tampered.files[0]!.removed = ["/constructor"];
        expect(fromSnapshot(tampered)).toBeNull();
        expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
    });

    it("round-trips the keys switched off", () => {
        const draft = switchOff(PATH, "/ui/theme").apply(draftOf({ ui: { theme: "dark" } }));
        const back = fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(draft))));
        expect([...(back!.files.get(PATH) as DraftFile).removed]).toEqual(["/ui/theme"]);
    });
});
