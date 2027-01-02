/**
 * A toast keeps off the controls of an open dialog.
 *
 * The stack stands at the bottom centre of the window, above everything: so did the footer of a
 * form, and a toast covered « Cancel » and « Save » for as long as it stayed — an error, until
 * it was closed.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NotificationSystem } from "../../../src/capabilities/toast-renderer/notifications.js";

/** Lays an element out: jsdom computes no geometry. */
function laid(el: HTMLElement, x: number, y: number, width: number, height: number): HTMLElement {
    el.getBoundingClientRect = () => new DOMRect(x, y, width, height);
    return el;
}

/** An open dialog, its header, body and 60 px footer. */
function dialog(x: number, y: number, width: number, height: number): HTMLElement {
    const panel = laid(document.createElement("div"), x, y, width, height);
    panel.setAttribute("aria-modal", "true");
    const add = (top: number, h: number) =>
        panel.appendChild(laid(document.createElement("div"), x, top, width, h));
    add(y, 60);
    add(y + 60, height - 120);
    add(y + height - 60, 60);
    document.body.appendChild(panel);
    return panel;
}

function viewport(width: number, height: number): void {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
}

/** Lets a mutation observer run. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

let sys: InstanceType<typeof NotificationSystem>;
let stack: HTMLElement;

beforeEach(() => {
    document.body.innerHTML = '<div id="gl-notifications"></div>';
    stack = document.getElementById("gl-notifications") as HTMLElement;
    sys = new NotificationSystem();
    sys.init({ container: "#gl-notifications", animations: false });
});
afterEach(() => sys.destroy());

describe("toasts — hors des commandes d'un dialogue ouvert", () => {
    it("without a dialog, the stylesheet places the stack", () => {
        viewport(1440, 900);
        sys.info("Saved");
        expect(stack.getAttribute("style") ?? "").toBe("");
    });

    it("stands beside the dialog when the window leaves room there", () => {
        viewport(1440, 900);
        dialog(400, 44, 640, 812);
        sys.error("Nothing was sent");
        expect(stack.style.left).toBe("1056px");
        expect(stack.style.width).toBe("360px");
    });

    it("stands above the dialog on a phone, when there is room above", () => {
        viewport(412, 840);
        dialog(0, 125, 412, 715);
        sys.info("Touch the map");
        expect(stack.style.top).toBe("8px");
        expect(stack.style.bottom).toBe("auto");
    });

    it("stands above the footer when the dialog fills the window", () => {
        viewport(320, 640);
        dialog(0, 0, 320, 640);
        sys.error("Nothing was sent");
        expect(stack.style.bottom).toBe("68px");
    });

    it("a toast already shown moves when a dialog opens, and comes back when it closes", async () => {
        viewport(1440, 900);
        sys.info("Touch the map");
        const panel = dialog(400, 44, 640, 812);
        await settled();
        expect(stack.style.left).toBe("1056px");
        panel.remove();
        await settled();
        expect(stack.getAttribute("style") ?? "").toBe("");
    });

    it("reads the panel inside a backdrop that carries the role", () => {
        viewport(1440, 900);
        const backdrop = laid(document.createElement("div"), 0, 0, 1440, 900);
        backdrop.setAttribute("aria-modal", "true");
        const panel = dialog(400, 44, 640, 812);
        panel.removeAttribute("aria-modal");
        backdrop.appendChild(panel);
        document.body.appendChild(backdrop);
        sys.info("Copied");
        expect(stack.style.left).toBe("1056px");
    });

    it("a dialog kept in the page but not drawn moves nothing", () => {
        viewport(1440, 900);
        dialog(0, 0, 0, 0);
        sys.info("Saved");
        expect(stack.getAttribute("style") ?? "").toBe("");
    });
});

describe("toasts — hors de la fiche ouverte sur la carte", () => {
    /** The popup of the map. */
    function popup(x: number, y: number, width: number, height: number): HTMLElement {
        const el = laid(document.createElement("div"), x, y, width, height);
        el.className = "maplibregl-popup";
        document.body.appendChild(el);
        return el;
    }

    it("stays in the stylesheet's place while it does not cover the popup", () => {
        viewport(1440, 900);
        laid(stack, 520, 760, 400, 70);
        popup(609, 170, 222, 280);
        sys.error("Nothing was sent");
        expect(stack.getAttribute("style") ?? "").toBe("");
    });

    it("goes beside the popup it would cover, and keeps its height", () => {
        viewport(1440, 900);
        laid(stack, 520, 400, 400, 70);
        popup(609, 170, 222, 280);
        sys.error("Nothing was sent");
        expect(stack.style.left).toBe("847px");
        expect(stack.style.width).toBe("360px");
        expect(stack.style.transform).toBe("none");
        expect(stack.style.bottom).toBe("");
    });

    it("goes to the other side when the popup is at the right edge", () => {
        viewport(1440, 900);
        laid(stack, 800, 400, 400, 70);
        popup(1100, 170, 222, 280);
        sys.error("Nothing was sent");
        expect(stack.style.left).toBe("724px");
    });

    it("goes above it on a phone, and stays put when there is no room above", () => {
        viewport(390, 844);
        laid(stack, 10, 319, 370, 116);
        const card = popup(87, 164, 216, 258);
        sys.info("Saved");
        expect(stack.style.top).toBe("8px");
        expect(stack.style.bottom).toBe("auto");
        laid(card, 87, 60, 216, 300);
        window.dispatchEvent(new Event("resize"));
        expect(stack.getAttribute("style") ?? "").toBe("");
    });

    it("follows the popup the map moves, the panel that lifts it, and the popup's closing", async () => {
        viewport(1440, 900);
        laid(stack, 520, 760, 400, 70);
        const card = popup(609, 170, 222, 280);
        sys.error("Nothing was sent");
        // A panel opens at the bottom of the screen, and lifts the stack.
        laid(stack, 520, 400, 400, 70);
        document.body.style.setProperty("--gl-bottom-panel-height", "360px");
        await settled();
        expect(stack.style.left).toBe("847px");
        laid(card, 640, 170, 222, 280);
        card.style.transform = "translate(31px)";
        await settled();
        expect(stack.style.left).toBe("878px");
        card.remove();
        await settled();
        expect(stack.getAttribute("style") ?? "").toBe("");
        document.body.removeAttribute("style");
    });

    it("is judged again once the stack has finished sliding", () => {
        viewport(1440, 900);
        laid(stack, 520, 760, 400, 70);
        popup(609, 170, 222, 280);
        sys.error("Nothing was sent");
        laid(stack, 520, 400, 400, 70);
        stack.dispatchEvent(new Event("transitionend"));
        expect(stack.style.left).toBe("847px");
    });

    it("an open dialog comes before the popup", () => {
        viewport(1440, 900);
        laid(stack, 520, 400, 400, 70);
        popup(609, 170, 222, 280);
        dialog(400, 44, 640, 812);
        sys.error("Nothing was sent");
        expect(stack.style.left).toBe("1056px");
    });
});

describe("toasts — hors de l'élément qui a le focus du clavier", () => {
    /** The stack where the stylesheet puts it, and where its inline `top` takes it. */
    function laidStack(x: number, y: number, width: number, height: number): void {
        stack.getBoundingClientRect = () => {
            const top = parseFloat(stack.style.top);
            return new DOMRect(x, Number.isNaN(top) ? y : top, width, height);
        };
    }

    /** A button of the page, laid out; `isKeyboard` is what the browser says of its focus. */
    function button(x: number, y: number, width: number, height: number, isKeyboard = true) {
        const el = laid(document.createElement("button"), x, y, width, height);
        const matches = el.matches.bind(el);
        el.matches = (selector: string) =>
            selector === ":focus-visible"
                ? isKeyboard && document.activeElement === el
                : matches(selector);
        document.body.appendChild(el);
        return el;
    }

    beforeEach(() => {
        viewport(1024, 900);
        laidStack(260, 690, 500, 50);
    });

    it("goes above the control that takes the focus under it, and comes back after", () => {
        const under = button(400, 700, 120, 20);
        const apart = button(20, 100, 120, 20);
        sys.info("Theme applied");
        expect(stack.style.top).toBe("");
        under.focus();
        // 700 - 8 - 50: the gap, then the height of the stack.
        expect(stack.style.top).toBe("642px");
        expect(stack.style.bottom).toBe("auto");
        apart.focus();
        expect(stack.getAttribute("style") ?? "").toBe("");
    });

    it("a toast that appears over the focused control goes above it too", () => {
        button(400, 700, 120, 20).focus();
        sys.info("Theme applied");
        expect(stack.style.top).toBe("642px");
    });

    it("moves for the keyboard only, and never for a region larger than itself", () => {
        const clicked = button(400, 700, 120, 20, false);
        const region = button(0, 60, 1024, 800);
        sys.info("Theme applied");
        clicked.focus();
        expect(stack.style.top).toBe("");
        region.focus();
        expect(stack.style.top).toBe("");
    });

    it("stays put when there is no room above the control", () => {
        laidStack(260, 20, 500, 50);
        const under = button(400, 30, 120, 20);
        sys.info("Theme applied");
        under.focus();
        expect(stack.style.top).toBe("");
    });

    it("follows the control that scrolls under it after the focus", () => {
        const moved = button(400, 100, 120, 20);
        sys.info("Theme applied");
        moved.focus();
        expect(stack.style.top).toBe("");
        laid(moved, 400, 700, 120, 20);
        document.dispatchEvent(new Event("scroll"));
        expect(stack.style.top).toBe("642px");
    });

    it("the watch ends with the last toast", async () => {
        const under = button(400, 700, 120, 20);
        const toast = sys.info("Theme applied");
        toast?.remove();
        await settled();
        under.focus();
        expect(stack.style.top).toBe("");
    });
});
