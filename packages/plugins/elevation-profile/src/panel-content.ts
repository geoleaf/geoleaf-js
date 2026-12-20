/*!
 * @geoleaf-plugins/elevation-profile — What the panel shows around the curve
 *
 * Its title, the figures of the line, what the colours mean, the credits, and the sentence said when
 * there is no curve.
 *
 * ⚠️ The name of a circuit comes from its data and a credit from a profile: both are written as
 * text, never as markup.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { createEl, stripMarkup, tLabel } from "@geoleaf/host-runtime";
import { getPluginConfig } from "./config.js";
import { distanceText, durationText, metresText, phrase } from "./figure-text.js";
import type { ElevationProfile } from "./line-profile.js";

/** An element holding text. */
function textEl<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text: string
): HTMLElementTagNameMap[K] {
    const el = createEl(tag, className);
    el.textContent = text;
    return el;
}

/**
 * The panel's first row: its title and the button that closes it.
 *
 * @param title The title.
 * @param onClose Called when the button is pressed.
 * @returns The row.
 */
export function headerRow(title: string, onClose: () => void): HTMLElement {
    const row = createEl("div", "gl-ep-header");
    const close = textEl("button", "gl-ep-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", tLabel("elevation-profile.panel.close"));
    close.addEventListener("click", onClose);
    row.append(textEl("h2", "gl-ep-title", title), close);
    return row;
}

/**
 * The figures of the line: length, climb, descent, lowest and highest point, walking time.
 *
 * @param profile The profile.
 * @returns The list.
 */
export function figures(profile: ElevationProfile): HTMLElement {
    const list = createEl("dl", "gl-ep-figures");
    const rows: readonly (readonly [string, string])[] = [
        ["distance", distanceText(profile.length)],
        ["ascent", metresText(profile.ascent)],
        ["descent", metresText(profile.descent)],
        ["lowest", metresText(profile.minElevation)],
        ["highest", metresText(profile.maxElevation)],
        ["walking", durationText(profile.walkingSeconds)],
    ];
    for (const [key, value] of rows) {
        const item = createEl("div", "gl-ep-figure");
        item.append(
            textEl("dt", "", tLabel(`elevation-profile.figure.${key}`)),
            textEl("dd", "", value)
        );
        list.append(item);
    }
    return list;
}

/** What each colour of the ground means, from the bounds the profile declares. */
function slopeKey(): HTMLElement {
    const bounds = getPluginConfig().slopeClasses;
    const key = createEl("div", "gl-ep-key");
    const list = createEl("ul", "gl-ep-key__list");
    for (let i = 0; i <= bounds.length; i++) {
        const from = i === 0 ? 0 : (bounds[i - 1] as number);
        const to = bounds[i];
        const item = createEl("li", "gl-ep-key__item");
        item.append(
            createEl("span", "gl-ep-key__swatch", {
                "data-slope-class": String(i),
                "aria-hidden": "true",
            }),
            to === undefined
                ? phrase("elevation-profile.key.over", String(from))
                : phrase("elevation-profile.key.between", String(from), String(to))
        );
        list.append(item);
    }
    key.append(textEl("span", "gl-ep-key__title", tLabel("elevation-profile.key.title")), list);
    return key;
}

/** The address a credit links to: only when it holds exactly one, and a secure one. */
function linkOf(credit: string): string | null {
    const found = [...credit.matchAll(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)];
    const written = found[0]?.[1] ?? found[0]?.[2];
    if (found.length !== 1 || !written) return null;
    try {
        const url = new URL(stripMarkup(written));
        return url.protocol === "https:" ? url.href : null;
    } catch {
        return null;
    }
}

/** The credits of the elevation data, whose licences ask for them. */
function creditLine(credits: readonly string[]): HTMLElement {
    const line = createEl("p", "gl-ep-credits");
    line.append(`${tLabel("elevation-profile.credits")} `);
    credits.forEach((credit, i) => {
        if (i > 0) line.append(" · ");
        const text = stripMarkup(credit).trim();
        const href = linkOf(credit);
        if (!href) {
            line.append(text);
            return;
        }
        // The link is built here, from a checked address: nothing of the credit's own markup is
        // kept.
        const link = textEl("a", "", text);
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        line.append(link);
    });
    return line;
}

/**
 * The panel's last row: what the colours mean, and the credits when the altitudes were read in
 * someone's data.
 *
 * @param credits The credits of the profile.
 * @returns The row.
 */
export function footerRow(credits: readonly string[]): HTMLElement {
    const row = createEl("div", "gl-ep-footer");
    row.append(slopeKey());
    if (credits.length > 0) row.append(creditLine(credits));
    return row;
}

/**
 * A sentence in place of the curve.
 *
 * @param text The sentence.
 * @param onRetry When trying again may help: adds a button that does.
 * @returns The block.
 */
export function messageBlock(text: string, onRetry?: () => void): HTMLElement {
    const block = createEl("div", "gl-ep-message");
    block.append(textEl("p", "", text));
    if (onRetry) {
        const retry = textEl("button", "gl-ep-retry", tLabel("elevation-profile.retry"));
        retry.type = "button";
        retry.addEventListener("click", onRetry);
        block.append(retry);
    }
    return block;
}
