/**
 * Shim mock for @core/utils/dom-security
 * Provides stub implementations used in unit tests.
 */
import { vi } from "vitest";

const DOMSecurity = {
    createSVGIcon: vi.fn((width: number, height: number, _path?: string, _opts?: unknown) => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("width", String(width));
        svg.setAttribute("height", String(height));
        return svg;
    }),
    setSafeHTML: vi.fn((el: Element, html: string) => {
        el.textContent = html;
    }),
    clearElementFast: vi.fn((el: Element) => {
        while (el.firstChild) el.removeChild(el.firstChild);
    }),
    sanitizeText: vi.fn((text: unknown) => String(text)),
    sanitizeURL: vi.fn((url: unknown) => String(url)),
};

export { DOMSecurity };
