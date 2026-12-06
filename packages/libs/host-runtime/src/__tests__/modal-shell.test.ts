// @vitest-environment happy-dom
//
// ⚠️ Mandatory here: this package defaults to the `node` environment, and
// the shell manipulates the DOM. Without this line the eight assertions fail
// on a missing `document` — i.e. for the wrong reason, worse than an honest red.

/**
 * Guard — the modal shell holds the accessibility contract the three copies shared.
 *
 * ## What was duplicated, and what was actually at stake
 *
 * The same eleven lines were written three times — twice inside one editor module, once in the
 * confirmation dialog. The duplicate-code gate passes on them: the clone sits under its
 * threshold, and each copy reads as ordinary DOM assembly.
 *
 * 🛑 **What repeats is not markup, it is a CONTRACT**: an ARIA role, `aria-modal`, a focus trap
 * that dismisses on Escape, focus landing inside the panel, and a teardown that deactivates the
 * trap *before* detaching the node. A fourth modal written by hand gets the markup right and
 * drops one of those five — silently, because nothing compares modals with each other.
 *
 * ⚠️ **The ordering assertion below is not decorative.** Extracting this shell nearly introduced
 * the bug it now guards: the first version attached the panel and activated the trap
 * immediately, leaving the caller to fill it afterwards. A trap activated on an empty panel
 * focuses nothing — it picks the first focusable element *at activation time*, and there was
 * none. Taking the content as a callback is what makes that unrepresentable.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { createModalShell } from "../ui/modal-shell.js";

afterEach(() => {
    document.body.innerHTML = "";
});

/** A panel with one button, so focus has somewhere to land. */
const withButton = (label = "ok") =>
    function fill(panel: HTMLElement): void {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        panel.appendChild(b);
    };

/** The name every modal must carry — these tests are about something else. */
const LABEL = "Test dialog";

describe("modal shell", () => {
    it("attaches an overlay carrying a panel, in the document", () => {
        const shell = createModalShell({ label: LABEL, fill: withButton() });
        expect(document.body.contains(shell.overlay)).toBe(true);
        expect(shell.overlay.contains(shell.panel)).toBe(true);
        expect(shell.overlay.className).toContain("gl-form-modal-overlay");
        expect(shell.panel.className).toContain("gl-form-modal-panel");
    });

    it("declares the accessibility contract: role and aria-modal", () => {
        const shell = createModalShell({ label: LABEL, fill: withButton() });
        expect(shell.panel.getAttribute("role")).toBe("dialog");
        expect(shell.panel.getAttribute("aria-modal")).toBe("true");
    });

    it("honours `alertdialog` when the modal interrupts rather than presents", () => {
        const shell = createModalShell({ label: LABEL, role: "alertdialog", fill: withButton() });
        expect(shell.panel.getAttribute("role")).toBe("alertdialog");
    });

    it("appends the caller's panel classes beside the base one", () => {
        const shell = createModalShell({
            label: LABEL,
            panelClass: "gl-x-thing",
            fill: withButton(),
        });
        expect(shell.panel.className).toBe("gl-form-modal-panel gl-x-thing");
    });

    it("FILLS BEFORE TRAPPING — focus lands on the caller's content, not nowhere", () => {
        // The bug this refactor nearly shipped: a trap activated on an empty panel picks the
        // first focusable element at activation time, and there is none.
        const shell = createModalShell({ label: LABEL, fill: withButton("go") });
        const btn = shell.panel.querySelector("button");
        expect(btn).not.toBeNull();
        expect(
            document.activeElement,
            "le piège a été activé avant que le panneau ne soit rempli : il n'avait rien à " +
                "focaliser, et l'utilisateur au clavier se retrouve hors de la modale."
        ).toBe(btn);
    });

    it("close() detaches the overlay, and is idempotent", () => {
        const shell = createModalShell({ label: LABEL, fill: withButton() });
        shell.close();
        expect(document.body.contains(shell.overlay)).toBe(false);
        expect(() => shell.close()).not.toThrow();
    });

    it("close() deactivates the trap BEFORE detaching — order, not sequence", () => {
        // Deactivating after removal leaves the trap restoring focus to a detached node. The
        // three copies had it right; the point of the shell is that a fourth cannot get it wrong.
        //
        // 🛑 **The FIRST version of this assertion did not bite**, and it
        // measured the wrong instant: it noted, at removal time, whether the
        // panel was still attached — true of BOTH orders, since removal is
        // precisely what detaches it. Swapping `close()`'s two lines left it
        // green. What must be observed is the DEACTIVATION, and it is
        // observed through its public effect: a deactivated trap no longer
        // answers Escape.
        const onDismiss = vi.fn();
        const shell = createModalShell({ label: LABEL, onDismiss, fill: withButton() });

        let trapStillLive: boolean | null = null;
        const realRemove = shell.overlay.remove.bind(shell.overlay);
        vi.spyOn(shell.overlay, "remove").mockImplementation(() => {
            const before = onDismiss.mock.calls.length;
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            trapStillLive = onDismiss.mock.calls.length > before;
            realRemove();
        });

        shell.close();
        expect(
            trapStillLive,
            "le piège répondait encore à Échap au moment du retrait de l'overlay : il est donc " +
                "désactivé APRÈS, et il rendra le focus à un nœud détaché."
        ).toBe(false);
    });

    it("Escape dismisses: the callback runs and the overlay goes", () => {
        const onDismiss = vi.fn();
        const shell = createModalShell({ label: LABEL, onDismiss, fill: withButton() });
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(document.body.contains(shell.overlay)).toBe(false);
    });
});

/**
 * The clause all three copies had dropped: a name. The screen reader announced "dialog", and
 * nothing else.
 */
describe("modal shell — name, description, initial and returned focus", () => {
    /** A titled panel: heading, question, and two buttons — the safe one first. */
    function titled(panel: HTMLElement) {
        const title = document.createElement("h2");
        title.textContent = "Delete the layer?";
        const description = document.createElement("p");
        description.textContent = "It cannot be undone.";
        const keep = document.createElement("button");
        keep.textContent = "Keep";
        const remove = document.createElement("button");
        remove.textContent = "Delete";
        panel.append(title, description, keep, remove);
        return { title, description, keep, remove };
    }

    it("is named by the title its filler returns, and described by its description", () => {
        let parts: ReturnType<typeof titled> | undefined;
        const shell = createModalShell({
            fill(panel) {
                parts = titled(panel);
                return { title: parts.title, description: parts.description };
            },
        });
        const labelledBy = shell.panel.getAttribute("aria-labelledby");
        expect(labelledBy).toBeTruthy();
        expect(document.getElementById(labelledBy!)).toBe(parts!.title);
        const describedBy = shell.panel.getAttribute("aria-describedby");
        expect(document.getElementById(describedBy!)).toBe(parts!.description);
        expect(shell.panel.hasAttribute("aria-label")).toBe(false);
    });

    it("keeps an id the caller already gave its title", () => {
        const shell = createModalShell({
            fill(panel) {
                const { title } = titled(panel);
                title.id = "my-title";
                return { title };
            },
        });
        expect(shell.panel.getAttribute("aria-labelledby")).toBe("my-title");
    });

    it("gives two modals open together two different ids", () => {
        const a = createModalShell({ fill: (panel) => ({ title: titled(panel).title }) });
        const b = createModalShell({ fill: (panel) => ({ title: titled(panel).title }) });
        expect(a.panel.getAttribute("aria-labelledby")).not.toBe(
            b.panel.getAttribute("aria-labelledby")
        );
    });

    it("is named by its label when it shows no heading", () => {
        const shell = createModalShell({ label: "Pick a colour", fill: withButton() });
        expect(shell.panel.getAttribute("aria-label")).toBe("Pick a colour");
        expect(shell.panel.hasAttribute("aria-labelledby")).toBe(false);
    });

    it("focuses the initialFocus the filler names, not merely the first control", () => {
        let remove: HTMLButtonElement | undefined;
        createModalShell({
            fill(panel) {
                const parts = titled(panel);
                remove = parts.remove;
                return { title: parts.title, initialFocus: parts.remove };
            },
        });
        expect(document.activeElement).toBe(remove);
    });

    it("gives the focus back to the opener on close, or to returnFocusTo when given", () => {
        const opener = document.createElement("button");
        const elsewhere = document.createElement("button");
        document.body.append(opener, elsewhere);

        opener.focus();
        createModalShell({ label: LABEL, fill: withButton() }).close();
        expect(document.activeElement).toBe(opener);

        opener.focus();
        createModalShell({ label: LABEL, returnFocusTo: elsewhere, fill: withButton() }).close();
        expect(document.activeElement).toBe(elsewhere);
    });
});
