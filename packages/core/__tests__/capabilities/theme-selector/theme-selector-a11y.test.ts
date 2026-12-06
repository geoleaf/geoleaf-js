/**
 * The theme selector says which theme is on, and its arrows have a name.
 *
 * The active primary theme was marked by a class only: a screen reader heard a row of
 * identical buttons. The secondary arrows rendered a bare « ❮ » / « ❯ » glyph, which wins over
 * `title` in the accessible name computation, so each arrow was announced as its glyph. The
 * theme icon (often an emoji) was read before every label.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/utils/i18n/i18n.js", () => ({
    getLabel: (k: string) => k,
}));

import { _state } from "../../../src/capabilities/theme-selector/theme-selector-state.js";
import {
    createPrimaryUI,
    updateUIStatePrimary,
} from "../../../src/capabilities/theme-selector/theme-selector-primary.js";
import { createSecondaryUI } from "../../../src/capabilities/theme-selector/theme-selector-secondary.js";

const THEMES = [
    { id: "a", label: "Nature", icon: "🌳" },
    { id: "b", label: "Ville", icon: "🏙" },
] as never[];

afterEach(() => {
    _state.primaryContainer = null;
    _state.secondaryContainer = null;
    _state.dropdown = null;
    _state.config = null;
    _state.currentTheme = null;
    document.body.replaceChildren();
});

function primary(): HTMLElement {
    const host = document.createElement("div");
    document.body.appendChild(host);
    _state.primaryContainer = host;
    _state.primaryThemes = THEMES as never;
    _state.currentTheme = "a";
    _state.config = { primaryThemes: {} } as never;
    createPrimaryUI(async () => {});
    return host;
}

describe("sélecteur de thèmes — état et noms", () => {
    it("le thème actif est pressé, les autres non, et le suivi le met à jour", () => {
        const host = primary();
        const [a, b] = Array.from(host.querySelectorAll<HTMLElement>(".gl-theme-btn"));
        expect(a?.getAttribute("aria-pressed")).toBe("true");
        expect(b?.getAttribute("aria-pressed")).toBe("false");
        updateUIStatePrimary("b");
        expect(a?.getAttribute("aria-pressed")).toBe("false");
        expect(b?.getAttribute("aria-pressed")).toBe("true");
    });

    it("l'icône d'un thème n'est pas lue", () => {
        const host = primary();
        const icon = host.querySelector(".gl-theme-btn__icon");
        expect(icon?.getAttribute("aria-hidden")).toBe("true");
    });

    it("un thème est nommé par son libellé, même quand la feuille masque ce libellé", () => {
        // On a phone the label span is `display: none`: the name fell back to `title`, which
        // carries the DESCRIPTION — and two themes sharing one read the same.
        _state.primaryThemes = [
            { id: "a", label: "Administratif", icon: "🗺", description: "Données et villes" },
            { id: "b", label: "Environnement", icon: "🌍", description: "Données et villes" },
        ] as never;
        const host = document.createElement("div");
        document.body.appendChild(host);
        _state.primaryContainer = host;
        _state.currentTheme = "a";
        _state.config = { primaryThemes: {} } as never;
        createPrimaryUI(async () => {});
        const [a, b] = Array.from(host.querySelectorAll<HTMLElement>(".gl-theme-btn"));
        expect(a?.getAttribute("aria-label")).toBe("Administratif");
        expect(b?.getAttribute("aria-label")).toBe("Environnement");
        // The description stays what it is: a description, shown on hover.
        expect(a?.title).toBe("Données et villes");
    });

    it("les flèches secondaires sont nommées, leur glyphe est caché", () => {
        const host = document.createElement("div");
        document.body.appendChild(host);
        _state.secondaryContainer = host;
        _state.secondaryThemes = THEMES as never;
        _state.config = {
            secondaryThemes: { showNavigationButtons: true, placeholder: "—" },
        } as never;
        createSecondaryUI(
            async () => {},
            () => {},
            () => {}
        );
        const prev = host.querySelector(".gl-theme-nav--prev");
        const next = host.querySelector(".gl-theme-nav--next");
        expect(prev?.getAttribute("aria-label")).toBe("aria.themes.prev_title");
        expect(next?.getAttribute("aria-label")).toBe("aria.themes.next_title");
        expect(prev?.querySelector("[aria-hidden='true']")?.textContent).toBe("❮");
    });
});

/** A box at `left`, `width` px wide, for `getBoundingClientRect`. */
function box(left: number, width: number): DOMRect {
    return { left, right: left + width, top: 0, bottom: 30, width, height: 30 } as DOMRect;
}

describe("sélecteur de thèmes — le thème focalisé tient dans la barre", () => {
    // Narrower than its themes, the bar scrolls; Chrome leaves a half-visible button as is
    // when it takes the focus. WCAG 2.4.11 asks only that it is not hidden ENTIRELY — but a
    // theme cut at the edge is unreadable.
    it("un thème coupé au bord droit est ramené entier dans la barre", () => {
        const host = primary();
        const b = host.querySelectorAll<HTMLElement>(".gl-theme-btn")[1]!;
        host.getBoundingClientRect = () => box(400, 400);
        b.getBoundingClientRect = () => box(770, 100);
        host.scrollLeft = 0;
        b.dispatchEvent(new FocusEvent("focus"));
        expect(host.scrollLeft).toBe(70);
    });

    it("un thème coupé au bord gauche aussi, et un thème entier ne bouge rien", () => {
        const host = primary();
        const [a, b] = Array.from(host.querySelectorAll<HTMLElement>(".gl-theme-btn"));
        host.getBoundingClientRect = () => box(400, 400);
        host.scrollLeft = 50;
        a!.getBoundingClientRect = () => box(380, 100);
        a!.dispatchEvent(new FocusEvent("focus"));
        expect(host.scrollLeft).toBe(30);
        b!.getBoundingClientRect = () => box(500, 100);
        b!.dispatchEvent(new FocusEvent("focus"));
        expect(host.scrollLeft).toBe(30);
    });
});
