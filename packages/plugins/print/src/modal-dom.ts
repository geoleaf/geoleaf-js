/*!
 * @geoleaf-plugins/print — Preview modal DOM (PLUGINS S6)
 *
 * Builds the content of the preview modal and hands back typed references to
 * every node the interaction layer needs. Structure only, and no frame: the
 * overlay, the dialog panel, its name, the focus trap and the return of the
 * focus are the shared modal shell's, which `modal-open.ts` mounts this content
 * in. Everything semantic (close, recompose, export) is wired there too.
 *
 * Ids and class names are contractual: `geoleaf-print.css` and the test suite
 * both address the modal through them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type { PrintConfig } from "./config.js";
import type { PrintFlowOptions } from "./types.js";
import { profileTitle } from "./default-title.js";
import { formatScaleDenominator } from "./scale-format.js";

// `_el` was the 4th copy of the same helper (measure, print/internal,
// field-renderer); it now comes from the shared package, under its local name.
import { createEl as _el, getGeoLeaf } from "@geoleaf/host-runtime";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A checkbox and its wrapping label — the label carries the layout, the input the state. */
export interface CheckboxRef {
    label: HTMLLabelElement;
    input: HTMLInputElement;
}

/** Typed handles on every node the modal's behaviour needs. */
export interface ModalDom {
    /** The children of the dialog panel, in order: header, body, status line, footer. */
    parts: HTMLElement[];
    /** The heading — the dialog's accessible name. */
    heading: HTMLHeadingElement;
    closeBtn: HTMLButtonElement;
    titleInput: HTMLInputElement;
    previewImg: HTMLImageElement;
    spinner: HTMLDivElement;
    /** Says that the page is being drawn to who does not see the spinner; empty otherwise. */
    drawing: HTMLElement;
    legend: CheckboxRef;
    scale: CheckboxRef;
    north: CheckboxRef;
    /** Only built when plugin-measure is loaded. */
    annot: CheckboxRef | null;
    descArea: HTMLTextAreaElement;
    redefineBtn: HTMLButtonElement;
    formatSelect: HTMLSelectElement;
    exportButtons: Array<{ format: string; btn: HTMLButtonElement }>;
    /** Where an export that produced nothing says why — announced, the modal staying open. */
    status: HTMLDivElement;
}

/**
 * Puts a picture in the preview, and the image into the wrapper the first time — before
 * the spinner, which overlays it.
 *
 * @param dom The modal's elements.
 * @param src The composed page, as a data URL.
 */
export function showPreview(dom: Pick<ModalDom, "previewImg" | "spinner">, src: string): void {
    dom.previewImg.src = src;
    if (!dom.previewImg.isConnected) dom.spinner.before(dom.previewImg);
}

/** Inputs needed to lay out the modal — no map state, no session. */
interface ModalDomInputs {
    getLabel: (key: string) => string;
    config: PrintConfig;
    opts: PrintFlowOptions;
    /** Scale denominator locked by the emprise step, shown read-only in the footer. */
    lockedScale: number;
    currentFormat: string;
    /** Whether the core legend module is available — hides the legend checkbox when not. */
    hasLegend: boolean;
    /** Whether plugin-measure is loaded — gates the annotations checkbox entirely. */
    hasMeasure: boolean;
}

function _buildHeader(getLabel: ModalDomInputs["getLabel"]) {
    const header = _el("div", "gl-print-modal__header");
    const heading = _el("h2", "gl-print-modal__title");
    heading.textContent = getLabel("print.modal.title");
    const closeBtn = _el("button", "gl-print-modal__close", {
        "aria-label": getLabel("print.modal.close"),
        type: "button",
    });
    closeBtn.textContent = "×";
    header.appendChild(heading);
    header.appendChild(closeBtn);
    return { header, heading, closeBtn };
}

function _buildCheckbox(id: string, label: string, checked: boolean): CheckboxRef {
    const lbl = _el("label", "gl-print-check-label", { for: id });
    const inp = _el("input", "gl-print-check-input", { type: "checkbox", id });
    inp.checked = checked;
    lbl.appendChild(inp);
    lbl.append(` ${label}`);
    return { label: lbl, input: inp };
}

/** Title text field + its label, wrapped in a form group. */
function _buildTitleField(getLabel: ModalDomInputs["getLabel"], value: string) {
    const wrap = _el("div", "gl-print-form-group");
    const label = _el("label", "gl-print-form-label", { for: "gl-print-title" });
    label.textContent = getLabel("print.modal.field.title");
    const input = _el("input", "gl-print-form-input", {
        id: "gl-print-title",
        type: "text",
        maxlength: "120",
    });
    input.value = value;
    wrap.appendChild(label);
    wrap.appendChild(input);
    return { wrap, input };
}

/** Description textarea + its label, wrapped in a form group. */
function _buildDescField(getLabel: ModalDomInputs["getLabel"]) {
    const wrap = _el("div", "gl-print-form-group");
    const label = _el("label", "gl-print-form-label", { for: "gl-print-desc" });
    label.textContent = getLabel("print.modal.field.description");
    const area = _el("textarea", "gl-print-form-input gl-print-desc", {
        id: "gl-print-desc",
        rows: "2",
    });
    wrap.appendChild(label);
    wrap.appendChild(area);
    return { wrap, area };
}

/**
 * Preview image plus the spinner overlaid on it. The image is built here but enters the
 * wrapper with its first picture (`showPreview`): an `<img>` without `src` is invalid HTML,
 * and a placeholder `src` would claim a preview that is not there yet.
 */
function _buildPreview() {
    const wrap = _el("div", "gl-print-preview-wrap");
    const img = _el("img", "gl-print-preview-img");
    img.alt = "";
    const spinner = _el("div", "gl-print-spinner");
    spinner.appendChild(_el("div", "gl-print-spinner__icon"));
    spinner.style.display = "none";
    wrap.appendChild(spinner);
    const drawing = _el("span", "gl-sr-only", { role: "status" });
    wrap.appendChild(drawing);
    return { wrap, img, spinner, drawing };
}

/**
 * The four overlay checkboxes, grouped under one legend; `annot` is null when plugin-measure
 * is absent.
 */
function _buildChecks(inputs: ModalDomInputs) {
    const { getLabel, config, opts } = inputs;
    const wrap = _el("fieldset", "gl-print-checks");
    const legendEl = _el("legend", "gl-print-checks__legend");
    legendEl.textContent = getLabel("print.modal.options");
    wrap.appendChild(legendEl);

    const legend = _buildCheckbox(
        "gl-print-chk-legend",
        getLabel("print.modal.check.legend"),
        opts.includeLegend ?? config.includeLegend
    );
    if (!inputs.hasLegend) legend.label.style.display = "none";

    const scale = _buildCheckbox(
        "gl-print-chk-scale",
        getLabel("print.modal.check.scale"),
        opts.includeScale ?? config.includeScale
    );
    const north = _buildCheckbox(
        "gl-print-chk-north",
        getLabel("print.modal.check.northArrow"),
        opts.includeNorthArrow ?? config.includeNorthArrow
    );
    const annot = inputs.hasMeasure
        ? _buildCheckbox(
              "gl-print-chk-annot",
              getLabel("print.modal.check.annotations"),
              (opts.includeAnnotations ?? config.includeAnnotations) !== false
          )
        : null;

    wrap.appendChild(legend.label);
    wrap.appendChild(scale.label);
    wrap.appendChild(north.label);
    if (annot) wrap.appendChild(annot.label);

    return { wrap, legend, scale, north, annot };
}

/** Footer: locked scale + format selector on the left, export buttons on the right. */
/** The label a registered exporter declared — read off `GeoLeaf.Print`, like the exporter. */
function exporterLabel(format: string): string | undefined {
    return (
        getGeoLeaf()?.Print as { _getExporterMeta?(f: string): { label?: string } } | undefined
    )?._getExporterMeta?.(format)?.label;
}

function _buildFooter(inputs: ModalDomInputs) {
    const { getLabel, config, lockedScale, currentFormat } = inputs;
    const footer = _el("div", "gl-print-modal__footer");

    const footerLeft = _el("div", "gl-print-footer-left");
    const scaleLocked = _el("span", "gl-print-scale-locked");
    scaleLocked.title = getLabel("print.modal.scaleLocked");
    // The padlock is drawn, the words are read: a screen reader said « padlock » and left the
    // scale's meaning to the eye (RGAA 13.5).
    const padlock = _el("span", "", { "aria-hidden": "true" });
    padlock.textContent = "🔒 ";
    const spoken = _el("span", "gl-sr-only");
    spoken.textContent = `${getLabel("print.aria.scaleLocked")} `;
    scaleLocked.append(padlock, spoken, `1:${formatScaleDenominator(lockedScale)}`);
    footerLeft.appendChild(scaleLocked);

    // `title` beside `aria-label`: a field named by `aria-label` alone has a label no one sees
    // (RGAA 11.1.3); the tooltip shows it to the pointer, which is the technique the test accepts.
    const formatSelect = _el("select", "gl-print-format-select", {
        "aria-label": getLabel("print.modal.format"),
        title: getLabel("print.modal.format"),
    });
    (config.availableFormats ?? ["A4", "A3"]).forEach((fmt) => {
        const opt = _el("option", "", { value: fmt });
        opt.textContent = fmt;
        if (fmt === currentFormat) opt.selected = true;
        formatSelect.appendChild(opt);
    });
    footerLeft.appendChild(formatSelect);
    footer.appendChild(footerLeft);

    const footerRight = _el("div", "gl-print-footer-right");
    const exportButtons = (config.exportFormats ?? ["pdf", "jpg"]).map((format) => {
        const btn = _el("button", `gl-print-btn gl-print-btn--${format}`, { type: "button" });
        // A third-party format: the label its exporter declared, else the format in capitals —
        // never the raw `print.btn.<format>` key the dictionary does not carry.
        const key = `print.btn.${format}`;
        const label = getLabel(key);
        btn.textContent =
            label && label !== key ? label : (exporterLabel(format) ?? format.toUpperCase());
        footerRight.appendChild(btn);
        return { format, btn };
    });
    footer.appendChild(footerRight);

    return { footer, formatSelect, exportButtons };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Id given to the modal's overlay — also used to evict a stale modal before opening a new one. */
export const MODAL_ID = "gl-print-modal";

/**
 * Builds the content of the modal, detached from the document.
 * The caller mounts it in the modal shell and wires every semantic listener.
 */
export function buildModalDom(inputs: ModalDomInputs): ModalDom {
    const { getLabel, config, opts } = inputs;

    const { header, heading, closeBtn } = _buildHeader(getLabel);

    const body = _el("div", "gl-print-modal__body");
    const title = _buildTitleField(getLabel, opts.title ?? (config.title || profileTitle()));
    const preview = _buildPreview();
    const checks = _buildChecks(inputs);
    const desc = _buildDescField(getLabel);

    const redefineBtn = _el("button", "gl-print-redefine", { type: "button" });
    redefineBtn.textContent = getLabel("print.modal.redefineExtent");

    body.appendChild(title.wrap);
    body.appendChild(preview.wrap);
    body.appendChild(checks.wrap);
    body.appendChild(desc.wrap);
    body.appendChild(redefineBtn);
    body.appendChild(_el("hr", "gl-print-separator"));

    const { footer, formatSelect, exportButtons } = _buildFooter(inputs);

    const status = _el("div", "gl-print-status", { role: "status", "aria-live": "polite" });
    status.hidden = true;

    return {
        parts: [header, body, status, footer],
        heading,
        closeBtn,
        titleInput: title.input,
        previewImg: preview.img,
        spinner: preview.spinner,
        drawing: preview.drawing,
        legend: checks.legend,
        scale: checks.scale,
        north: checks.north,
        annot: checks.annot,
        descArea: desc.area,
        redefineBtn,
        formatSelect,
        exportButtons,
        status,
    };
}
