/**
 * A toast leaves the reader enough time (WCAG 2.2.1).
 *
 * Every toast faded on its own clock: an error after 5 s, the rest after 3 or 4 s, whatever the
 * reader was doing — a screen magnifier user panning to it, a keyboard user tabbing to its close
 * button, a pointer resting on it. Now an error stays until it is closed, and any other toast
 * stops its clock while hovered or focused, and starts it again from zero when left.
 *
 * What an integrator chose explicitly still applies: a `duration` or `persistent: false` passed
 * to the call, or `durations.error` given to `init()` — the documented, degrading opt-out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: (_path: string, def?: unknown) => def },
}));

const { NotificationSystem } =
    await import("../../../src/capabilities/toast-renderer/notifications.js");

type System = InstanceType<typeof NotificationSystem>;

function mounted(init: Record<string, unknown> = {}): System {
    const host = document.createElement("div");
    host.id = "gl-notifications";
    document.body.appendChild(host);
    const sys = new NotificationSystem();
    sys.init({ container: "#gl-notifications", animations: false, ...init });
    // No timer manager: the bare setTimeout path, which fake timers drive.
    sys._timerManager = null;
    return sys;
}

function shown(sys: System): HTMLElement[] {
    return Array.from(sys.container?.querySelectorAll<HTMLElement>(".gl-toast") ?? []).filter(
        (t) => !t.classList.contains("gl-toast--removing")
    );
}

beforeEach(() => {
    document.body.innerHTML = "";
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("toasts — le temps de lire", () => {
    it("une erreur reste jusqu'à sa fermeture", () => {
        const sys = mounted();
        const toast = sys.error("Connexion perdue") as HTMLElement;
        vi.advanceTimersByTime(60_000);
        expect(shown(sys)).toContain(toast);
        expect(toast.querySelector(".gl-toast__close")).not.toBeNull();
    });

    it("une durée explicite à l'appel reste honorée, même pour une erreur", () => {
        const sys = mounted();
        sys.error("Brève", { duration: 1000 });
        vi.advanceTimersByTime(1500);
        expect(shown(sys)).toHaveLength(0);
    });

    it("`persistent: false` explicite reste honoré", () => {
        const sys = mounted();
        sys.error("Brève", { persistent: false });
        vi.advanceTimersByTime(10_000);
        expect(shown(sys)).toHaveLength(0);
    });

    it("`durations.error` donné à `init()` reste honoré", () => {
        const sys = mounted({ durations: { error: 2000 } });
        sys.error("Configurée");
        vi.advanceTimersByTime(2500);
        expect(shown(sys)).toHaveLength(0);
    });

    it("survolé, un toast ne part pas ; quitté, son compte repart de zéro", () => {
        const sys = mounted();
        const toast = sys.info("Info") as HTMLElement;
        vi.advanceTimersByTime(2000);
        toast.dispatchEvent(new MouseEvent("mouseenter"));
        vi.advanceTimersByTime(10_000);
        expect(shown(sys)).toContain(toast);
        toast.dispatchEvent(new MouseEvent("mouseleave"));
        vi.advanceTimersByTime(2000);
        expect(shown(sys)).toContain(toast);
        vi.advanceTimersByTime(1500);
        expect(shown(sys)).not.toContain(toast);
    });

    it("le focus dans un toast arrête son compte, sa sortie le relance", () => {
        const sys = mounted();
        const toast = sys.warning("Attention") as HTMLElement;
        const close = toast.querySelector<HTMLElement>(".gl-toast__close");
        close?.focus();
        expect(document.activeElement).toBe(close);
        vi.advanceTimersByTime(10_000);
        expect(shown(sys)).toContain(toast);
        close?.blur();
        vi.advanceTimersByTime(4500);
        expect(shown(sys)).not.toContain(toast);
    });
});

describe("toasts — une erreur persistante reste dans son budget", () => {
    it("une rafale d'erreurs persistantes n'évince aucun temporaire ni ne dépasse maxPersistent", () => {
        const sys = mounted({ maxVisible: 2, maxPersistent: 2 });
        sys.info("Info1");
        sys.info("Info2");
        sys.error("Err1");
        sys.error("Err2");
        sys.error("Err3");
        const live = shown(sys);
        expect(live.filter((t) => t.dataset.persistent)).toHaveLength(2);
        expect(live.filter((t) => !t.dataset.persistent)).toHaveLength(2);
        expect(sys.container?.querySelectorAll(".gl-toast--removing")).toHaveLength(0);
        expect(sys._queue).toHaveLength(1);
    });
});
