/*!
 * @geoleaf-plugins/studio — the "Open…" action, through its dialogs
 * © 2026 Mattieu Pottier — MIT License
 *
 * The choice of a source, the confirmation before a draft with changes is replaced, an archive
 * refused before any file is looked at, a served profile read, and the report of what was set
 * aside — clicked through the real dialog, with the file picker and the server stood in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
    confirm: vi.fn(async () => true),
    choose: vi.fn(async () => "ok"),
    served: vi.fn((): string[] => []),
    readServed: vi.fn(),
}));

vi.mock("@geoleaf/host-runtime", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@geoleaf/host-runtime")>()),
    confirmDialog: stubs.confirm,
    chooseDialog: stubs.choose,
}));

vi.mock("../adapters/served-profile.js", () => ({
    listServedProfiles: stubs.served,
    readServedProfile: stubs.readServed,
}));

import { writeZip } from "../adapters/zip.js";
import { openAction } from "../app/open-actions.js";
import { createEmptyDraft, type ProfileDraft } from "@geoleaf/profile-kit";
import { createMemoryAssetStore } from "../services/persistence.js";

const encode = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

/** The file the picker hands back; `null` cancels it. */
function pickerReturns(file: File | null): void {
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (
        this: HTMLInputElement
    ) {
        if (file === null) {
            this.dispatchEvent(new Event("cancel"));
            return;
        }
        Object.defineProperty(this, "files", { value: [file], configurable: true });
        this.dispatchEvent(new Event("change"));
    });
}

function zipFile(name: string, files: Record<string, Uint8Array>): File {
    return new File([writeZip(new Map(Object.entries(files)))], name, {
        type: "application/zip",
    });
}

function host(history = false) {
    const loaded: ProfileDraft[] = [];
    const said: string[] = [];
    return {
        loaded,
        said,
        hasHistory: () => history,
        load: (draft: ProfileDraft) => void loaded.push(draft),
        bytes: createMemoryAssetStore(),
        busy: vi.fn(),
        say: (message: string) => void said.push(message),
    };
}

/** Clicks the button of the open dialog whose text includes `text`, once the dialog is up. */
async function click(text: string): Promise<void> {
    await vi.waitFor(() => {
        const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
            b.textContent?.includes(text)
        );
        if (!button) throw new Error(`no button "${text}"`);
        button.click();
    });
}

/** Clicks the n-th served profile of the open dialog — the archive is the first choice. */
async function clickServed(n: number): Promise<void> {
    await vi.waitFor(() => {
        const choices = document.querySelectorAll<HTMLButtonElement>(
            ".gl-studio-open-dialog__choices button"
        );
        const button = choices[n + 1];
        if (!button) throw new Error(`no served profile #${n}`);
        button.click();
    });
}

beforeEach(() => {
    stubs.confirm.mockReset().mockResolvedValue(true);
    stubs.choose.mockReset().mockResolvedValue("ok");
    stubs.served.mockReset().mockReturnValue([]);
    stubs.readServed.mockReset();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("openAction — the source", () => {
    it("does nothing when the dialog is cancelled", async () => {
        const studio = host();
        const done = openAction(studio);
        await click("studio.open.cancel");
        await done;
        expect(studio.loaded).toEqual([]);
        expect(document.querySelector(".gl-studio-open-dialog")).toBeNull();
    });

    it("does nothing when the file picker is closed without a file", async () => {
        pickerReturns(null);
        const studio = host();
        const done = openAction(studio);
        await click("studio.open.zip");
        await done;
        expect(studio.loaded).toEqual([]);
        expect(studio.busy).not.toHaveBeenCalled();
    });

    it("offers each served profile, and opens the one chosen", async () => {
        stubs.served.mockReturnValue(["tourism", "demo"]);
        stubs.readServed.mockImplementation(async (id: string) => ({
            kind: "opened",
            draft: createEmptyDraft(id),
            setAside: [{ path: "profile-bundle.json", reason: "bundle" }],
        }));
        const studio = host();
        const done = openAction(studio);
        await clickServed(1);
        await done;
        expect(stubs.readServed).toHaveBeenCalledWith("demo", expect.anything());
        expect(studio.loaded.map((d) => d.id)).toEqual(["demo"]);
        // An expected leftover — the bundle, derived again on export — opens no dialog.
        expect(document.querySelector(".gl-studio-open-dialog__report")).toBeNull();
    });
});

describe("openAction — an archive", () => {
    it("opens a profile from its archive, named after the archive when it lacks an id", async () => {
        pickerReturns(
            zipFile("Mon Profil.zip", {
                "profile.json": encode({ label: "P" }),
                "notes.exe": new Uint8Array([1, 2]),
            })
        );
        const studio = host();
        const done = openAction(studio);
        await click("studio.open.zip");
        await vi.waitFor(() =>
            expect(document.querySelector(".gl-studio-open-dialog__report")).not.toBeNull()
        );
        expect(studio.loaded.map((d) => d.id)).toEqual(["mon-profil"]);
        expect(document.querySelector(".gl-studio-open-dialog__report")?.textContent).toContain(
            "notes.exe"
        );
        await click("studio.open.ok");
        await done;
        expect(studio.busy).toHaveBeenLastCalledWith(false);
    });

    it("refuses an archive that is not one, and says so in a dialog", async () => {
        pickerReturns(new File([new Uint8Array([1, 2, 3])], "x.zip"));
        const studio = host();
        const done = openAction(studio);
        await click("studio.open.zip");
        await done;
        expect(studio.loaded).toEqual([]);
        expect(stubs.choose).toHaveBeenCalledTimes(1);
        expect(studio.said.at(-1)).toMatch(/^studio\.open\./);
    });

    it("refuses an archive larger than a profile may be before reading it", async () => {
        const big = new File([], "big.zip");
        Object.defineProperty(big, "size", { value: Number.MAX_SAFE_INTEGER });
        pickerReturns(big);
        const studio = host();
        const done = openAction(studio);
        await click("studio.open.zip");
        await done;
        expect(studio.said.at(-1)).toBe("studio.open.zip.archive-too-large");
    });
});

describe("openAction — a draft with changes", () => {
    it("asks before replacing it, and keeps it on no", async () => {
        stubs.served.mockReturnValue(["demo"]);
        stubs.confirm.mockResolvedValue(false);
        const studio = host(true);
        const done = openAction(studio);
        await clickServed(0);
        await done;
        expect(stubs.confirm).toHaveBeenCalledTimes(1);
        expect(stubs.readServed).not.toHaveBeenCalled();
        expect(studio.loaded).toEqual([]);
    });

    it("reports a profile the server refuses, and a read that fails", async () => {
        stubs.served.mockReturnValue(["demo"]);
        stubs.readServed.mockResolvedValueOnce({ kind: "refused", reason: "noProfile" });
        const studio = host();
        let done = openAction(studio);
        await clickServed(0);
        await done;
        expect(studio.said.at(-1)).toBe("studio.open.noProfile");

        stubs.readServed.mockRejectedValueOnce(new Error("offline"));
        done = openAction(studio);
        await clickServed(0);
        await done;
        expect(studio.said.at(-1)).toBe("studio.open.failed");
        expect(studio.loaded).toEqual([]);
    });
});

describe("the open dialog", () => {
    it("gives up when the backdrop is clicked", async () => {
        const studio = host();
        const done = openAction(studio);
        await vi.waitFor(() => {
            const overlay = document.querySelector(".gl-studio-open-dialog")?.parentElement;
            if (!overlay) throw new Error("no dialog");
            overlay.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        });
        await done;
        expect(studio.loaded).toEqual([]);
    });
});
