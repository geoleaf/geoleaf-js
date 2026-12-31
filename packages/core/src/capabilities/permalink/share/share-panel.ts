/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The « share this view » panel: the link of the view, a button that copies it, its QR code.
 *
 * It follows the map while it is open: the link shown is always the view on screen.
 */
import { DOMSecurity } from "../../../kernel/security/index.js";
import { announce } from "../../../kernel/shared/index.js";
import { registerPanelPane } from "../../../kernel/ui/index.js";
import type { IMapAdapter } from "../../../contracts/map-adapter.contract.ts";
import { getLabel } from "../../../utils/i18n/i18n.js";
import { buildShareUrl } from "./share-link.js";
import { generateQrSvg } from "./share-qr.js";

/** Identifier of the pane, as `GeoLeaf.UI.openPane` takes it. */
export const SHARE_PANE = "share";

const PANEL_CLASS = "gl-share";

/** The link is read again this long after the map stopped: the view is written to it first. */
const SETTLE_MS = 500;

/** SVG tags allowed when sanitizing the QR markup from `qrcode-generator`. */
const QR_ALLOWED_TAGS = ["svg", "path", "rect", "g", "defs"];

let _map: IMapAdapter | null = null;
let _panel: HTMLElement | null = null;
let _refresh: () => void = () => undefined;
let _isOpen = false;
let _timer: ReturnType<typeof setTimeout> | undefined;

function _createLinkRow(url: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "gl-share__link-row";
    const input = document.createElement("input");
    input.type = "text";
    input.className = "gl-share__link";
    input.readOnly = true;
    input.value = url;
    input.setAttribute("aria-label", getLabel("share.modal.url"));
    // `title` too: a field named by `aria-label` alone has a label no sighted user reads (RGAA
    // 11.1.3); the tooltip is the technique the test accepts.
    input.title = getLabel("share.modal.url");
    input.addEventListener("focus", () => input.select());
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "gl-share__copy";
    copyBtn.textContent = getLabel("share.modal.copy");
    copyBtn.addEventListener("click", () => {
        _handleCopy(input, copyBtn).catch(() => {
            // _handleCopy already renders its own failure state in the button.
        });
    });
    row.appendChild(input);
    row.appendChild(copyBtn);
    return row;
}

async function _handleCopy(input: HTMLInputElement, btn: HTMLButtonElement): Promise<void> {
    const url = input.value;
    let isCopied = false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(url);
            isCopied = true;
        }
    } catch {
        // Fall through to legacy fallback below
    }
    if (!isCopied) {
        // Legacy fallback for older browsers / non-secure contexts
        input.focus();
        input.select();
        try {
            isCopied = document.execCommand("copy");
        } catch {
            isCopied = false;
        }
    }
    const restoreLabel = btn.textContent;
    btn.textContent = isCopied
        ? getLabel("share.modal.copied")
        : getLabel("share.modal.copy_failed");
    // A screen reader does not re-read a button whose text changed: say the outcome.
    announce(btn.textContent, {
        politeness: isCopied ? "polite" : "assertive",
        key: "share:copy",
    });
    btn.classList.toggle("gl-is-success", isCopied);
    btn.classList.toggle("gl-is-error", !isCopied);
    setTimeout(() => {
        btn.textContent = restoreLabel;
        btn.classList.remove("gl-is-success", "gl-is-error");
    }, 2000);
}

function _createQrSection(url: string): HTMLElement {
    const section = document.createElement("div");
    section.className = "gl-share__qr";
    const showBtn = document.createElement("button");
    showBtn.type = "button";
    showBtn.className = "gl-share__qr-btn";
    showBtn.textContent = getLabel("share.modal.show_qr");
    const container = document.createElement("div");
    container.className = "gl-share__qr-container";

    // ⚠️ The button is never `disabled` while loading, and the focus leaves it BEFORE it is
    // hidden: a focused control that becomes disabled or hidden drops the focus to <body>,
    // and the next tabs started again from the top of the page. `aria-disabled` + a flag block a
    // second click instead; once the code is drawn, the focus goes to the copy button.
    let isLoading = false;
    const showQr = async () => {
        if (isLoading) return;
        isLoading = true;
        showBtn.setAttribute("aria-disabled", "true");
        showBtn.textContent = getLabel("share.modal.qr_loading");
        try {
            const svg = await generateQrSvg(url);
            DOMSecurity.setSafeHTML(container, svg, QR_ALLOWED_TAGS);
            // ONE named image: the SVG's rectangles mean nothing read one by one.
            container.setAttribute("role", "img");
            container.setAttribute("aria-label", getLabel("aria.share.qr"));
            if (document.activeElement === showBtn) {
                section.parentElement?.querySelector<HTMLElement>(".gl-share__copy")?.focus();
            }
            showBtn.style.display = "none";
        } catch {
            isLoading = false;
            showBtn.removeAttribute("aria-disabled");
            showBtn.textContent = getLabel("share.modal.qr_failed");
        }
    };
    // Sync wrapper — a listener must return void. `showQr` try/catches its whole
    // body and renders the failure in the button itself, so it cannot reject.
    showBtn.addEventListener("click", () => {
        void showQr();
    });

    section.appendChild(showBtn);
    section.appendChild(container);
    return section;
}

function _fill(panel: HTMLElement): void {
    let shown = "";
    _refresh = () => {
        const url = buildShareUrl();
        if (url === shown) return;
        shown = url;
        const hint = document.createElement("p");
        hint.className = "gl-share__hint";
        hint.textContent = getLabel("share.modal.title");
        panel.replaceChildren(hint, _createLinkRow(url), _createQrSection(url));
    };
    _refresh();
}

/** Nothing is redrawn under the user's hands: a link being selected stays as it is. */
function _onMoveEnd(): void {
    clearTimeout(_timer);
    _timer = setTimeout(() => {
        if (!_panel?.contains(document.activeElement)) _refresh();
    }, SETTLE_MS);
}

function _onOpen(): void {
    if (!_panel) {
        _panel = document.createElement("div");
        _panel.className = PANEL_CLASS;
        document.body.append(_panel);
    }
    _fill(_panel);
    if (!_isOpen) _map?.on("moveend", _onMoveEnd);
    _isOpen = true;
}

function _onClose(): void {
    clearTimeout(_timer);
    if (_isOpen) _map?.off("moveend", _onMoveEnd);
    _isOpen = false;
}

/** Whether the panel is shown. */
export function isSharePanelOpen(): boolean {
    return _isOpen;
}

/** Declares the panel to the interface. */
export function mountSharePanel(map: IMapAdapter): void {
    _map = map;
    registerPanelPane({
        id: SHARE_PANE,
        labelKey: "share.toolbar.button",
        selector: `.${PANEL_CLASS}`,
        onOpen: _onOpen,
        onClose: _onClose,
    });
}

/** Takes the panel away. */
export function unmountSharePanel(): void {
    _onClose();
    _panel?.remove();
    _panel = null;
    _map = null;
}
