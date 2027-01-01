/*!
 * @geoleaf-plugins/guided-tour — The two windows
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The question of the first visit, and the list of chapters. Both answer with a promise, settled
 * whatever closes them.
 */
import { adoptStylesheet, createEl, createModalShell, tLabel } from "@geoleaf/host-runtime";
import css from "../css/guided-tour.lazy.css";

/** What the visitor chose: the short chapter, the list, or nothing. */
type WelcomeAnswer = "start" | "chapters" | "skip";

/** A chapter of the list. */
export interface ListedChapter {
    readonly id: string;
    readonly label: string;
    readonly count: number;
    readonly isSeen: boolean;
}

function button(label: string, look = ""): HTMLButtonElement {
    const el = createEl("button", `gl-guided-tour__button ${look}`.trim());
    el.type = "button";
    el.textContent = label;
    return el;
}

/**
 * Opens a window that answers once: a choice, `fallback` when the user dismisses it, `null` when
 * the application takes it down.
 */
function ask<T>(
    fallback: T,
    fill: (panel: HTMLElement, answer: (value: T) => void) => { first: HTMLElement }
): { readonly answer: Promise<T | null>; close(): void } {
    adoptStylesheet(css, "gl-guided-tour");
    let settle: (value: T | null) => void = () => undefined;
    const answer = new Promise<T | null>((resolve) => (settle = resolve));
    const shell = createModalShell({
        panelClass: "gl-guided-tour-window",
        onDismiss: () => settle(fallback),
        fill(panel) {
            const title = createEl("h2");
            const text = createEl("p");
            panel.append(title, text);
            const { first } = fill(panel, (value) => {
                shell.close();
                settle(value);
            });
            return { title, description: text, initialFocus: first };
        },
    });
    return {
        answer,
        close: () => {
            shell.close();
            settle(null);
        },
    };
}

function write(panel: HTMLElement, title: string, text: string): void {
    const [heading, paragraph] = panel.querySelectorAll("h2, p");
    if (heading) heading.textContent = title;
    if (paragraph) paragraph.textContent = text;
}

/** The question of the first visit. Escape is « Skip ». */
export function askWelcome(): ReturnType<typeof ask<WelcomeAnswer>> {
    return ask<WelcomeAnswer>("skip", (panel, answer) => {
        write(panel, tLabel("guided-tour.welcome.title"), tLabel("guided-tour.welcome.text"));
        const start = button(tLabel("guided-tour.welcome.start"), "is-main");
        start.addEventListener("click", () => answer("start"));
        const skip = button(tLabel("guided-tour.welcome.skip"));
        skip.addEventListener("click", () => answer("skip"));
        const all = button(tLabel("guided-tour.welcome.chapters"));
        all.addEventListener("click", () => answer("chapters"));
        const actions = createEl("div", "gl-guided-tour-window__actions");
        actions.append(start, skip, all);
        panel.append(actions);
        return { first: start };
    });
}

function chapterRow(chapter: ListedChapter, onPick: () => void): HTMLElement {
    const row = createEl("li");
    const pick = button("", "gl-guided-tour-window__chapter");
    const name = createEl("span");
    name.textContent = chapter.label;
    const note = createEl("span", "gl-guided-tour-window__note");
    note.textContent = chapter.isSeen
        ? tLabel("guided-tour.summary.seen")
        : tLabel(`guided-tour.summary.${chapter.count > 1 ? "steps" : "step"}`).replace(
              "{0}",
              String(chapter.count)
          );
    pick.append(name, note);
    pick.addEventListener("click", onPick);
    row.append(pick);
    return row;
}

/** The list of chapters: one of them, all of them, or nothing. */
export function askChapter(
    chapters: readonly ListedChapter[]
): ReturnType<typeof ask<readonly string[]>> {
    return ask<readonly string[]>([], (panel, answer) => {
        write(panel, tLabel("guided-tour.summary.title"), tLabel("guided-tour.summary.text"));
        const all = button(tLabel("guided-tour.summary.all"), "is-main");
        all.addEventListener("click", () => answer(chapters.map(({ id }) => id)));
        const list = createEl("ol", "gl-guided-tour-window__list");
        list.append(...chapters.map((c) => chapterRow(c, () => answer([c.id]))));
        const close = button(tLabel("common.close"));
        close.addEventListener("click", () => answer([]));
        panel.append(all, list, close);
        return { first: all };
    });
}
