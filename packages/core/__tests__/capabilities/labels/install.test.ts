/**
 * Unit tests — capabilities/labels/install.ts (presets build, S2)
 *
 * Validates LABELS_INSTALLER: the declaration wiring (layer C), the
 * registerGlobals facade writes moved out of globals.ui.ts's setupUI (layer B),
 * and the createModule factory. These assertions replace the labels checks
 * removed from __tests__/globals/ui.test.ts.
 */

import { describe, expect, it } from "vitest";

const { LABELS_INSTALLER } = await import("../../../src/capabilities/labels/install.ts");
const { LABELS_CAPABILITY } = await import("../../../src/capabilities/labels/labels-capability.ts");
const { LabelsModule } = await import("../../../src/capabilities/labels/module.ts");
const { LabelButtonManager } =
    await import("../../../src/capabilities/labels/label-button-manager.ts");
const { LabelRenderer } = await import("../../../src/capabilities/labels/label-renderer.ts");
const { Labels } = await import("../../../src/api/geoleaf.labels.ts");

/** Calls the installer factory, throwing like the bare call would if it were absent. */
function createModule() {
    const create = LABELS_INSTALLER.createModule;
    if (!create) throw new TypeError("LABELS_INSTALLER.createModule is not a function");
    return create();
}

describe("LABELS_INSTALLER (capabilities/labels/install)", () => {
    it("exposes LABELS_CAPABILITY as its declaration", () => {
        expect(LABELS_INSTALLER.declaration).toBe(LABELS_CAPABILITY);
    });

    it("registerGlobals assigns the labels public facades (B6, ex-setupUI)", () => {
        const gl: Record<string, unknown> = {};
        LABELS_INSTALLER.registerGlobals(gl);
        expect(gl._LabelButtonManager).toBe(LabelButtonManager);
        expect(gl._LabelRenderer).toBe(LabelRenderer);
        expect(gl.Labels).toBe(Labels);
    });

    it("registerGlobals is additive and idempotent", () => {
        const gl: Record<string, unknown> = { existing: 1 };
        LABELS_INSTALLER.registerGlobals(gl);
        LABELS_INSTALLER.registerGlobals(gl);
        expect(gl.existing).toBe(1);
        expect(gl.Labels).toBe(Labels);
    });

    it("createModule returns a fresh LabelsModule (id 'labels', deps ['geojson'])", () => {
        const m = createModule();
        expect(m).toBeInstanceOf(LabelsModule);
        expect(m.id).toBe("labels");
        expect(m.dependencies).toEqual(["geojson"]);
        expect(createModule()).not.toBe(m);
    });
});
