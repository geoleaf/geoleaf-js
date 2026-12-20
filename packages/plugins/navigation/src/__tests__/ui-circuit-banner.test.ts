/**
 * Unit tests — the circuit banner, and where a session places it.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { GuidanceView, GuidanceViewListener } from "../guidance-contract.js";
import fr from "../lang/lang-fr.js";

const { getNativeMapMock, getGeoLeafMock, announceMock } = vi.hoisted(() => ({
    getGeoLeafMock: vi.fn(),
    getNativeMapMock: vi.fn(),
    announceMock: vi.fn(),
}));
vi.mock("@geoleaf/host-runtime", () => ({
    announce: (...a: unknown[]) => announceMock(...a),
    tLabel: (key: string, fallback: string) =>
        (fr as unknown as Record<string, string>)[key] ?? fallback,
    getNativeMap: () => getNativeMapMock(),
    getGeoLeaf: () => getGeoLeafMock(),
    Log: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    getActiveLang: () => "fr",
}));

const { createCircuitBanner } = await import("../ui/circuit-banner.js");
const { attachSessionView } = await import("../ui/session-view.js");

const ON = { travelled: 850, remaining: 3150, wayBack: null };
const off = (bearing: number, distance = 300) => ({ ...ON, wayBack: { distance, bearing } });

const text = (root: ParentNode, name: string) =>
    root.querySelector(`.gl-nav-banner__${name}`)?.textContent;
const arrowOf = (root: ParentNode) => root.querySelector<HTMLElement>(".gl-nav-banner__icon")!;

beforeEach(() => announceMock.mockReset());

describe("createCircuitBanner", () => {
    it("caché jusqu'au premier relevé", () => {
        expect(createCircuitBanner().element.hidden).toBe(true);
    });

    it("sur le circuit : ce qui reste et ce qui est fait, sans flèche", () => {
        const { element, update } = createCircuitBanner();
        update(ON, 0);
        expect(element.hidden).toBe(false);
        expect(text(element, "distance")).toMatch(/^3[.,][12] km$/);
        expect(text(element, "road")).toContain("850 m");
        expect(arrowOf(element).hidden).toBe(true);
        expect(announceMock).not.toHaveBeenCalled();
    });

    it("hors du circuit : la distance, la direction en toutes lettres, la flèche", () => {
        const { element, update } = createCircuitBanner();
        update(off(135), 0);
        expect(text(element, "maneuver")).toBe("Hors du circuit");
        expect(text(element, "distance")).toBe("300 m");
        expect(text(element, "road")).toMatch(/sud-est/i);
        expect(arrowOf(element).hidden).toBe(false);
        expect(arrowOf(element).style.transform).toBe("rotate(135deg)");
    });

    it("la flèche tient compte de l'orientation de la carte, la direction écrite non", () => {
        const { element, update } = createCircuitBanner();
        update(off(90), 90);
        // East, on a map whose top faces east: straight ahead.
        expect(arrowOf(element).style.transform).toBe("rotate(0deg)");
        expect(text(element, "road")).toMatch(/^.*\best\b/i);
    });

    it("un cap proche de 360° est le nord", () => {
        const { element, update } = createCircuitBanner();
        update(off(359), 0);
        expect(text(element, "road")).toMatch(/nord$/i);
    });

    it("🛑 la sortie et le retour sont dits UNE fois chacun, pas à chaque relevé", () => {
        const { update } = createCircuitBanner();
        update(ON, 0);
        for (let i = 0; i < 5; i++) update(off(180, 300 + i * 10), 0);
        expect(announceMock).toHaveBeenCalledTimes(1);
        expect(announceMock.mock.calls[0]?.[0]).toMatch(/^Hors du circuit, 300 mètres, .*sud/i);
        for (let i = 0; i < 5; i++) update(ON, 0);
        expect(announceMock).toHaveBeenCalledTimes(2);
        update(off(0), 0);
        expect(announceMock).toHaveBeenCalledTimes(3);
    });
});

describe("le bandeau de circuit dans une session", () => {
    let listener: GuidanceViewListener;
    let container: HTMLElement;
    let bearing: number;

    /** Attaches a view over a doubled map, and returns the way to end it. */
    const attach = (kind?: "circuit") =>
        attachSessionView(
            {
                onView: (l) => ((listener = l), () => {}),
                onPositionFailure: () => () => {},
                continueToNextLeg: () => {},
            },
            { pitch: 60, zoom: 17.5, maxTransitionMs: 1000 },
            { enabled: false, announceAtMetres: 200 },
            () => {},
            kind
        );
    const view = (over: Partial<GuidanceView>): GuidanceView => ({
        step: null,
        distanceToManeuver: 0,
        position: [0, 0],
        heading: null,
        elapsedSeconds: null,
        state: "navigating",
        finalLeg: true,
        ...over,
    });
    const circuitBanner = () => container.querySelector<HTMLElement>(".gl-nav-banner--circuit");

    beforeEach(() => {
        container = document.createElement("div");
        bearing = 0;
        getNativeMapMock.mockReturnValue({ getContainer: () => container });
        getGeoLeafMock.mockReturnValue({ Core: { getMap: () => ({ getBearing: () => bearing }) } });
    });

    it("annonce l'attente de la position, jusqu'au premier relevé", () => {
        const session = attach("circuit");
        const status = container.querySelector(".gl-nav-controls__status");
        expect(status?.textContent).toMatch(/attente de votre position/i);
        listener(view({}));
        expect(status?.textContent).toBe("");
        session.detach();
    });

    it("l'avis de départ parle du terrain sur un circuit, de la route ailleurs", () => {
        const notice = () => container.querySelector(".gl-nav-notice__road")?.textContent;
        let session = attach("circuit");
        expect(notice()).toMatch(/balisage/);
        session.detach();
        session = attach();
        expect(notice()).toMatch(/code de la route/);
        session.detach();
    });

    it("n'existe pas sur un itinéraire calculé", () => {
        const session = attach();
        listener(view({}));
        expect(circuitBanner()).toBeNull();
        session.detach();
    });

    it("paraît au premier relevé d'un circuit, se tait à l'arrivée, part avec la session", () => {
        const session = attach();
        listener(view({ circuit: ON }));
        listener(view({ circuit: ON }));
        expect(container.querySelectorAll(".gl-nav-banner--circuit")).toHaveLength(1);
        expect(circuitBanner()?.hidden).toBe(false);
        listener(view({ circuit: ON, state: "arrived" }));
        expect(circuitBanner()?.hidden).toBe(true);
        session.detach();
        expect(circuitBanner()).toBeNull();
    });

    it("la flèche suit le cap du marcheur ; sans cap, l'orientation de la carte", () => {
        const session = attach();
        bearing = 30;
        listener(view({ circuit: off(90), heading: 90 }));
        expect(arrowOf(circuitBanner()!).style.transform).toBe("rotate(0deg)");
        listener(view({ circuit: off(90) }));
        expect(arrowOf(circuitBanner()!).style.transform).toBe("rotate(60deg)");
        session.detach();
    });
});
