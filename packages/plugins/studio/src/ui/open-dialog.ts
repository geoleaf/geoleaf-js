/*!
 * @geoleaf-plugins/studio — the "Open…" dialog
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Asks where a profile comes from: an archive, or one of the profiles the application serves.
 * The choices are stacked, one per line — their number is the application's, and a row of buttons
 * ran out of the dialog with three profiles. Choosing commits nothing: replacing the current draft
 * is confirmed afterwards, when it has changes. Escape, the backdrop and "Cancel" all resolve
 * `null`.
 */

import { createEl, createModalShell, tLabel } from "@geoleaf/host-runtime";

import { actionButton, labelWith, textEl as text } from "./dom.js";

/** Where the profile to open comes from — kept apart, so no profile id can pass for the archive. */
type OpenSource = { readonly kind: "zip" } | { readonly kind: "served"; readonly id: string };

/**
 * Shows the dialog.
 *
 * @param served - The profiles the application serves, in the order to offer them.
 * @returns The source chosen, or `null` when given up.
 */
export function askOpenSource(served: readonly string[]): Promise<OpenSource | null> {
    return new Promise((resolve) => {
        let settled = false;
        const settle = (value: OpenSource | null): void => {
            if (settled) return;
            settled = true;
            shell.close();
            resolve(value);
        };
        const shell = createModalShell({
            panelClass: "gl-studio-open-dialog",
            onDismiss: () => settle(null),
            fill(panel) {
                const title = text(
                    "h2",
                    "gl-studio-open-dialog__title",
                    tLabel("studio.open.title")
                );
                const body = text("p", "gl-studio-help", tLabel("studio.open.text"));
                const list = createEl("ul", "gl-studio-open-dialog__choices");
                const zip = actionButton(
                    "studio.open.zip",
                    () => settle({ kind: "zip" }),
                    "gl-studio-btn"
                );
                list.append(item(zip));
                for (const id of served) {
                    const button = text(
                        "button",
                        "gl-studio-btn",
                        labelWith("studio.open.served", { id })
                    );
                    button.type = "button";
                    button.addEventListener("click", () => settle({ kind: "served", id }));
                    list.append(item(button));
                }
                const cancel = actionButton(
                    "studio.open.cancel",
                    () => settle(null),
                    "gl-studio-btn"
                );
                const footer = createEl("div", "gl-studio-open-dialog__footer");
                footer.append(cancel);
                panel.append(title, body, list, footer);
                return { title, description: body, initialFocus: zip };
            },
        });
        shell.overlay.addEventListener("click", (event) => {
            if (event.target === shell.overlay) settle(null);
        });
    });
}

function item(button: HTMLElement): HTMLLIElement {
    const li = createEl("li");
    li.append(button);
    return li;
}

/** One file an opening did not take, and why — already translated. */
interface SetAsideLine {
    readonly path: string;
    readonly reason: string;
}

/**
 * Shows what an opening set aside, one file per line.
 *
 * @param title - The dialog's title — what was opened.
 * @param summary - The sentence above the list.
 * @param lines - The files, with their reason.
 * @returns Resolves once the dialog is closed.
 */
export function showSetAside(
    title: string,
    summary: string,
    lines: readonly SetAsideLine[]
): Promise<void> {
    return new Promise((resolve) => {
        const shell = createModalShell({
            panelClass: "gl-studio-open-dialog",
            onDismiss: () => close(),
            fill(panel) {
                const heading = text("h2", "gl-studio-open-dialog__title", title);
                const body = text("p", "gl-studio-help", summary);
                const list = createEl("ul", "gl-studio-open-dialog__report");
                for (const line of lines) {
                    const li = createEl("li");
                    li.append(text("code", undefined, line.path), ` — ${line.reason}`);
                    list.append(li);
                }
                const ok = actionButton("studio.open.ok", () => close(), "gl-studio-btn");
                const footer = createEl("div", "gl-studio-open-dialog__footer");
                footer.append(ok);
                panel.append(heading, body, list, footer);
                return { title: heading, description: body, initialFocus: ok };
            },
        });
        let closed = false;
        function close(): void {
            if (closed) return;
            closed = true;
            shell.close();
            resolve();
        }
    });
}
