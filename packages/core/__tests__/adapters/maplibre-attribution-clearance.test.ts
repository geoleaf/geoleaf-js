/**
 * @tests adapters/maplibre/maplibre-attribution-clearance — the lift reaches the map's HOST.
 *
 * The mobile toolbar is a SIBLING of the map container: a variable set on the container alone
 * never reached it, and its bottom chevron covered the scale bar the expanded credit had pushed up.
 */
import { describe, expect, it } from "vitest";
import { watchAttributionClearance } from "../../src/adapters/maplibre/maplibre-attribution-clearance.js";

const rect = (l: number, t: number, w: number, h: number) =>
    ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t }) as {
        -readonly [K in keyof DOMRect]: DOMRect[K];
    };

/** A map whose bottom-right corner holds `notices`, next to a 333 px wide left corner. */
function mountMap(notices: { className: string; box: DOMRect }[], cornerBottom = 840) {
    const host = document.createElement("main");
    const container = document.createElement("div");
    const right = document.createElement("div");
    right.className = "maplibregl-ctrl-bottom-right";
    const left = document.createElement("div");
    left.className = "maplibregl-ctrl-bottom-left";
    container.append(right, left);
    host.append(container);
    document.body.append(host);
    container.getBoundingClientRect = () => rect(0, 0, 412, 840);
    right.getBoundingClientRect = () => rect(0, cornerBottom - 60, 412, 60);
    left.getBoundingClientRect = () => rect(0, 760, 333, 60);
    for (const { className, box } of notices) {
        const el = document.createElement("div");
        el.className = className;
        el.getBoundingClientRect = () => box;
        right.append(el);
    }
    const handlers: Record<string, () => void> = {};
    watchAttributionClearance({
        getContainer: () => container,
        on: (type: string, fn: () => void) => {
            handlers[type] = fn;
        },
        off: () => undefined,
    });
    handlers["load"]!();
    const value = (el: HTMLElement) => el.style.getPropertyValue("--gl-attrib-clearance");
    return {
        onMap: value(container),
        onHost: value(host),
        now: () => value(container),
        remove: () => host.remove(),
    };
}

describe("watchAttributionClearance", () => {
    it("sets --gl-attrib-clearance on the map container AND on its host", () => {
        const m = mountMap([{ className: "maplibregl-ctrl-attrib", box: rect(10, 785, 392, 44) }]);
        expect(m.onMap).toBe("61px");
        expect(m.onHost).toBe("61px");
        m.remove();
    });

    it("clears a wide notice stacked under a FOLDED credit", () => {
        // Folded, the credit is a 24 px button that overlaps nothing: measured alone, the
        // bottom-left corner stayed down, over the notice a plugin owes for the data it draws.
        const m = mountMap([
            { className: "maplibregl-ctrl-attrib", box: rect(378, 780, 24, 24) },
            { className: "a-plugin-notice", box: rect(240, 816, 168, 20) },
        ]);
        expect(m.onMap).toBe("30px");
        m.remove();
    });

    it("measures the same clearance when a bottom panel has lifted the credit", () => {
        // From the map's bottom edge the panel's height counted too, and the scale kept it once the
        // panel had closed: nothing about the credit changes then, so nothing measures it again.
        const m = mountMap(
            [{ className: "maplibregl-ctrl-attrib", box: rect(10, 445, 392, 44) }],
            500
        );
        expect(m.onMap).toBe("61px");
        m.remove();
    });

    it("measures again when a side panel pushes the credit towards the left corner", async () => {
        const credit = rect(500, 806, 400, 24);
        const m = mountMap([{ className: "maplibregl-ctrl-attrib", box: credit }]);
        expect(m.onMap).toBe("");
        // Same size, another place: neither its class nor its size says so.
        credit.left = credit.x = 200;
        document.body.classList.add("gl-poi-sidepanel-open");
        await Promise.resolve();
        expect(m.now()).toBe("40px");
        document.body.classList.remove("gl-poi-sidepanel-open");
        m.remove();
    });

    it("leaves the corner down when nothing overlaps it", () => {
        const m = mountMap([{ className: "maplibregl-ctrl-attrib", box: rect(378, 806, 24, 24) }]);
        expect(m.onMap).toBe("");
        m.remove();
    });
});
