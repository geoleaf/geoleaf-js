// @vitest-environment happy-dom
/*!
 * @geoleaf/host-runtime — held and busy buttons: the plugins' copy equals the core's
 * © 2026 Mattieu Pottier — MIT License
 *
 * `ui/busy.ts` is a deliberate COPY of the core's `kernel/ui/button-hold.ts` (the core does not
 * import this library, and the plugins do not import the core). Both run here on the same
 * scenarios: the first one on which they differ reddens, so the copy cannot drift — a layer
 * toggle of the core and a save button of a plugin would otherwise keep the focus differently.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import * as plugins from "../ui/busy.js";

// The original is loaded by its absolute path, not by a static import: it lives outside this
// package's `rootDir`, and the suites' type-check (TTC) refuses a file it cannot own.
// ⚠️ Not by `new URL(…, import.meta.url).href` as `profile-urls.parity.test.ts` does: under
// happy-dom that URL is an http one (`http://localhost:3000/@fs/…`), which the module loader
// cannot open. Its PATH, without the dev server's `/@fs` prefix, is the file on disk.
type Hold = Pick<typeof plugins, "holdButton" | "setBusy">;
const CORE_HOLD = new URL(
    "../../../../core/src/kernel/ui/button-hold.ts",
    import.meta.url
).pathname.replace(/^\/@fs/, "");
const core = (await import(/* @vite-ignore */ CORE_HOLD)) as Hold;

afterEach(() => {
    document.body.innerHTML = "";
});

/** A focused button with a click listener of the page, in a form with a text field. */
function scene() {
    const form = document.createElement("form");
    const input = document.createElement("input");
    const button = document.createElement("button");
    button.type = "submit";
    form.append(input, button);
    document.body.appendChild(form);
    const clicked = vi.fn();
    button.addEventListener("click", clicked);
    const submitted = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener("submit", submitted);
    button.focus();
    return { button, clicked, submitted };
}

/** What a scenario observes, in a shape two implementations can be compared on. */
function run(impl: Hold) {
    const { button, clicked, submitted } = scene();
    const seen: unknown[] = [];
    const snap = (step: string) =>
        seen.push({
            step,
            focused: document.activeElement === button,
            disabled: button.disabled,
            ariaDisabled: button.getAttribute("aria-disabled"),
            ariaBusy: button.getAttribute("aria-busy"),
            clicks: clicked.mock.calls.length,
            submits: submitted.mock.calls.length,
        });

    impl.setBusy(button, true);
    button.click();
    snap("busy, clicked");
    impl.setBusy(button, false);
    button.click();
    snap("released, clicked");
    impl.holdButton(button, true);
    button.click();
    snap("held, clicked");
    impl.holdButton(button, false);
    impl.holdButton(button, false);
    button.click();
    snap("released twice, clicked");
    return seen;
}

describe("busy and held buttons — the focus stays, the activation does not", () => {
    for (const [name, impl] of [
        ["host-runtime", plugins],
        ["core", core],
    ] as const) {
        it(`${name}: a busy button keeps the focus and swallows its activations`, () => {
            expect(run(impl)).toEqual([
                {
                    step: "busy, clicked",
                    focused: true,
                    disabled: false,
                    ariaDisabled: "true",
                    ariaBusy: "true",
                    clicks: 0,
                    submits: 0,
                },
                {
                    step: "released, clicked",
                    focused: true,
                    disabled: false,
                    ariaDisabled: null,
                    ariaBusy: null,
                    clicks: 1,
                    submits: 1,
                },
                {
                    step: "held, clicked",
                    focused: true,
                    disabled: false,
                    ariaDisabled: "true",
                    ariaBusy: null,
                    clicks: 1,
                    submits: 1,
                },
                {
                    step: "released twice, clicked",
                    focused: true,
                    disabled: false,
                    ariaDisabled: null,
                    ariaBusy: null,
                    clicks: 2,
                    submits: 2,
                },
            ]);
        });
    }

    it("the two copies answer alike on every step", () => {
        expect(run(plugins)).toEqual(run(core));
    });
});
