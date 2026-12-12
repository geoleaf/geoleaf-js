/*!
 * @geoleaf-plugins/studio — adding a basemap without writing its entry by hand
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Above the `basemaps` form, two ways to add an entry: a preset, shown with its attribution and
 * its licence; or what the user has in hand — a tile template, a style, a PMTiles archive, or a
 * WMS or WMTS service, whose layers the studio reads for the user to pick from. The entry is
 * then a plain element of the form below, edited like any other.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { BasemapChoice } from "../domain/basemap.js";
import { checkUrl } from "../domain/url-policy.js";
import { PRESETS } from "../providers/providers.js";
import type { Notice } from "../services/import.js";

import type { ImportReport } from "./data-tab.js";
import { type Picks, type ReadService, servicePicks } from "./service-picks.js";
import { labelWith, textEl as text } from "./dom.js";
import {
    button,
    field,
    keyWarnings,
    outcomeList,
    select,
    tieTo,
    translated,
} from "./form-parts.js";

/** What the wizard shows. */
export interface BasemapWizardView {
    readonly report: ImportReport | null;
    readonly busy: boolean;
    readonly service: ReadService | null;
}

/** What the wizard asks for. */
export type BasemapAction =
    | { readonly type: "preset"; readonly id: string }
    | {
          readonly type: "add";
          readonly choice: BasemapChoice;
          readonly label: string;
          readonly attribution: string;
          readonly warnings: Notice[];
      }
    | { readonly type: "read"; readonly url: string; readonly kind: "wms" | "wmts" }
    | { readonly type: "refuse"; readonly reason: Notice };

const KINDS = ["xyz", "style", "pmtiles", "wms", "wmts"] as const;
type Kind = (typeof KINDS)[number];
const ID = "gl-studio-bm";

/**
 * Adds the basemap wizard to the `basemaps` tab.
 *
 * @param panel - The tab.
 * @param view - What to show.
 * @param act - Runs what the wizard asks for.
 */
export function renderBasemapWizard(
    panel: HTMLElement,
    view: BasemapWizardView,
    act: (action: BasemapAction) => void
): void {
    const box = createEl("section", "gl-studio-wizard", { "aria-labelledby": `${ID}-title` });
    const title = text("h3", "gl-studio-subtitle", labelWith("studio.basemap.title"));
    title.id = `${ID}-title`;
    box.append(title, presetForm(view, act), manualForm(view, act));
    const outcome = outcomeList(`${ID}-outcome`, view.report);
    box.append(outcome);
    const url = box.querySelector<HTMLInputElement>(`#${ID}-url`);
    if (url) tieTo(url, outcome, view.report);
    if (view.busy) box.setAttribute("aria-busy", "true");
    panel.append(box);
}

function presetForm(view: BasemapWizardView, act: (a: BasemapAction) => void): HTMLElement {
    const form = createEl("form", "gl-studio-form", { id: `${ID}-preset` });
    const list = select(
        `${ID}-preset-id`,
        "studio.basemap.preset",
        PRESETS.map((p) => [p.id, p.label] as const)
    );
    const terms = createEl("p", "gl-studio-help", { id: `${ID}-preset-terms` });
    const show = (): void => {
        const preset = PRESETS.find((p) => p.id === list.input.value);
        terms.textContent = preset
            ? labelWith("studio.basemap.terms", {
                  attribution: preset.attribution,
                  licence: licenceOf(preset),
              })
            : "";
    };
    list.input.setAttribute("aria-describedby", terms.id);
    list.input.addEventListener("change", show);
    show();
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        act({ type: "preset", id: list.input.value });
    });
    form.append(
        list.row,
        terms,
        button("studio.basemap.addPreset", view.busy, () => undefined, "submit")
    );
    return form;
}

function manualForm(view: BasemapWizardView, act: (a: BasemapAction) => void): HTMLElement {
    const form = createEl("form", "gl-studio-form", { id: `${ID}-manual` });
    const kind = select(
        `${ID}-kind`,
        "studio.basemap.kind",
        translated(KINDS, "studio.basemap.kind.")
    );
    const url = field(`${ID}-url`, "studio.basemap.url", "url");
    const label = field(`${ID}-label`, "studio.basemap.label", "text");
    const attribution = field(`${ID}-attribution`, "studio.basemap.attribution", "text");
    const service = view.service;
    if (service) {
        kind.input.value = service.kind;
        url.input.value = service.url;
    }
    const read = button("studio.basemap.read", view.busy, () => {
        const checked = checkUrl(url.input.value, "https");
        const k = kind.input.value as Kind;
        if (!checked.ok) return act({ type: "refuse", reason: { key: checked.reason } });
        if (k === "wms" || k === "wmts") act({ type: "read", url: checked.url, kind: k });
    });
    const picks = service ? servicePicks(ID, service) : null;
    const sync = (): void => {
        const k = kind.input.value as Kind;
        read.hidden = k !== "wms" && k !== "wmts";
        if (picks) picks.box.hidden = !service || service.kind !== k;
    };
    kind.input.addEventListener("change", sync);
    sync();
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const checked = checkUrl(url.input.value, "https");
        if (!checked.ok) return act({ type: "refuse", reason: { key: checked.reason } });
        const k = kind.input.value as Kind;
        // Layers read from one address are never written under another.
        const read = (k === "wms" || k === "wmts") && service?.url === checked.url ? service : null;
        const choice = choiceOf(k, checked.url, read ? picks : null, read);
        if (!choice) return act({ type: "refuse", reason: { key: "studio.basemap.readFirst" } });
        act({
            type: "add",
            choice,
            label: label.input.value.trim(),
            attribution: attribution.input.value.trim(),
            warnings: keyWarnings(checked.url),
        });
    });
    form.append(kind.row, url.row, read, ...(picks ? [picks.box] : []), label.row, attribution.row);
    form.append(button("studio.basemap.add", view.busy, () => undefined, "submit"));
    return form;
}

function choiceOf(
    kind: Kind,
    url: string,
    picks: Picks | null,
    service: ReadService | null
): BasemapChoice | null {
    switch (kind) {
        case "xyz":
        case "style":
        case "pmtiles":
            return { kind, url };
        case "wms":
            return picks?.layer.value && picks.format.value
                ? { kind, url, layers: picks.layer.value, format: picks.format.value }
                : null;
        case "wmts":
            return service && picks?.layer.value && picks.format.value && picks.matrixSet?.value
                ? {
                      kind,
                      url: service.capabilitiesUrl,
                      layer: picks.layer.value,
                      format: picks.format.value,
                      tileMatrixSet: picks.matrixSet.value,
                  }
                : null;
    }
}

/**
 * A preset's licence in the author's language: the data file holds it once, in English; a
 * translation, when the dictionary has one for the preset, replaces it.
 */
function licenceOf(preset: { readonly id: string; readonly licence: string }): string {
    return tLabel(`studio.basemap.licence.${preset.id}`, preset.licence);
}
