/*!
 * @geoleaf/host-runtime — The handle that resizes the bottom panel
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The top edge of a bottom panel, dragged with a mouse or a finger, or moved with the arrows.
 *
 * It only writes the container's height. Who follows that height — the toolbar, the credits —
 * reads what the panel publishes, measured (`bottom-panel.ts`).
 */

/** Options of {@link createPanelResizeHandle}. */
export interface PanelResizeOptions {
    /** The handle's accessible name — "Table height". */
    label: string;
    /** Lowest height: a number of px, or `"20%"` / `"20vh"` of the window, `"200px"`. */
    minHeight: string | number;
    /** Greatest height, in the same forms. */
    maxHeight: string | number;
}

/** What {@link createPanelResizeHandle} builds. */
export interface PanelResizeHandle {
    /** The handle, to place in the container. */
    readonly element: HTMLElement;
    /** Detaches every listener. */
    dispose(): void;
}

/** One press of an arrow, and of Page Up or Page Down, in px. */
const STEP_PX = 24;
const LARGE_STEP_PX = 120;

/** Height used when a value cannot be read. */
const FALLBACK_PX = 300;

/** Reads a height — px, `%` or `vh` of the window — in pixels. */
function parseHeight(value: string | number): number {
    if (typeof value === "number") return value;
    const amount = parseFloat(value);
    if (Number.isNaN(amount)) return FALLBACK_PX;
    if (value.endsWith("%") || value.endsWith("vh")) return (window.innerHeight * amount) / 100;
    return value.endsWith("px") ? amount : FALLBACK_PX;
}

/** The height a key asks for, from the one drawn; `null` when the key is not ours. */
function heightForKey(key: string, now: number, min: number, max: number): number | null {
    switch (key) {
        case "ArrowUp":
            return now + STEP_PX;
        case "ArrowDown":
            return now - STEP_PX;
        case "PageUp":
            return now + LARGE_STEP_PX;
        case "PageDown":
            return now - LARGE_STEP_PX;
        case "Home":
            return min;
        case "End":
            return max;
        default:
            return null;
    }
}

/** Drags `handle`: `onMove` gets the pointer's travel upwards since the press, in px. */
function wirePointer(
    handle: HTMLElement,
    onStart: () => void,
    onMove: (travel: number) => void
): () => void {
    let isResizing = false;
    let startY = 0;

    const onPointerMove = (e: PointerEvent): void => onMove(startY - e.clientY);

    const onPointerEnd = (): void => {
        if (!isResizing) return;
        isResizing = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        handle.removeEventListener("pointermove", onPointerMove);
        handle.removeEventListener("pointerup", onPointerEnd);
        handle.removeEventListener("pointercancel", onPointerEnd);
    };

    const onPointerDown = (e: PointerEvent): void => {
        // One gesture at a time, and left button only. ⚠️ Do NOT guard on
        // `e.isPrimary`: happy-dom leaves it `false` by default, so the guard
        // would be true under test and false in the browser — the opposite of
        // what a guard is for.
        if (isResizing || e.button !== 0) return;
        isResizing = true;
        startY = e.clientY;
        onStart();
        document.body.style.cursor = "ns-resize";
        document.body.style.userSelect = "none";
        // Suppresses text selection during the drag. ⚠️ It is NOT what
        // prevents finger scrolling — that is `touch-action: none` on the
        // handle, CSS-side, and without that rule the conversion would be cosmetic.
        e.preventDefault();
        try {
            handle.setPointerCapture(e.pointerId);
        } catch {
            /* not all envs support this */
        }
        // Set HERE and not at creation: permanent listeners would fire on every
        // pointer move of the application for the panel's whole lifetime.
        handle.addEventListener("pointermove", onPointerMove);
        handle.addEventListener("pointerup", onPointerEnd);
        // A touch gesture cancels (scroll claim, OS interruption); a mouse
        // gesture does not. Without this, `document.body` would keep
        // `ns-resize` and `user-select: none` set on the whole page.
        handle.addEventListener("pointercancel", onPointerEnd);
    };

    handle.addEventListener("pointerdown", onPointerDown);
    return () => {
        onPointerEnd();
        handle.removeEventListener("pointerdown", onPointerDown);
    };
}

/**
 * Creates the handle that resizes `container`, a bottom panel.
 *
 * A focusable separator: arrows move the edge, Page Up and Page Down by a larger step, Home and
 * End go to the bounds. Its value is the panel's share of the window's height, in percent.
 *
 * ⚠️ Create it once the container has its initial `style.height`: the value is read from it
 * until the panel is drawn.
 *
 * @param container - The panel whose height changes.
 * @param options - The handle's name and the bounds.
 * @returns The handle to place in the container, and its teardown.
 * @example
 * const { element, dispose } = createPanelResizeHandle(box, {
 *     label: "Profile height",
 *     minHeight: "20%",
 *     maxHeight: "60%",
 * });
 * box.prepend(element);
 */
export function createPanelResizeHandle(
    container: HTMLElement,
    options: PanelResizeOptions
): PanelResizeHandle {
    const handle = document.createElement("div");
    handle.className = "gl-bottom-panel__handle";
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "horizontal");
    handle.setAttribute("aria-label", options.label);
    handle.tabIndex = 0;
    const bar = document.createElement("div");
    bar.className = "gl-bottom-panel__bar";
    handle.appendChild(bar);

    // Read at each use: a percentage follows the window.
    const min = (): number => parseHeight(options.minHeight);
    const max = (): number => parseHeight(options.maxHeight);

    /** Writes the value for assistive technology, from the height drawn. */
    const syncValue = (): void => {
        const percent = (px: number): string => String(Math.round((px / window.innerHeight) * 100));
        const drawn = container.offsetHeight || parseHeight(container.style.height);
        handle.setAttribute("aria-valuemin", percent(min()));
        handle.setAttribute("aria-valuemax", percent(max()));
        handle.setAttribute("aria-valuenow", percent(drawn));
    };

    const setHeight = (px: number): void => {
        container.style.height = `${Math.max(min(), Math.min(max(), px))}px`;
        syncValue();
    };

    let startHeight = 0;
    const releasePointer = wirePointer(
        handle,
        () => (startHeight = container.offsetHeight),
        (travel) => setHeight(startHeight + travel)
    );

    const onKeyDown = (e: KeyboardEvent): void => {
        const asked = heightForKey(e.key, container.offsetHeight, min(), max());
        if (asked === null) return;
        e.preventDefault();
        setHeight(asked);
    };
    handle.addEventListener("keydown", onKeyDown);
    // The window may have changed since: the value is read again as the handle is reached.
    handle.addEventListener("focus", syncValue);
    syncValue();

    return {
        element: handle,
        dispose() {
            releasePointer();
            handle.removeEventListener("keydown", onKeyDown);
            handle.removeEventListener("focus", syncValue);
        },
    };
}
