/**
 * Tests for keyboard-tools.ts — which run a tool activated from the keyboard gets.
 *
 * A creation tool draws through the core's pointer; the select tool opens the entity whose
 * information is shown, then its vertex panel. Without the capability, or with no entity
 * shown, the tool is armed as for a pointer — the caller is told so.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const _draw = vi.fn();
const _openPanel = vi.fn();
const _notify = vi.fn();
const _warnMissing = vi.fn();
let _access: object | null = {};
let _shown: { layerId: string; featureId: string | number } | null = null;

vi.mock("@geoleaf/host-runtime", () => ({
    getGeoLeaf: () => ({ FeatureInfo: { getOpenFeature: () => _shown } }),
    getMapAccess: () => _access,
    MAP_ACCESS_CAPABILITY: "map-access",
    warnCapabilityMissing: (...a: unknown[]) => _warnMissing(...a),
}));
vi.mock("../events.js", () => ({ adapterCallbacks: { onFinish: vi.fn() } }));
vi.mock("../internal.js", async (actual) => ({
    ...(await actual<typeof import("../internal.js")>()),
    _getLabel: (k: string) => k,
    _notify: (...a: unknown[]) => _notify(...a),
}));
vi.mock("../drawing/keyboard-draw.js", () => ({
    drawsWithKeyboard: (t: string) => ["point", "line", "polyline", "polygon"].includes(t),
    drawWithKeyboard: (...a: unknown[]) => _draw(...a),
    stopKeyboardDraw: vi.fn(),
}));
vi.mock("../selection/keyboard-move.js", () => ({
    openGeometryPanel: (...a: unknown[]) => _openPanel(...a),
    closeGeometryPanel: vi.fn(),
}));

const { runKeyboardTool } = await import("../keyboard-tools.js");
const { activatedByKey } = await import("../internal.js");
import type { TerraDrawAdapterInstance } from "../drawing/terra-draw-adapter.js";

const adapter = { setMode: vi.fn() } as unknown as TerraDrawAdapterInstance;
const opener = document.createElement("button");

function deps() {
    return {
        editExisting: vi.fn(() => Promise.resolve(true)),
        giveBack: vi.fn(),
        leaveSelect: vi.fn(),
    };
}

afterEach(() => {
    vi.clearAllMocks();
    _access = {};
    _shown = null;
});

describe("a creation tool", () => {
    it("draws through the pointer, no pointer mode armed underneath", () => {
        const d = deps();
        expect(runKeyboardTool(adapter, "polygon", opener, d)).toBe(true);
        expect(adapter.setMode).toHaveBeenCalledWith(null);
        expect(_draw).toHaveBeenCalledWith(
            _access,
            adapter,
            expect.anything(),
            "polygon",
            d.giveBack,
            opener
        );
    });

    it("is armed as for a pointer without the capability, and says why", () => {
        _access = null;
        expect(runKeyboardTool(adapter, "line", opener, deps())).toBe(false);
        expect(_warnMissing).toHaveBeenCalledWith("editor", "map-access");
        expect(_draw).not.toHaveBeenCalled();
    });
});

describe("the select tool", () => {
    it("opens the entity shown, then its vertices", async () => {
        _shown = { layerId: "parcels", featureId: 42 };
        const d = deps();
        expect(runKeyboardTool(adapter, "select", opener, d)).toBe(true);
        expect(d.editExisting).toHaveBeenCalledWith("parcels", "42");
        await vi.waitFor(() => expect(_openPanel).toHaveBeenCalledTimes(1));
        expect(_openPanel.mock.calls[0]?.[0]).toMatchObject({
            onDone: d.leaveSelect,
            returnFocusTo: opener,
        });
    });

    it("🛑 an entity shown without an identity is not opened under a made-up one", () => {
        // The panel can show an entity that carries no id: `String(undefined)` then asked the
        // editor for the entity "undefined", and an empty id for the entity "".
        const d = deps();
        for (const featureId of ["", undefined, null]) {
            _shown = { layerId: "parcels", featureId: featureId as unknown as string };
            expect(runKeyboardTool(adapter, "select", opener, d)).toBe(false);
        }
        expect(d.editExisting).not.toHaveBeenCalled();
        expect(_notify).toHaveBeenCalledWith("info", "editor.keyboard.noOpenFeature");
    });

    it("says what to do first when no entity is shown", () => {
        const d = deps();
        expect(runKeyboardTool(adapter, "select", opener, d)).toBe(false);
        expect(_notify).toHaveBeenCalledWith("info", "editor.keyboard.noOpenFeature");
        expect(d.editExisting).not.toHaveBeenCalled();
    });

    it("says so when the entity shown cannot be opened", async () => {
        _shown = { layerId: "parcels", featureId: "f-1" };
        const d = deps();
        d.editExisting.mockResolvedValueOnce(false);
        runKeyboardTool(adapter, "select", opener, d);
        await vi.waitFor(() =>
            expect(_notify).toHaveBeenCalledWith("error", "editor.placement.editUnavailable")
        );
        expect(_openPanel).not.toHaveBeenCalled();
    });
});

describe("activatedByKey", () => {
    it("reads the focus a key leaves visible", () => {
        const el = document.createElement("button");
        el.matches = ((s: string) => s === ":focus-visible") as typeof el.matches;
        expect(activatedByKey(el)).toBe(true);
    });

    it("answers no when the engine does not know the selector", () => {
        const el = document.createElement("button");
        el.matches = (() => {
            throw new SyntaxError("unknown pseudo-class");
        }) as typeof el.matches;
        expect(activatedByKey(el)).toBe(false);
    });
});
