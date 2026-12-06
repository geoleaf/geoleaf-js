/**
 * Closing a toast does not throw the keyboard user back to the top of the page (WCAG 2.4.3).
 *
 * The close button removed the toast that held the focus, and the focus fell to `<body>`: the
 * next Tab started the page over. It now goes to the next toast still shown, else back to the
 * element the user came into the toast from.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: (_path: string, def?: unknown) => def },
}));

const { NotificationSystem } =
    await import("../../../src/capabilities/toast-renderer/notifications.js");

type System = InstanceType<typeof NotificationSystem>;

function mounted(): System {
    const host = document.createElement("div");
    host.id = "gl-notifications";
    document.body.appendChild(host);
    const sys = new NotificationSystem();
    sys.init({ container: "#gl-notifications", animations: false });
    sys._timerManager = null;
    return sys;
}

function origin(): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.textContent = "Avant";
    document.body.prepend(btn);
    return btn;
}

function closeOf(toast: HTMLElement): HTMLElement {
    return toast.querySelector<HTMLElement>(".gl-toast__close")!;
}

beforeEach(() => {
    document.body.innerHTML = "";
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("toasts — le focus après la fermeture", () => {
    it("rend le focus à l'élément d'où l'on est entré dans le toast", () => {
        const sys = mounted();
        const before = origin();
        const toast = sys.error("Connexion perdue") as HTMLElement;
        before.focus();
        closeOf(toast).focus();
        closeOf(toast).click();
        vi.advanceTimersByTime(10);
        expect(toast.isConnected).toBe(false);
        expect(document.activeElement).toBe(before);
    });

    it("passe au toast suivant encore affiché, s'il y en a un", () => {
        const sys = mounted();
        const before = origin();
        const first = sys.error("Première") as HTMLElement;
        const second = sys.error("Seconde") as HTMLElement;
        before.focus();
        closeOf(first).focus();
        closeOf(first).click();
        vi.advanceTimersByTime(10);
        expect(document.activeElement).toBe(closeOf(second));
    });

    it("ne touche pas au focus quand il n'était pas dans le toast", () => {
        const sys = mounted();
        const before = origin();
        const toast = sys.error("Ailleurs") as HTMLElement;
        before.focus();
        sys._remove(toast, false);
        vi.advanceTimersByTime(10);
        expect(document.activeElement).toBe(before);
    });
});
