/**
 */
/* legend-control */

import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import type * as LegendControlMod from "../../../src/capabilities/legend/legend-control.js";

type LegendInstance = NonNullable<ReturnType<typeof LegendControlMod.LegendControl.create>>;
const mockClearElementFast = vi.fn((el: HTMLElement | null) => {
    if (el) el.innerHTML = "";
});
const mockRenderSection = vi.fn();
const mockRenderFooter = vi.fn();
const mockRenderAccordion = vi.fn();

vi.mock("../../../src/utils/log/index.js", () => ({
    Log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("../../../src/kernel/security/dom-security.js", () => ({
    DOMSecurity: { clearElementFast: (el: HTMLElement | null) => mockClearElementFast(el) },
}));
// D2: legend-control reads the sprite injector from the MapLibre adapter now.
vi.mock("../../../src/utils/loaders/profile-sprite-loader.js", () => ({
    ensureProfileSpriteInjectedSync: vi.fn(() => Promise.resolve()),
    isProfileSpriteReady: () =>
        document.querySelector('svg[data-geoleaf-sprite="profile"]') !== null,
    registerSpriteIcons: vi.fn(() => Promise.resolve()),
    hasProfileSprite: vi.fn(() => false),
}));
vi.mock("../../../src/capabilities/legend/legend-renderer.ts", () => ({
    LegendRenderer: {
        renderSection: (el: unknown, section: unknown) => mockRenderSection(el, section),
        renderFooter: (el: unknown, footer: unknown) => mockRenderFooter(el, footer),
        renderAccordion: (el: unknown, data: unknown) => mockRenderAccordion(el, data),
    },
}));
import { LegendControl } from "../../../src/capabilities/legend/legend-control.js";
import { Log } from "../../../src/utils/log/index.js";
// Namespace: the test MUTATES `lrMod.LegendRenderer.renderAccordion` to
// cover the "renderAccordion absent" branch. A property of the mocked object,
// not the namespace binding — an ESM namespace is sealed, its objects are not.
import * as lrMod from "../../../src/capabilities/legend/legend-renderer.js";

describe("legend/legend-control", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = '<svg data-geoleaf-sprite="profile"></svg>';
    });

    describe("LegendControl.create", () => {
        it("exports create function", () => {
            expect(LegendControl).toBeDefined();
            expect(LegendControl.create).toBeDefined();
            expect(typeof LegendControl.create).toBe("function");
        });

        it("returns control instance with default position when options provided", () => {
            const control = LegendControl.create({
                position: "bottomleft",
                title: "Legend",
            }) as LegendInstance;
            expect(control).toBeDefined();
            expect(control._glOptions).toBeDefined();
            expect(control._glOptions.position).toBe("bottomleft");
            expect(control._glOptions.title).toBe("Legend");
        });

        it("addTo creates container with gl-map-legend class", () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({ title: "Test" }) as LegendInstance;
            control.addTo(mockAdapter);
            const container = control._container;
            expect(container).toBeInstanceOf(HTMLElement);
            expect((container as HTMLElement).className).toContain("gl-map-legend");
            expect(control._bodyEl).toBeTruthy();
        });

        it("remove clears _map and _container", () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({}) as LegendInstance;
            control.addTo(mockAdapter);
            control.remove();
            expect(control._map).toBeNull();
            expect(control._container).toBeNull();
        });

        it("show sets container display to block", () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({}) as LegendInstance;
            control.addTo(mockAdapter);
            control.show();
            expect((control._container as HTMLElement).style.display).toBe("block");
        });

        it("hide sets container display to none", () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({}) as LegendInstance;
            control.addTo(mockAdapter);
            control.hide();
            expect((control._container as HTMLElement).style.display).toBe("none");
        });

        // 🛑 Hosted in the right-hand panel, the legend is forced `display: block !important` by
        // its own sheet: a plain inline `none` lost, and hideLegend() hid nothing.
        it("hide wins over the panel's !important rule, and show gives the display back", () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({}) as LegendInstance;
            control.addTo(mockAdapter);
            control.hide();
            expect((control._container as HTMLElement).style.getPropertyPriority("display")).toBe(
                "important"
            );
            control.show();
            expect((control._container as HTMLElement).style.display).toBe("block");
            expect((control._container as HTMLElement).style.getPropertyPriority("display")).toBe(
                ""
            );
        });

        // 🛑 The late-sprite retry replayed the content it was scheduled with, never checking that
        // a newer render had replaced it, and was never cancelled with the control.
        describe("sprite arrivé en retard", () => {
            const A = { layerId: "a", label: "A" };
            const B = { layerId: "b", label: "B" };
            const sprite = () => {
                const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
                svg.setAttribute("data-geoleaf-sprite", "profile");
                document.body.appendChild(svg);
                return svg;
            };
            const flush = async () => {
                for (let i = 0; i < 30; i++) await Promise.resolve();
            };
            beforeEach(() => {
                vi.useFakeTimers();
                // No sprite at the start: the case is a sprite that arrives AFTER the render.
                document.querySelectorAll("svg[data-geoleaf-sprite]").forEach((n) => n.remove());
            });
            afterEach(() => {
                vi.useRealTimers();
                document
                    .querySelectorAll('svg[data-geoleaf-sprite="profile"]')
                    .forEach((n) => n.remove());
            });

            it("un rendu plus récent n'est pas remplacé par l'ancien contenu", async () => {
                const control = LegendControl.create({}) as LegendInstance;
                control.addTo({ addControl: vi.fn(() => ({ remove: vi.fn() })) });
                control.updateMultiLayerContent([A]);
                await flush();
                control.updateMultiLayerContent([B]);
                await flush();
                mockRenderAccordion.mockClear();
                const svg = sprite();
                await vi.advanceTimersByTimeAsync(1000);
                await flush();
                const rendered = mockRenderAccordion.mock.calls.map(([, d]) => d.layerId);
                expect(rendered).not.toContain("a");
                expect(rendered).toContain("b");
                svg.remove();
            });

            it("le contrôle retiré, le nouvel essai ne rend rien", async () => {
                const control = LegendControl.create({}) as LegendInstance;
                control.addTo({ addControl: vi.fn(() => ({ remove: vi.fn() })) });
                control.updateMultiLayerContent([A]);
                await flush();
                control.remove();
                mockRenderAccordion.mockClear();
                sprite();
                await vi.advanceTimersByTimeAsync(1000);
                await flush();
                expect(mockRenderAccordion).not.toHaveBeenCalled();
            });
        });

        it("updateMultiLayerContent clears body and calls renderAccordion per entry", async () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({}) as LegendInstance;
            control.addTo(mockAdapter);
            const entries = [
                { layerId: "l1", label: "Layer 1", sections: [] },
                { layerId: "l2", label: "Layer 2", sections: [] },
            ];
            control.updateMultiLayerContent(entries);
            await Promise.resolve();
            expect(mockClearElementFast).toHaveBeenCalled();
            expect(mockRenderAccordion).toHaveBeenCalledTimes(2);
        });
    });

    // create() returns an adapter-agnostic control instance (plain object).
    it("create returns a valid control instance", () => {
        const ctrl = LegendControl.create({}) as LegendInstance;
        expect(ctrl).not.toBeNull();
        expect(ctrl._glOptions).toBeDefined();
    });

    it("updateMultiLayerContent runs ensureSpriteLoaded callback", async () => {
        const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
        const control = LegendControl.create({}) as LegendInstance;
        control.addTo(mockAdapter);
        const entries = [{ layerId: "l1", label: "L1", sections: [] }];
        control.updateMultiLayerContent(entries);
        await Promise.resolve();
        expect(mockRenderAccordion).toHaveBeenCalled();
    });

    describe("branches supplémentaires", () => {
        it("collapsible: true — toggle créé et _toggleCollapsed déclenché", () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({
                title: "T",
                collapsible: true,
            }) as LegendInstance;
            control.addTo(mockAdapter);
            const toggle = (control._container as HTMLElement).querySelector<HTMLElement>(
                ".gl-map-legend__toggle"
            );
            expect(toggle).not.toBeNull();
            (toggle as HTMLElement).click();
            expect(
                (control._container as HTMLElement).classList.contains("gl-map-legend--collapsed")
            ).toBe(true);
            expect(control._glOptions.collapsed).toBe(true);
            (toggle as HTMLElement).click();
            expect(
                (control._container as HTMLElement).classList.contains("gl-map-legend--collapsed")
            ).toBe(false);
        });

        it("show() sans container — pas d'erreur", () => {
            const control = LegendControl.create({}) as LegendInstance;
            expect(() => control.show()).not.toThrow();
        });

        it("hide() sans container — pas d'erreur", () => {
            const control = LegendControl.create({}) as LegendInstance;
            expect(() => control.hide()).not.toThrow();
        });

        it("updateMultiLayerContent avant onAdd — retour immédiat", () => {
            const control = LegendControl.create({}) as LegendInstance;
            expect(() => control.updateMultiLayerContent([])).not.toThrow();
            expect(mockRenderAccordion).not.toHaveBeenCalled();
        });

        it("opts.collapsed: true — container reçoit la classe collapsed", () => {
            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({ collapsed: true }) as LegendInstance;
            control.addTo(mockAdapter);
            expect(
                (control._container as HTMLElement).classList.contains("gl-map-legend--collapsed")
            ).toBe(true);
        });

        it("updateMultiLayerContent: Log.error si renderAccordion absent", () => {
            const savedFn = lrMod.LegendRenderer.renderAccordion;
            // Remove renderAccordion so typeof check fails inside _updateMultiLayerLegendContent
            lrMod.LegendRenderer.renderAccordion = null as never;

            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({}) as LegendInstance;
            control.addTo(mockAdapter);
            control.updateMultiLayerContent([]);

            expect(Log.error).toHaveBeenCalledWith(
                "[Legend] Renderer.renderAccordion not available"
            );
            lrMod.LegendRenderer.renderAccordion = savedFn;
        });

        it("ensureSpriteLoaded: no sprite → callback(false) then late re-render after 1s", async () => {
            vi.useFakeTimers();
            // No sprite in the DOM → the (mocked) injector resolves without adding
            // one → callback(false) → "No SVG sprite found" + a 1s retry.
            document.body.innerHTML = "";

            const mockAdapter = { addControl: vi.fn(() => ({ remove: vi.fn() })) };
            const control = LegendControl.create({}) as LegendInstance;
            control.addTo(mockAdapter);
            control.updateMultiLayerContent([{ layerId: "l1", label: "L1", sections: [] }]);
            // Flush the injector's awaited promise so the (false) callback runs and
            // schedules the 1s retry.
            await Promise.resolve();
            await Promise.resolve();

            // The sprite arrives late; the 1s retry finds it → Log.info + re-render.
            document.body.innerHTML = '<svg data-geoleaf-sprite="profile"></svg>';
            vi.advanceTimersByTime(1100);

            expect(Log.debug).toHaveBeenCalledWith(expect.stringContaining("No SVG sprite found"));
            expect(Log.info).toHaveBeenCalledWith(expect.stringContaining("Sprite loaded late"));

            vi.useRealTimers();
        });
    });
});
