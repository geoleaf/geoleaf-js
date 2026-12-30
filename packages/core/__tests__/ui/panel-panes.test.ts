/**
 * The hostable-pane registry — the seam that lets something outside the kernel own a panel.
 *
 * ⚠️ The kernel's own panes — layers, filters, legend — are not in this registry: the interface
 * adds them to what is registered here.
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

vi.mock("../../src/utils/i18n/i18n.js", () => ({
    getLabel: vi.fn((k: string) => k),
}));

import {
    registerPanelPane,
    getPanelPane,
    registerPaneHost,
    openPane,
    closePane,
    clearPanelPanes,
} from "../../src/kernel/ui/panel-panes.js";
import { CapabilityRegistry } from "../../src/kernel/api/capability-registry.js";

/**
 * Which test's doubled hosts are live.
 *
 * ⚠️ Hosts are registered for the life of the MODULE — `clearPanelPanes` drops panes and
 * deliberately keeps hosts, because a host is what survives a `Core.destroy()`. So a double
 * registered by one test is still there in the next one, and would answer for it. Gating on
 * the current test's name is what keeps each case measuring its own doubles.
 */
let liveGroup = "";

/**
 * Registers a doubled host that is only live for the named group.
 *
 * @param group - The owning test.
 * @param id - Host id.
 * @param open - What `open` answers, and what it records.
 * @param close - Optional close spy.
 */
function fakeHost(
    group: string,
    id: string,
    open: (paneId: string) => boolean,
    close: () => void = () => {}
): void {
    registerPaneHost({ id, isActive: () => liveGroup === group, open, close });
}

beforeEach(() => {
    liveGroup = "";
});

afterEach(() => {
    clearPanelPanes();
    document.body.innerHTML = "";
});

describe("the registry itself", () => {
    it("is idempotent by id — a re-registration replaces, never doubles", () => {
        // A module re-registers across a destroy/recreate cycle. Two entries would mean two
        // tabs for one panel, and the second would control a pane the first already owns.
        registerPanelPane({ id: "x", labelKey: "k1", selector: ".a" });
        registerPanelPane({ id: "x", labelKey: "k2", selector: ".b" });
        expect(getPanelPane("x")?.labelKey).toBe("k2");
    });

    it("refuses an incomplete declaration rather than registering half a pane", () => {
        // A pane with no selector names nothing to adopt: the tab would open on emptiness.
        registerPanelPane({ id: "x", labelKey: "k", selector: "" });
        registerPanelPane({ id: "", labelKey: "k", selector: ".a" });
        expect(getPanelPane("x")).toBeUndefined();
        expect(getPanelPane("")).toBeUndefined();
    });
});

describe("a pane can be withheld — requiresCapability and isAvailable()", () => {
    afterEach(() => {
        CapabilityRegistry._reset();
        delete (globalThis as { GeoLeaf?: unknown }).GeoLeaf;
    });

    it("is not returned while its owner answers false", () => {
        let available = false;
        registerPanelPane({
            id: "r",
            labelKey: "k",
            selector: ".r",
            isAvailable: () => available,
        });
        expect(getPanelPane("r")).toBeUndefined();
        // Read at call time, not frozen at registration: the profile is merged after it.
        available = true;
        expect(getPanelPane("r")?.id).toBe("r");
    });

    it("is withheld when the bundle does not embark the capability it requires", () => {
        CapabilityRegistry.register({ id: "legend" });
        CapabilityRegistry.noteInstaller("legend", { hasModule: true });
        registerPanelPane({
            id: "r",
            labelKey: "k",
            selector: ".r",
            requiresCapability: "geolocation",
        });
        expect(getPanelPane("r")).toBeUndefined();
    });

    it("is kept while nothing is declared — unknown is not absent", () => {
        registerPanelPane({
            id: "r",
            labelKey: "k",
            selector: ".r",
            requiresCapability: "geolocation",
        });
        expect(getPanelPane("r")?.id).toBe("r");
    });
});

describe("hosts are consulted in registration order, and only when live", () => {
    it("skips a host that is not active", () => {
        const calls: string[] = [];
        registerPanelPane({ id: "p", labelKey: "k", selector: ".a" });
        registerPaneHost({
            id: "asleep",
            isActive: () => false,
            open: () => {
                calls.push("asleep");
                return true;
            },
            close: () => {},
        });
        fakeHost("skips", "awake", () => {
            calls.push("awake");
            return true;
        });
        liveGroup = "skips";
        expect(openPane("p")).toBe(true);
        expect(calls).toEqual(["awake"]);
    });

    it("falls through to the next host when the first does not know the pane", () => {
        // A host answering `false` must not end the search.
        const calls: string[] = [];
        fakeHost("falls", "first", () => {
            calls.push("first");
            return false;
        });
        fakeHost("falls", "second", () => {
            calls.push("second");
            return true;
        });
        liveGroup = "falls";
        expect(openPane("p")).toBe(true);
        expect(calls).toEqual(["first", "second"]);
    });

    it("answers false when no host could show it", () => {
        expect(openPane("nobody")).toBe(false);
    });

    it("🛑 retries until a host becomes live, instead of losing the request", async () => {
        // Measured on the deployed build, not imagined: when the routing plugin finishes
        // loading, `.gl-sheet-overlay`, `#gl-right-panel` and `.gl-map-toolbar` are ALL still
        // absent — both hosts are built later in boot. Before this retry the pane stayed
        // `display:none` for good; four seconds on it was still hidden, and nothing said why.
        // A user clicking early simply never got their panel.
        const calls: string[] = [];
        let live = false;
        registerPaneHost({
            id: "late",
            priority: -1,
            isActive: () => live,
            open: (id) => {
                calls.push(id);
                return true;
            },
            close: () => {},
        });

        // Nothing is live yet: the answer is an honest `false`…
        expect(openPane("p")).toBe(false);
        expect(calls).toEqual([]);

        // …and the request is not lost.
        live = true;
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        expect(calls).toEqual(["p"]);

        live = false;
    });

    it("closes every live host", () => {
        let closes = 0;
        fakeHost(
            "closes",
            "a",
            () => true,
            () => {
                closes += 1;
            }
        );
        liveGroup = "closes";
        closePane();
        expect(closes).toBe(1);
    });
});
