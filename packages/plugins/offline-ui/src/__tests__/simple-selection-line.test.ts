/**
 * The field window's selection line — `cache/simple-selection-line.ts`.
 *
 * The simple body builds the layer table and hides it, so a short list — left by an early choice
 * of zone under 1.8.0, or chosen on purpose in the full window — applied there without a word and
 * without a way back.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { buildSelectionLine } from "../cache/simple-selection-line.js";
import { LS } from "../cache/layer-selector/core.js";
import en from "../lang/lang-en.js";

// The global the plugin reads, typed loosely: these doubles stand in for the core's facades.
const G = globalThis as unknown as { GeoLeaf?: any };
const dict = en as Record<string, string>;

let body: HTMLElement;
let table: HTMLElement;
let save: ReturnType<typeof vi.spyOn>;
let warn: ReturnType<typeof vi.spyOn>;
let savedI18n: unknown;

/** Plants a table: each layer ticked, unticked, or disabled. */
function rows(...states: ("on" | "off" | "disabled")[]) {
    table.innerHTML =
        states
            .map(
                (s, i) =>
                    `<input type="checkbox" data-layer-id="l${i}" ${s === "on" ? "checked" : s === "disabled" ? "disabled" : ""}>`
            )
            .join("") + '<input type="checkbox" data-basemap-id="sat">';
}

function mount() {
    const self: any = { _layersContent: table, _downloadBtn: document.createElement("button") };
    body.appendChild(self._downloadBtn);
    const refresh = buildSelectionLine(self, body);
    refresh();
    return { self, refresh, root: body.querySelector<HTMLElement>(".gl-cache-simple__selection")! };
}

beforeEach(() => {
    G.GeoLeaf = G.GeoLeaf ?? {};
    savedI18n = G.GeoLeaf.I18n;
    G.GeoLeaf.I18n = { getLabel: (key: string) => dict[key] ?? key };
    document.body.innerHTML = "";
    body = document.body.appendChild(document.createElement("div"));
    table = document.createElement("div");
    LS.init({}, table);
    save = vi.spyOn(LS, "saveSelection").mockResolvedValue(undefined);
    warn = vi.spyOn(LS, "updateWarning").mockResolvedValue(undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
    G.GeoLeaf.I18n = savedI18n;
});

describe("la ligne de sélection de la fenêtre de terrain", () => {
    test("liste partielle : le compte et le geste", () => {
        rows("on", "off", "off");
        const { root } = mount();
        expect(root.hidden).toBe(false);
        expect(root.textContent).toContain("1");
        expect(root.textContent).toContain("3");
        expect(root.querySelector("button")!.hidden).toBe(false);
    });

    test("liste vide : dite aussi", () => {
        rows("off", "off");
        expect(mount().root.hidden).toBe(false);
    });

    test("liste complète : rien n'est montré", () => {
        rows("on", "on");
        expect(mount().root.hidden).toBe(true);
    });

    test("cases désactivées (cache de profil éteint) : rien à proposer", () => {
        rows("disabled", "disabled");
        expect(mount().root.hidden).toBe(true);
    });

    test("tableau qui se remplit, ou qui n'a pas pu charger : aucun compte", async () => {
        rows("on", "off");
        const fill = LS.beginFill();
        const { root, refresh } = mount();
        expect(root.hidden, "compte sur un tableau partiel").toBe(true);
        fill.end(false);
        await fill.done;
        refresh();
        expect(root.hidden, "compte sur un tableau en échec").toBe(true);
    });

    test("une autre fenêtre a pris le sélecteur : sa liste n'est pas la sienne", () => {
        rows("on", "off");
        const { root, refresh } = mount();
        LS.init({}, document.createElement("div"));
        refresh();
        expect(root.hidden).toBe(true);
    });

    test("le geste coche les couches, pas les fonds, puis enregistre et réestime", async () => {
        rows("on", "off", "disabled");
        const { self, root } = mount();
        root.querySelector("button")!.click();
        await vi.waitFor(() => expect(warn).toHaveBeenCalled());

        const box = (id: string) =>
            table.querySelector<HTMLInputElement>(`[data-layer-id="${id}"]`)!;
        expect(box("l1").checked).toBe(true);
        expect(box("l2").checked, "une case désactivée est cochée").toBe(false);
        expect(table.querySelector<HTMLInputElement>("[data-basemap-id]")!.checked).toBe(false);
        expect(save).toHaveBeenCalledTimes(1);
        expect(root.hidden, "le résultat du geste n'est pas dit").toBe(false);
        expect(root.querySelector("button")!.hidden).toBe(true);
        expect(document.activeElement, "le focus est perdu").toBe(self._downloadBtn);
    });
});
