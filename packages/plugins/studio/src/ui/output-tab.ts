/*!
 * @geoleaf-plugins/studio — the validation and export tabs
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The two tabs that look at the whole profile. Validation lists what the last run found, errors
 * first, each line a link to the tab of its file that puts the focus on its field. Export says
 * whether the profile can leave the studio, and why not; it downloads the compiled archive and,
 * when the application serves its profiles from this origin, publishes them there.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { Finding } from "@geoleaf/profile-kit";
import { actionButton, labelWith, textEl as text } from "./dom.js";

/** What the validation tab shows. */
export interface ValidationView {
    /** The findings of the last run; `null` before the first. */
    readonly findings: readonly Finding[] | null;
    /** Whether a run is going on. */
    readonly running: boolean;
}

/** What the export tab shows. */
export interface ExportView {
    /** Errors of the last validation, which block the export; `null` before any run. */
    readonly errors: number | null;
    /** Whether the application serves its profiles from this origin, so publishing is offered. */
    readonly canPublish: boolean;
    /** The outcome of the last publication, line by line, if any. */
    readonly published?: readonly PublishLine[];
    /** Files the served profile no longer reads, offered for removal. */
    readonly orphans?: readonly string[];
    /** Whether an export or a publication is going on. */
    readonly running: boolean;
}

/** One line of a publication report. */
export interface PublishLine {
    readonly path: string;
    readonly ok: boolean;
}

/** What the two tabs ask for. */
export interface OutputIntents {
    readonly validate: () => void;
    /** Opens the tab of a finding's file, the focus on its field. */
    readonly reveal: (finding: Finding) => void;
    readonly exportZip: () => void;
    readonly publish: () => void;
    readonly removeOrphans: () => void;
}

function findingLine(finding: Finding, intents: OutputIntents): HTMLElement {
    const item = createEl("li", `gl-studio-finding gl-studio-finding--${finding.severity}`);
    const link = text("button", "gl-studio-link", finding.path + (finding.pointer ?? ""));
    link.type = "button";
    link.addEventListener("click", () => intents.reveal(finding));
    const what = labelWith(finding.key, { detail: finding.detail ?? "" });
    item.append(
        text("span", "gl-studio-finding__severity", tLabel(`studio.check.${finding.severity}`)),
        link,
        text("span", undefined, ` — ${what}`)
    );
    return item;
}

/**
 * Fills the validation tab.
 *
 * @param panel - The tab panel.
 * @param view - The last run.
 * @param intents - What its controls ask for.
 * @returns The button that runs a validation, to focus first.
 */
export function renderValidationTab(
    panel: HTMLElement,
    view: ValidationView,
    intents: OutputIntents
): HTMLElement {
    const run = actionButton("studio.validate.run", intents.validate, "gl-studio-btn");
    run.disabled = view.running;
    const status = createEl("p", "gl-studio-help");
    status.setAttribute("role", "status");
    panel.append(run, status);
    if (view.findings === null) {
        status.textContent = tLabel("studio.validate.never");
        return run;
    }
    const errors = view.findings.filter((f) => f.severity === "error");
    const warnings = view.findings.filter((f) => f.severity === "warning");
    status.textContent = labelWith("studio.validate.summary", {
        errors: String(errors.length),
        warnings: String(warnings.length),
    });
    if (view.findings.length === 0) return run;
    const list = createEl("ul", "gl-studio-findings");
    for (const finding of [...errors, ...warnings]) list.append(findingLine(finding, intents));
    panel.append(list);
    return run;
}

/**
 * Fills the export tab.
 *
 * @param panel - The tab panel.
 * @param view - What can be done.
 * @param intents - What its controls ask for.
 * @returns The export button, to focus first.
 */
export function renderExportTab(
    panel: HTMLElement,
    view: ExportView,
    intents: OutputIntents
): HTMLElement {
    const blocked = view.errors !== null && view.errors > 0;
    const reason = text(
        "p",
        "gl-studio-help",
        view.errors === null
            ? tLabel("studio.export.unchecked")
            : blocked
              ? labelWith("studio.export.blocked", { errors: String(view.errors) })
              : tLabel("studio.export.ready")
    );
    reason.id = "gl-studio-export-reason";
    const download = actionButton("studio.export.zip", intents.exportZip, "gl-studio-btn");
    // Kept focusable when blocked: a disabled button cannot tell a keyboard user why.
    download.setAttribute("aria-describedby", reason.id);
    download.setAttribute("aria-disabled", String(blocked || view.running));
    const actions = createEl("div", "gl-studio-element__actions");
    actions.append(download);
    panel.append(reason, actions);
    if (!view.canPublish) {
        panel.append(text("p", "gl-studio-help", tLabel("studio.publish.unavailable")));
        return download;
    }
    const publish = actionButton("studio.publish.run", intents.publish, "gl-studio-btn");
    publish.setAttribute("aria-describedby", reason.id);
    publish.setAttribute("aria-disabled", String(blocked || view.running));
    actions.append(publish);
    renderPublication(panel, view, intents);
    return download;
}

/**
 * The outcome of the last publication: the file refused, if one was; the files left unread, with
 * the way to remove them; then, folded, every file written.
 */
function renderPublication(panel: HTMLElement, view: ExportView, intents: OutputIntents): void {
    const lines = view.published ?? [];
    const failed = lines.find((line) => !line.ok);
    if (failed) {
        panel.append(
            text(
                "p",
                "gl-studio-finding gl-studio-finding--error",
                labelWith("studio.publish.failed", { path: failed.path })
            )
        );
    }
    if (view.orphans && view.orphans.length > 0) {
        const count = String(view.orphans.length);
        const list = createEl("ul", "gl-studio-findings");
        for (const path of view.orphans) list.append(text("li", "gl-studio-finding", path));
        panel.append(
            text("p", "gl-studio-help", labelWith("studio.publish.orphans", { count })),
            list,
            actionButton("studio.publish.clean", intents.removeOrphans, "gl-studio-btn")
        );
    }
    const written = lines.filter((line) => line.ok);
    if (written.length === 0) return;
    const details = createEl("details", "gl-studio-report");
    const summary = text(
        "summary",
        undefined,
        `${tLabel("studio.publish.report")} (${written.length})`
    );
    const list = createEl("ul", "gl-studio-findings");
    for (const line of written) {
        list.append(
            text(
                "li",
                "gl-studio-finding",
                labelWith("studio.publish.written", { path: line.path })
            )
        );
    }
    details.append(summary, list);
    panel.append(details);
}

/**
 * Puts the focus on the field a finding names, in a panel just drawn: the row of its key, else of
 * the closest key above it; the panel's title when the form shows none (filtered out, or a file
 * without a form).
 *
 * @param panel - The tab panel.
 * @param pointer - The key, as a JSON pointer.
 */
export function focusFinding(panel: HTMLElement, pointer: string | undefined): void {
    const steps = (pointer ?? "").split("/");
    for (let n = steps.length; n > 1; n--) {
        const key = steps.slice(0, n).join("/");
        const row = panel.querySelector<HTMLElement>(`[data-gl-pointer="${CSS.escape(key)}"]`);
        const control = row?.querySelector<HTMLElement>("input, select, textarea, button");
        if (control) {
            control.focus();
            return;
        }
    }
    const title = panel.querySelector<HTMLElement>("h2");
    if (title) {
        title.tabIndex = -1;
        title.focus();
    }
}
