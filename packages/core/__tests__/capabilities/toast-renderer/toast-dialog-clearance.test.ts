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
