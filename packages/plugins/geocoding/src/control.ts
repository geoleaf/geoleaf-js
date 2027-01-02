/*!
 * @geoleaf-plugins/geocoding — Address search field and results
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The search: a field, which the interface puts in the ribbon — at the top of the map on a phone —
 * and a panel for its results. Both wait in a hidden block of the page until they are taken in.
 *
 * ARIA 1.2 combobox: the field controls its list, the focus stays in it, and
 * `aria-activedescendant` names the option the arrows reached. Results are written as text, never
 * as markup.
 */
import {
    announce,
    createSVGIcon,
    hidePane,
    parkElements,
    registerPane,
    showPane,
    tLabel as t,
} from "@geoleaf/host-runtime";
import { withDefaults } from "./config.js";
import type { IGeocodingProvider } from "./provider.js";
import type { GeocodingConfig, GeocodingResult } from "./types.js";

/** The panel of the results, as the menu function `opens` it. */
export const PANE_ID = "geocoding";

/** The field, as the menu function names it. */
export const FIELD_SELECTOR = ".gl-geocoding-field";

const LOADING = "gl-geocoding-field--loading";
const SEARCH_PATH = "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5";
const CLOSE_PATH = "M6 6l12 12M18 6 6 18";

/** A mounted search. */
export interface GeocodingControlHandle {
    /** Removes it, with its listeners. */
    destroy(): void;
    /** Puts the focus in the field. */
    focus(): void;
}

/** Numbers the searches mounted, so that each list has an id of its own. */
let _controlSeq = 0;

function icon(path: string): Node {
    const svg = createSVGIcon(18, 18, path);
    svg.setAttribute("aria-hidden", "true");
    return svg;
}

interface FieldParts {
    readonly root: HTMLElement;
    readonly input: HTMLInputElement;
    readonly clear: HTMLButtonElement;
}

function buildField(placeholder: string, listId: string): FieldParts {
    const root = document.createElement("div");
    root.className = "gl-geocoding-field";
    root.setAttribute("role", "search");
    root.setAttribute("aria-label", t("geocoding.toolbar.button", "Recherche d’adresse"));

    const input = document.createElement("input");
    // `text`, not `search`: HTML refuses the role `combobox` on a search field without `list`.
    input.type = "text";
    input.className = "gl-geocoding-field__input";
    input.placeholder = placeholder;
    input.title = placeholder;
    input.enterKeyHint = "search";
    const attributes = {
        "aria-label": placeholder,
        role: "combobox",
        "aria-autocomplete": "list",
        "aria-expanded": "false",
        "aria-haspopup": "listbox",
        "aria-controls": listId,
        autocomplete: "off",
        autocorrect: "off",
        spellcheck: "false",
    };
    for (const [name, value] of Object.entries(attributes)) input.setAttribute(name, value);

    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "gl-geocoding-field__clear";
    clear.setAttribute("aria-label", t("geocoding.control.clearAriaLabel", "Effacer la recherche"));
    clear.title = clear.getAttribute("aria-label") ?? "";
    clear.hidden = true;
    clear.append(icon(CLOSE_PATH));

    root.append(icon(SEARCH_PATH), input, clear);
    return { root, input, clear };
}

interface PanelParts {
    readonly root: HTMLElement;
    readonly list: HTMLUListElement;
    /**
     * What the list does not show: nothing found, or how much to type. Not a live region: written
     * while its pane is closed, nothing of it was read — `_say` announces it.
     */
    readonly status: HTMLElement;
}

function buildPanel(name: string, listId: string): PanelParts {
    const root = document.createElement("div");
    root.className = "gl-geocoding-panel";
    const status = document.createElement("p");
    status.className = "gl-geocoding-status";
    const list = document.createElement("ul");
    list.className = "gl-geocoding-results";
    list.id = listId;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", name);
    root.append(status, list);
    return { root, list, status };
}

function buildOption(result: GeocodingResult, id: string): HTMLLIElement {
    const option = document.createElement("li");
    option.id = id;
    option.className = "gl-geocoding-result-item";
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    option.textContent = result.label;
    // What tells two results of the same name apart, on its own line.
    if (result.detail) {
        const detail = document.createElement("span");
        detail.className = "gl-geocoding-result-detail";
        detail.textContent = result.detail;
        option.append(detail);
    }
    return option;
}

/** The option an arrow goes to, or `null` for another key or an empty list. */
function nextIndex(key: string, from: number, count: number): number | null {
    if (count === 0) return null;
    if (key === "ArrowDown") return Math.min(from + 1, count - 1);
    if (key === "ArrowUp") return from < 0 ? count - 1 : Math.max(from - 1, 0);
    return null;
}

function countText(count: number): string {
    if (count === 0) return t("geocoding.control.noResults", "Aucun résultat");
    if (count === 1) return t("geocoding.control.resultOne", "1");
    return t("geocoding.control.resultMany", "{0}").replace("{0}", String(count));
}

/** The search itself: what is typed, what is asked, what is shown. */
class AddressSearch implements GeocodingControlHandle {
    private readonly _field: FieldParts;
    private readonly _panel: PanelParts;
    private readonly _config: ReturnType<typeof withDefaults>;
    private _results: readonly GeocodingResult[] = [];
    private _active = -1;
    private _timer: ReturnType<typeof setTimeout> | undefined;
    /** Gives up the search in progress; absent between two. */
    private _pending: AbortController | undefined;

    constructor(
        private readonly _provider: IGeocodingProvider,
        config: GeocodingConfig,
        private readonly _onSelect: (result: GeocodingResult) => void
    ) {
        this._config = withDefaults(config);
        const placeholder =
            config.placeholder ?? t("geocoding.control.placeholder", "Rechercher une adresse…");
        const listId = `gl-geocoding-results-${++_controlSeq}`;
        this._field = buildField(placeholder, listId);
        this._panel = buildPanel(placeholder, listId);
        parkElements(this._field.root, this._panel.root);
        this._clearResults();
        this._listen();
        registerPane({
            id: PANE_ID,
            labelKey: "geocoding.toolbar.button",
            selector: ".gl-geocoding-panel",
        });
    }

    focus(): void {
        this._field.input.focus();
    }

    destroy(): void {
        this._giveUp();
        hidePane(PANE_ID);
        this._field.root.remove();
        this._panel.root.remove();
    }

    private _listen(): void {
        const { input, clear } = this._field;
        input.addEventListener("input", () => this._onType());
        input.addEventListener("keydown", (e) => this._onKeyDown(e));
        clear.addEventListener("click", () => this._reset());
        this._panel.list.addEventListener("click", (e) => {
            const option = e.target instanceof Element ? e.target.closest("li") : null;
            this._choose([...this._panel.list.children].findIndex((li) => li === option));
        });
    }

    private _query(): string {
        return this._field.input.value.trim();
    }

    /** Nothing is waited for any more: neither a pause in the typing, nor an answer. */
    private _giveUp(): void {
        clearTimeout(this._timer);
        this._pending?.abort();
        this._pending = undefined;
        this._field.root.classList.remove(LOADING);
    }

    /** Waits for a pause in the typing before it asks. What was asked before is given up. */
    private _onType(): void {
        this._giveUp();
        this._field.clear.hidden = this._field.input.value === "";
        // The previous answer no longer describes what is typed.
        if (this._query().length < this._config.minChars) {
            const wasAnswered = this._results.length > 0;
            this._clearResults();
            if (wasAnswered) this._say();
        } else this._timer = setTimeout(() => void this._search(), this._config.debounceMs);
    }

    private async _search(): Promise<void> {
        this._giveUp();
        const query = this._query();
        if (query.length < this._config.minChars) return;
        const pending = new AbortController();
        this._pending = pending;
        this._field.root.classList.add(LOADING);
        // A provider that fails has found nothing.
        const results = await this._provider
            .search(query, this._config.resultLimit, pending.signal)
            .catch(() => []);
        // Given up, or the text has changed: the answer describes nothing on screen.
        if (pending.signal.aborted) return;
        this._giveUp();
        if (this._query() === query) this._show(results);
    }

    private _show(results: readonly GeocodingResult[]): void {
        const { list, status } = this._panel;
        this._results = results;
        list.replaceChildren(...results.map((r, i) => buildOption(r, `${list.id}-${i}`)));
        list.hidden = results.length === 0;
        status.textContent = countText(results.length);
        this._field.input.setAttribute("aria-expanded", String(results.length > 0));
        this._setActive(-1);
        showPane(PANE_ID);
        this._say();
    }

    /** Reads the status out. */
    private _say(): void {
        announce(this._panel.status.textContent, { key: "geocoding:status" });
    }

    private _clearResults(): void {
        const { list, status } = this._panel;
        this._results = [];
        list.replaceChildren();
        list.hidden = true;
        status.textContent = t(
            "geocoding.control.hint",
            "Saisissez au moins {0} caractères."
        ).replace("{0}", String(this._config.minChars));
        this._field.input.setAttribute("aria-expanded", "false");
        this._setActive(-1);
    }

    /** An empty field, and nothing more on screen. The focus stays in it. */
    private _reset(): void {
        this._giveUp();
        this._field.input.value = "";
        this._field.clear.hidden = true;
        this._clearResults();
        hidePane(PANE_ID);
        this.focus();
    }

    private _setActive(index: number): void {
        const { input } = this._field;
        this._active = index;
        const options = [...this._panel.list.children];
        for (const [i, option] of options.entries()) {
            option.setAttribute("aria-selected", String(i === index));
        }
        const active = options.at(index);
        if (index < 0 || !active) {
            input.removeAttribute("aria-activedescendant");
            return;
        }
        input.setAttribute("aria-activedescendant", active.id);
        active.scrollIntoView?.({ block: "nearest" });
    }

    private _choose(index: number): void {
        const result = this._results.at(index);
        if (index < 0 || !result) return;
        this._giveUp();
        this._field.input.value = result.label;
        this._field.clear.hidden = false;
        this._clearResults();
        hidePane(PANE_ID);
        this._onSelect(result);
    }

    private _onKeyDown(e: KeyboardEvent): void {
        const to = nextIndex(e.key, this._active, this._results.length);
        if (to !== null) {
            e.preventDefault();
            this._setActive(to);
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (this._active >= 0) this._choose(this._active);
            else void this._search();
        } else if (e.key === "Escape") this._onEscape(e);
    }

    /** The results first, then the text; an empty field leaves the key to the interface. */
    private _onEscape(e: KeyboardEvent): void {
        if (this._results.length > 0) {
            this._clearResults();
            hidePane(PANE_ID);
        } else if (this._field.input.value !== "") this._reset();
        else return;
        e.preventDefault();
    }
}

/**
 * Builds the search and declares its panel.
 *
 * @param provider - Asked at each search.
 * @param config - The `modules.geocoding` block.
 * @param onSelect - Called with the result the user has chosen.
 */
export function mountGeocodingControl(
    provider: IGeocodingProvider,
    config: GeocodingConfig,
    onSelect: (result: GeocodingResult) => void
): GeocodingControlHandle {
    return new AddressSearch(provider, config, onSelect);
}
