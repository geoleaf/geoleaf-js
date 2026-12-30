/**
 * @fileoverview Filter panel — accessible name and localisation.
 *
 * Two defects of the same origin: `panel/render.ts` hardcodes its chrome instead of asking
 * i18n, even though a complete `ui.filter_panel.*` namespace exists and is TRANSLATED IN ALL
 * SIX dictionaries. The translations were written and left unused.
 *
 *  1. **The name of the region**, for a screen reader. The visible title is the pane's: the
 *     label of the function in the menu.
 *
 *  2. **French served to every locale.** The heading and the buttons of the panel were French string literals. Nothing fails: the panel simply speaks
 *     French to a German user while `lang-de.ts` already carries the words. Same silent shape as the missing `feature-info.sidepanel.*` keys.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const getLabel = vi.fn<(key: string, ...args: string[]) => string>();

vi.mock("../../../src/utils/i18n/i18n.js", () => ({
    getLabel: (key: string, ...args: string[]) => getLabel(key, ...args),
}));

vi.mock("../../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { renderFilterPanel } from "../../../src/capabilities/filter/panel/render.js";

/** Stands in for the active dictionary: returns a marker so routing is observable. */
function dictionary(overrides: Record<string, string> = {}) {
    return (key: string, ...args: string[]) =>
        overrides[key] ?? `«${key}»${args.length ? `(${args})` : ""}`;
}

beforeEach(() => {
    getLabel.mockReset();
    getLabel.mockImplementation(dictionary());
});

describe("filter panel — chrome comes from the dictionary, not from literals", () => {
    it("asks i18n for the name of the region", () => {
        renderFilterPanel([]);
        expect(getLabel).toHaveBeenCalledWith("ui.filter_panel.title");
    });

    it("asks i18n for the way to clear", () => {
        renderFilterPanel([]);
        expect(getLabel.mock.calls.map(([k]) => k)).toContain("ui.filter_panel.clear_all");
    });
});
