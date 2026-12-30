/**
 * @geoleaf-plugins/routing — the step list
 *
 * The list a user reorders. What is pinned is that it can be reordered WITHOUT a pointer, that
 * the focus survives a move and a removal, that every control names its stop, that the numbers
 * cannot desynchronise, and that a name coming from profile data is never written as markup.
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import { createStepList, type StepListLabels } from "../ui/step-list.js";
import { moveWaypoint, removeWaypoint } from "../composition.js";
import type { Waypoint, RouteResult } from "../model.js";

const labels: StepListLabels = {
    list: "Étapes de l'itinéraire",
    origin: "Départ",
    via: "Étape",
    destination: "Arrivée",
    moveUp: (n) => `Monter ${n}`,
    moveDown: (n) => `Descendre ${n}`,
    remove: (n) => `Retirer ${n}`,
    moved: (n, r, c) => `${n}, position ${r} sur ${c}`,
    empty: "Aucune étape.",
    missing: "À définir",
    leg: (m, s) => `${Math.round(m)}m/${Math.round(s)}s`,
};

const wp = (name?: string): Waypoint => ({
    coordinates: [55.45, -20.88],
    ...(name ? { name } : {}),
});

/**
 * Renders a list and returns it with its spies.
 *
 * @param waypoints The itinerary.
 * @param route A computed route, or null.
 * @returns The element and the two callbacks.
 */
function render(waypoints: Waypoint[], route: RouteResult | null = null) {
    const onMove = vi.fn();
    const onRemove = vi.fn();
    const list = createStepList(labels, { onMove, onRemove });
    list.render(waypoints, route);
    return { el: list.element, onMove, onRemove };
}

/**
 * A list wired as the panel wires it: a move or a removal redraws, as `set()` does.
 *
 * @param initial The itinerary.
 * @returns The element and the current stops.
 */
function live(initial: Waypoint[]) {
    let stops: readonly Waypoint[] = initial;
    const list = createStepList(labels, {
        onMove: (from, to) => {
            const r = moveWaypoint(stops, from, to);
            if (r.ok) list.render((stops = r.waypoints), null);
        },
        onRemove: (index) => {
            const r = removeWaypoint(stops, index);
            if (r.ok) list.render((stops = r.waypoints), null);
        },
    });
    list.render(stops, null);
    document.body.append(list.element);
    return { el: list.element, stops: () => stops.map((w) => w.name) };
}

afterEach(() => {
    // The live regions are the page's: a sentence said by one test would answer for the next.
    document.body.replaceChildren();
});

describe("what it renders", () => {
    it("says so when the itinerary is empty, rather than rendering nothing", () => {
        const { el } = render([]);
        expect(el.textContent).toContain("Aucune étape.");
    });

    it("labels the roles from the POSITION", () => {
        const { el } = render([wp("A"), wp("B"), wp("C")]);
        const roles = [...el.querySelectorAll(".gl-routing-steps__role")].map((n) => n.textContent);
        expect(roles).toEqual(["Départ", "Étape", "Arrivée"]);
    });

    it("shows coordinates when a waypoint has no name", () => {
        // Better than an empty row: the user placed this point and has to recognise it.
        const { el } = render([wp()]);
        expect(el.textContent).toContain("-20.8800, 55.4500");
    });

    it("writes a name as TEXT, never as markup", () => {
        // 🛑 The name comes from a feature property, which comes from a profile, which comes from
        // data nobody in this package controls.
        const { el } = render([wp("<img src=x onerror=alert(1)>")]);
        expect(el.querySelector("img")).toBeNull();
        expect(el.textContent).toContain("<img src=x onerror=alert(1)>");
    });

    it("puts the leg figure beside the step it ARRIVES at", () => {
        // "Distance since the previous point" means the number belongs to the row it ends on.
        const route = {
            distance: 300,
            duration: 60,
            legs: [
                { distance: 100, duration: 20, steps: [] },
                { distance: 200, duration: 40, steps: [] },
            ],
            geometry: "",
            waypoints: [wp("A"), wp("B"), wp("C")],
            provider: "osrm",
        } as unknown as RouteResult;
        const { el } = render([wp("A"), wp("B"), wp("C")], route);
        const legs = [...el.querySelectorAll(".gl-routing-steps__leg")].map((n) => n.textContent);
        // Three rows, two legs: the first row has none, because nothing arrives at the origin.
        expect(legs).toEqual(["100m/20s", "200m/40s"]);
    });
});

describe("reordering WITHOUT a pointer", () => {
    it("gives every row a move-up and a move-down button", () => {
        // A list reorderable only by dragging cannot be reordered by anyone using a keyboard, a
        // switch, or a screen reader — and this repository runs axe scans that would say so.
        const { el } = render([wp("A"), wp("B"), wp("C")]);
        expect(el.querySelectorAll(".gl-routing-steps__move")).toHaveLength(6);
    });

    it("disables the impossible moves rather than hiding them", () => {
        // ⚠️ A control that disappears at the ends changes the number of tab stops per row, and
        // a keyboard user loses their place.
        const { el } = render([wp("A"), wp("B")]);
        const moves = [...el.querySelectorAll<HTMLButtonElement>(".gl-routing-steps__move")];
        expect(moves.map((b) => b.disabled)).toEqual([true, false, false, true]);
    });

    it("moves by one when a move button is pressed", () => {
        const { el, onMove } = render([wp("A"), wp("B"), wp("C")]);
        const moves = [...el.querySelectorAll<HTMLButtonElement>(".gl-routing-steps__move")];
        moves[1].click(); // first row, "down"
        expect(onMove).toHaveBeenCalledWith(0, 1);
        moves[2].click(); // second row, "up"
        expect(onMove).toHaveBeenCalledWith(1, 0);
    });

    it("names every control after its stop", () => {
        const { el } = render([wp("A"), wp("B")]);
        const names = [...el.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
        expect(names).toEqual([
            "Monter A",
            "Descendre A",
            "Retirer A",
            "Monter B",
            "Descendre B",
            "Retirer B",
        ]);
    });

    it("names the list after what it holds, not after its first row", () => {
        const { el } = render([wp("A")]);
        expect(el.getAttribute("aria-label")).toBe("Étapes de l'itinéraire");
    });

    it("removes the row that was asked for", () => {
        const { el, onRemove } = render([wp("A"), wp("B")]);
        el.querySelectorAll<HTMLButtonElement>(".gl-routing-steps__remove")[1].click();
        expect(onRemove).toHaveBeenCalledWith(1);
    });
});

describe("the focus, kept", () => {
    it("stays on the moved stop's button, and the new place is said", () => {
        const { el, stops } = live([wp("A"), wp("B"), wp("C")]);
        const down = el.querySelectorAll<HTMLButtonElement>(".gl-routing-steps__move")[1]!;
        down.focus();
        down.click();
        expect(stops()).toEqual(["B", "A", "C"]);
        // The same element, still in the page: the row was moved, not rebuilt.
        expect(document.activeElement).toBe(down);
        expect(down.isConnected).toBe(true);
        expect(down.getAttribute("aria-label")).toBe("Descendre A");
        const said = document.querySelector<HTMLElement>("#gl-live-polite [data-gl-text]");
        expect(said?.dataset["glText"]).toBe("A, position 2 sur 3");
    });

    it("goes to the next stop's remove button after a removal, then to the list", () => {
        const { el, stops } = live([wp("A"), wp("B")]);
        el.querySelectorAll<HTMLButtonElement>(".gl-routing-steps__remove")[0]!.click();
        expect(stops()).toEqual(["B"]);
        expect(document.activeElement?.getAttribute("aria-label")).toBe("Retirer B");
        (document.activeElement as HTMLButtonElement).click();
        expect(document.activeElement).toBe(el);
        expect(el.textContent).toContain("Aucune étape.");
    });

    it("keeps the roles in step with the positions after a move", () => {
        const { el } = live([wp("A"), wp("B"), wp("C")]);
        el.querySelectorAll<HTMLButtonElement>(".gl-routing-steps__move")[1]!.click();
        const roles = [...el.querySelectorAll(".gl-routing-steps__role")].map((n) => n.textContent);
        expect(roles).toEqual(["Départ", "Étape", "Arrivée"]);
        expect(el.querySelector(".gl-routing-steps__name")?.textContent).toBe("B");
    });
});

describe("reordering WITH a pointer", () => {
    it("marks every row draggable", () => {
        const { el } = render([wp("A"), wp("B")]);
        const items = [...el.querySelectorAll<HTMLElement>("li")];
        expect(items.map((n) => n.draggable)).toEqual([true, true]);
    });

    it("moves the dragged stop to the row it is dropped on", () => {
        const { el, stops } = live([wp("A"), wp("B"), wp("C")]);
        const items = [...el.querySelectorAll<HTMLElement>("li")];
        items[0]!.dispatchEvent(new Event("dragstart"));
        items[2]!.dispatchEvent(new Event("drop", { cancelable: true }));
        expect(stops()).toEqual(["B", "C", "A"]);
    });
});
