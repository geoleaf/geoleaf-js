/**
 * silent-list-host.test.ts — the list of a dropdown comes from a host the profile names: one that
 * never answers, or never stops sending, must not leave the field disabled for ever.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FieldConfig } from "../contract.js";
import { dropdownComponent } from "../types/dropdown.js";

const FIELD: FieldConfig = {
    id: "state",
    type: "dropdown",
    label: "State",
    fetchOptions: "https://lists.test/state.json",
};
const MIB = 1024 * 1024;
let sent = 0;

/** A list wrapped in `mebibytes` of spaces, which a JSON parser skips. */
function padded(mebibytes: number): Response {
    const list = new TextEncoder().encode('[{"value":"open","label":"Open"}]');
    const spaces = new Uint8Array(MIB).fill(32);
    let left = mebibytes;
    const body = new ReadableStream<Uint8Array>({
        pull(controller) {
            const chunk = left-- > 0 ? spaces : list;
            sent += chunk.byteLength;
            controller.enqueue(chunk);
            if (chunk === list) controller.close();
        },
    });
    return new Response(body);
}
/** Draws the field, lets `ms` pass, and says what it offers. */
async function after(ms: number): Promise<{ isDisabled: boolean; offered: string; error: string }> {
    const el = dropdownComponent.formRender?.("", FIELD, vi.fn(), { lang: "en" });
    await vi.advanceTimersByTimeAsync(ms);
    const select = el?.querySelector("select");
    return {
        isDisabled: select?.disabled ?? true,
        offered: [...(select?.options ?? [])].map((o) => o.value).join(),
        error: el?.querySelector(".gl-form-error")?.textContent ?? "",
    };
}

beforeEach(() => {
    vi.useFakeTimers();
    sent = 0;
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("a list whose host misbehaves", () => {
    it.each([
        ["never answers", () => new Promise(() => undefined)],
        [
            "stops in the middle",
            async () =>
                new Response(new ReadableStream({ pull: () => new Promise(() => undefined) })),
        ],
    ])("is given up when the host %s", async (_what, fetch) => {
        vi.stubGlobal("fetch", vi.fn(fetch));
        const field = await after(31_000);
        expect(field).toMatchObject({ isDisabled: false, offered: "" });
        expect(field.error).not.toBe("");
    });

    it("is given up over its ceiling, without reading it to the end", async () => {
        vi.stubGlobal("fetch", async () => padded(40));
        expect((await after(1000)).error).not.toBe("");
        expect(sent).toBeLessThan(8 * MIB);
    });

    it("witness: a large list under the ceiling is offered", async () => {
        vi.stubGlobal("fetch", async () => padded(4));
        expect(await after(1000)).toEqual({ isDisabled: false, offered: ",open", error: "" });
    });
});
