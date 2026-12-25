/*!
 * @geoleaf/field-renderer — Responsive form modal (desktop) / drawer (mobile)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

// First on purpose: the sheets the form builds on come before the form's own.
import "./host-sheets.js";
import "../css/form-modal-base.css";
import "../css/form-field-components.css";
import "../css/form-a11y.css";
// Last on purpose: the touch block wins the ties inside this package.
import "../css/form-touch.css";
import type { FieldConfig } from "../contract.js";
import { _activeLang, _el, _getLabel } from "../helpers.js";
import {
    createFocusTrap,
    createSVGIcon,
    holdButton,
    setBusy,
    confirmDialog,
} from "@geoleaf/host-runtime";
import { createFieldRendererBridge } from "../field-renderer-bridge.js";
import { followVisualViewport } from "./visual-viewport.js";

/** Minimal contract for an element injected in the modal header (e.g. layer dropdown). */
export interface HeaderSlot {
    el: HTMLElement;
    getValue(): string | null;
    /**
     * Chooses a value, when the slot offers it; a value it does not offer changes nothing.
     * Called by the modal before it resolves the schema, for an opening that asks for a
     * layer ({@link ModalOpenOptions.restore}). A slot without it keeps its own choice.
     */
    setValue?(value: string): void;
}

/**
 * What the open form holds, as {@link ResponsiveModal.getState} reads it.
 */
export interface ModalFormState {
    /** The value of the header slot — the target layer — or `""` without a slot or a choice. */
    layerId: string;
    /** A copy of the values of the fields now rendered. */
    values: Record<string, unknown>;
    /** Whether the form holds something typed, or found again by `restore`. */
    dirty: boolean;
}

/**
 * Configuration for the responsive modal, decoupled from EditorConfig.
 * Callers map their plugin-specific config to these options before calling
 * `createResponsiveModal`.
 */
export interface ResponsiveModalOptions {
    desktopBreakpointPx?: number;
    maxWidthPx?: number;
    confirmCancelOnDirty?: boolean;
    /** Optional override labels keyed by i18n key (falls back to globalThis.GeoLeaf.I18n). */
    labelKeys?: Record<string, string>;
    /** Factory called at open() time to inject a custom header slot (e.g. layer selector). */
    createHeaderSlot?: (geometryType: string | undefined) => HeaderSlot;
    /**
     * Returns the form schema for a given layer id.
     * Called once at open time with the initial layer, then again each time the
     * header slot select changes. When provided, `ModalOpenOptions.schema` is ignored.
     */
    getSchemaForLayer?: (layerId: string) => FieldConfig[];
}

/**
 * What one `open()` call needs: the title, the schema to render, and where to save.
 *
 * Distinct from `ResponsiveModalOptions`, which configures the modal once at construction —
 * these are per-opening.
 */
export interface ModalOpenOptions {
    title: string;
    schema: FieldConfig[];
    initialValues?: Record<string, unknown>;
    geometryType?: string;
    /**
     * Persists the form. May be async: the modal shows a busy state while it is
     * pending, closes on resolution, and stays open (busy cleared) if it rejects
     * so the user can retry. The caller surfaces the failure (toast).
     */
    onSave: (values: Record<string, unknown>, layerId: string) => void | Promise<void>;
    onCancel?: () => void;
    /**
     * Deletes the record behind the form. When omitted (the default) no delete
     * button is rendered at all — callers opt in per open() call, typically for
     * edit mode only.
     *
     * Unlike `onSave`, the modal does NOT close when this resolves: deletion has
     * three outcomes, not two — done, failed, or declined at the confirmation
     * step — and only the caller can tell them apart. So the caller owns both
     * confirming and closing (via its own modal handle), and the modal only
     * renders the button and holds the busy state while the hook is pending.
     * A rejection clears busy and leaves the modal open so the user can retry.
     */
    onDelete?: () => void | Promise<void>;
    /**
     * Supplies the values of the schema's `computed` fields. Called with the
     * resolved schema every time the bridge is (re)built — at open, and again on
     * each header-slot layer change, since a different layer means a different
     * set of computed field ids.
     *
     * This package deliberately owns no geometry math: the caller closes over
     * whatever it is describing (plugin-editor passes the drawn feature's
     * geometry) and returns a plain id → value map, merged over `initialValues`.
     * Omitted by default — a caller that passes no hook renders `computed` fields
     * read-only and empty, which is what every caller did before PLUGINS S4.
     */
    computeValues?: (schema: FieldConfig[]) => Record<string, unknown>;
    /**
     * Opens the form back on an entry that was interrupted: the header slot is asked for
     * `layerId` (through its `setValue`), that layer's schema is rendered, and `values` are
     * laid over `initialValues`.
     *
     * The values found again count as TYPED: the baseline of the dirty check stays what the
     * form would have been seeded with without them, so closing the form asks before
     * discarding them, exactly as if the user had just entered them. Computed values still
     * win over them — they describe the geometry.
     *
     * A layer the slot does not offer leaves the slot's own choice, and the values then meet
     * whatever schema that choice has: the caller checks the layer first.
     */
    restore?: { layerId: string; values: Record<string, unknown> };
}

/**
 * A modal that renders as a dialog on desktop and a sheet on narrow screens.
 *
 * One instance is reused across openings: `open()` renders a fresh schema each time, while
 * `destroy()` is final. `close()` honours the dirty-state confirmation unless forced.
 */
export interface ResponsiveModal {
    open(options: ModalOpenOptions): void;
    /** @param force Skip dirty-state check when true. */
    close(force?: boolean): void;
    isOpen(): boolean;
    /**
     * Reads the open form: its target layer, a copy of its values, and whether it is dirty.
     *
     * @returns The state, or `null` while no form is open.
     */
    getState(): ModalFormState | null;
    destroy(): void;
}

function getCurrentLang(): string {
    return _activeLang();
}

function label(key: string, labelKeys?: Record<string, string>): string {
    return labelKeys?.[key] ?? _getLabel(key);
}

/** The values a form opens on: those of an entry found again when there is one, else the seeded. */
function _shownValues(
    options: ModalOpenOptions,
    seeded: Record<string, unknown>,
    seed: (base: Record<string, unknown>) => Record<string, unknown>
): Record<string, unknown> {
    return options.restore ? seed({ ...options.initialValues, ...options.restore.values }) : seeded;
}

/**
 * Creates a responsive modal bound to `opts`.
 * On desktop (≥ `opts.desktopBreakpointPx`): centred dialog.
 * On mobile (< breakpoint): bottom drawer that slides up.
 *
 * In both modes the overlay follows the visual viewport while the modal is open
 * (`followVisualViewport`): an on-screen keyboard shrinks the space the form is laid out in, so
 * Cancel and Save stay above the keyboard and the focused field stays in view.
 */
export function createResponsiveModal(opts: ResponsiveModalOptions): ResponsiveModal {
    const breakpointPx = opts.desktopBreakpointPx ?? 768;
    const maxWidthPx = opts.maxWidthPx ?? 640;

    let overlay: HTMLElement | null = null;
    let trap = { activate: () => {}, deactivate: () => {} };
    let currentOptions: ModalOpenOptions | null = null;
    let fieldBridge: ReturnType<typeof createFieldRendererBridge> | null = null;
    /**
     * The values the CURRENT bridge was seeded with — the only honest baseline for
     * {@link isDirty}. Re-set on every bridge construction, including a layer reload.
     */
    let seededValues: Record<string, unknown> = {};
    let headerSlot: HeaderSlot | null = null;
    let mediaQuery: MediaQueryList | null = null;
    /** Releases the visual viewport tracking of the CURRENT overlay — a no-op while closed. */
    let releaseViewport: () => void = () => {};
    /**
     * True while `onSave` or `onDelete` is in flight. A non-forced close is refused then: it is
     * a cancel, and the caller's cancel withdraws the very shape the write is persisting.
     */
    let busy = false;

    function isMobile(): boolean {
        return mediaQuery ? mediaQuery.matches : window.innerWidth < breakpointPx;
    }

    /**
     * True when the form holds something the user typed.
     *
     * 🛑 THE BASELINE IS THE SEED, NOT `initialValues`. The bridge is built on
     * `seedValues(schema, initialValues)` — the caller's values WITH the computed ones
     * layered over them. Comparing against `initialValues` alone made every schema carrying
     * a `computed` field dirty the instant it opened, so closing an untouched form raised
     * "supprimer la saisie ?". A confirmation that fires when nothing is at stake is one
     * people learn to dismiss, which costs exactly the case it exists to protect.
     */
    function isDirty(): boolean {
        if (!fieldBridge || !currentOptions) return false;
        return JSON.stringify(fieldBridge.getValues()) !== JSON.stringify(seededValues);
    }

    /** Opens the styled "discard unsaved input?" confirm. Resolves true to proceed. */
    function confirmDiscard(): Promise<boolean> {
        return confirmDialog({
            message: label("editor.modal.cancel.confirmDirty", opts.labelKeys),
            confirmLabel: label("editor.modal.cancel.discardBtn", opts.labelKeys),
            cancelLabel: label("editor.modal.btn.cancel", opts.labelKeys),
        });
    }

    /**
     * Removes the modal and fires `onCancel` for a genuine cancel (button /
     * Escape / backdrop / confirmed discard) but NOT for a successful save —
     * otherwise the editor's cancel handler would discard the persisted feature.
     */
    function teardown(reason: "cancel" | "save"): void {
        if (!overlay) return;
        trap.deactivate();
        releaseViewport();
        releaseViewport = () => {};
        mediaQuery?.removeEventListener("change", onBreakpointChange);
        const onCancel = currentOptions?.onCancel;
        overlay.remove();
        overlay = null;
        busy = false;
        fieldBridge = null;
        headerSlot = null;
        mediaQuery = null;
        currentOptions = null;
        if (reason === "cancel") onCancel?.();
    }

    /**
     * Closes the modal. On a dirty cancel (not forced), shows a styled confirm
     * dialog instead of the native `window.confirm`; the teardown is deferred
     * until the user confirms. A non-forced close is ignored while a write is in flight —
     * the cross, Escape, the backdrop and `close()` alike; a forced one always goes through.
     */
    function doClose(force: boolean, reason: "cancel" | "save" = "cancel"): void {
        if (!overlay) return;
        if (!force && busy) return;
        if (!force && opts.confirmCancelOnDirty && isDirty()) {
            void confirmDiscard().then((ok) => {
                if (ok) teardown(reason);
            });
            return;
        }
        teardown(reason);
    }

    function onBreakpointChange(): void {
        const panel = overlay?.querySelector<HTMLElement>(".gl-form-modal-panel");
        if (!panel) return;
        if (isMobile()) {
            panel.classList.add("gl-form-modal-panel--drawer");
        } else {
            panel.classList.remove("gl-form-modal-panel--drawer");
            panel.style.maxWidth = `${maxWidthPx}px`;
        }
    }

    function build(options: ModalOpenOptions): void {
        currentOptions = options;

        // Initialise mediaQuery before isMobile() is first called.
        mediaQuery =
            typeof window.matchMedia === "function"
                ? window.matchMedia(`(max-width: ${breakpointPx - 1}px)`)
                : null;

        overlay = _el("div", "gl-form-modal-overlay");

        const panel = _el("div", "gl-form-modal-panel");
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-modal", "true");
        panel.setAttribute("aria-labelledby", "gl-form-modal-title");

        if (isMobile()) {
            panel.classList.add("gl-form-modal-panel--drawer");
        } else {
            panel.style.maxWidth = `${maxWidthPx}px`;
        }

        // ── Header ──────────────────────────────────────────────────────────
        const header = _el("div", "gl-form-modal__header");

        const titleEl = _el("h2", "gl-form-modal__title");
        titleEl.id = "gl-form-modal-title";
        titleEl.textContent = options.title;

        headerSlot = opts.createHeaderSlot?.(options.geometryType) ?? null;
        // An opening that asks for a layer: chosen BEFORE the schema is resolved below.
        if (options.restore) headerSlot?.setValue?.(options.restore.layerId);

        const btnClose = _el("button", "gl-form-modal__btn gl-form-modal__btn--close");
        btnClose.type = "button";
        btnClose.setAttribute("aria-label", label("editor.aria.closeModal", opts.labelKeys));
        btnClose.appendChild(
            createSVGIcon(null, null, "M5 5L15 15M15 5L5 15", { viewBox: "0 0 20 20" })
        );

        header.appendChild(titleEl);
        if (headerSlot) header.appendChild(headerSlot.el);
        header.appendChild(btnClose);

        // ── Body ─────────────────────────────────────────────────────────────
        const body = _el("div", "gl-form-modal__body");

        // Resolve the initial schema: prefer getSchemaForLayer if provided.
        const initialLayerId = headerSlot?.getValue() ?? "";
        const initialSchema = opts.getSchemaForLayer
            ? opts.getSchemaForLayer(initialLayerId)
            : options.schema;

        /**
         * Values to seed a bridge built on `schema`. Computed values are layered
         * over the caller's, never under: `computeValues` is derived from the
         * geometry and is authoritative for the fields it answers for, which the
         * bridge renders read-only anyway.
         */
        const seedValues = (
            schema: FieldConfig[],
            base: Record<string, unknown>
        ): Record<string, unknown> => ({ ...base, ...(options.computeValues?.(schema) ?? {}) });

        seededValues = seedValues(initialSchema, options.initialValues ?? {});
        // Values found again are rendered but kept OUT of the baseline: they count as typed.
        const shownValues = _shownValues(options, seededValues, (base) =>
            seedValues(initialSchema, base)
        );
        fieldBridge = createFieldRendererBridge(initialSchema, shownValues, {
            lang: getCurrentLang(),
        });
        body.appendChild(fieldBridge.el);

        // Reload the bridge whenever the header slot layer changes.
        if (opts.getSchemaForLayer && headerSlot) {
            const selectEl = headerSlot.el.querySelector("select");
            let prevLayerId = initialLayerId;

            /**
             * Rebuilds the field bridge for the given layer's schema. Entered
             * values are intentionally dropped (the new layer has different
             * fields), but computed values are re-derived: they describe the
             * geometry, which the layer change does not touch.
             */
            const reloadBridge = (layerId: string): void => {
                if (fieldBridge) fieldBridge.el.remove();
                const schema = opts.getSchemaForLayer!(layerId);
                // The baseline follows the bridge: after a layer change the new form starts
                // clean, and `isDirty` must say so.
                seededValues = seedValues(schema, {});
                fieldBridge = createFieldRendererBridge(schema, seededValues, {
                    lang: getCurrentLang(),
                });
                body.appendChild(fieldBridge.el);
            };

            selectEl?.addEventListener("change", () => {
                if (!headerSlot || !selectEl) return;
                const newLayerId = headerSlot.getValue() ?? "";
                // Confirm before discarding entered values; revert the select on cancel.
                if (opts.confirmCancelOnDirty && isDirty()) {
                    void confirmDiscard().then((ok) => {
                        if (!ok) {
                            selectEl.value = prevLayerId;
                            return;
                        }
                        prevLayerId = newLayerId;
                        reloadBridge(newLayerId);
                    });
                    return;
                }
                prevLayerId = newLayerId;
                reloadBridge(newLayerId);
            });
        }

        // ── Footer ───────────────────────────────────────────────────────────
        const footer = _el("div", "gl-form-modal__footer");

        const btnCancel = _el("button", "gl-form-modal__btn gl-form-modal__btn-cancel");
        btnCancel.type = "button";
        btnCancel.textContent = label("editor.modal.btn.cancel", opts.labelKeys);
        btnCancel.setAttribute("aria-label", label("editor.modal.btn.cancel", opts.labelKeys));

        const btnSave = _el("button", "gl-form-modal__btn gl-form-modal__btn-save");
        btnSave.type = "button";
        btnSave.textContent = label("editor.modal.btn.save", opts.labelKeys);
        btnSave.setAttribute("aria-label", label("editor.modal.btn.save", opts.labelKeys));

        // Delete is opt-in per open() call: no hook, no button, no layout shift.
        const btnDelete = options.onDelete
            ? _el("button", "gl-form-modal__btn gl-form-modal__btn-delete")
            : null;
        if (btnDelete) {
            btnDelete.type = "button";
            btnDelete.textContent = label("editor.modal.btn.delete", opts.labelKeys);
            btnDelete.setAttribute("aria-label", label("editor.modal.btn.delete", opts.labelKeys));
            footer.appendChild(btnDelete);
        }

        footer.appendChild(btnCancel);
        footer.appendChild(btnSave);

        panel.appendChild(header);
        panel.appendChild(body);
        panel.appendChild(footer);
        overlay.appendChild(panel);
        document.body.appendChild(overlay);
        // A keyboard shrinks the VISUAL viewport, not the layout one: see visual-viewport.ts.
        releaseViewport = followVisualViewport(overlay, body);

        // ── Event wiring ─────────────────────────────────────────────────────
        trap = createFocusTrap(panel, () => doClose(false));

        btnClose.addEventListener("click", () => doClose(false));
        btnCancel.addEventListener("click", () => doClose(false));

        btnSave.addEventListener("click", () => {
            void handleSave();
        });

        btnDelete?.addEventListener("click", () => {
            void handleDelete();
        });

        /**
         * Toggles the busy state during persistence: the button whose work runs is busy, the
         * others are held, and Save shows its spinner while it saves. Never `disabled` — the
         * user has just pressed one of them, and a focused button that becomes disabled drops
         * the focus to <body>.
         */
        function setFooterBusy(on: boolean, working: HTMLButtonElement = btnSave): void {
            busy = on;
            for (const b of [btnClose, btnSave, btnCancel, btnDelete]) {
                if (b) holdButton(b, on);
            }
            setBusy(working, on);
            btnSave.classList.toggle("gl-form-modal__btn-save--busy", on && working === btnSave);
        }

        /**
         * Awaits `onDelete` under the busy state. Deliberately does NOT close:
         * see `ModalOpenOptions.onDelete` — the caller confirms and closes,
         * because a declined confirmation must leave the modal open and only
         * the caller knows it was declined. No validation runs first either:
         * deleting a form holding invalid values is legitimate.
         */
        async function handleDelete(): Promise<void> {
            const onDelete = currentOptions?.onDelete;
            if (!onDelete) return;
            setFooterBusy(true, btnDelete ?? undefined);
            try {
                await onDelete();
            } catch {
                // Swallowed like handleSave's: the caller surfaces the failure.
                // Not optional — the click handler calls this as `void
                // handleDelete()`, so a rejection escaping here becomes an
                // unhandled rejection that fails the run.
            } finally {
                // Guard the teardown race: the caller normally closes inside the
                // hook, which nulls `overlay` and disposes these nodes.
                if (overlay) setFooterBusy(false, btnDelete ?? undefined);
            }
        }

        /**
         * Validates, then awaits `onSave`. Closes on success WITHOUT firing
         * onCancel; on failure keeps the modal open (busy cleared) so the user
         * can retry — the caller has already surfaced the error.
         */
        async function handleSave(): Promise<void> {
            if (!fieldBridge || !overlay) return;
            if (!fieldBridge.validate()) {
                // 🛑 THIS RETURN WAS BARE, AND IT IS THE DEFECT. `validate()` filled an error
                // map nothing read, so clicking "Enregistrer" on an invalid form produced
                // strictly nothing on screen — no message, no focus move, no busy state: the
                // modal simply stayed open, identical, and read as an unresponsive interface.
                // `validate()` now paints; what is left here is to take the user TO the
                // message, since a field painted below the fold is still a silent refusal.
                const first = fieldBridge.firstInvalidControl();
                first?.scrollIntoView({ block: "nearest" });
                first?.focus?.();
                return;
            }
            const values = fieldBridge.getValues();
            const layerId = headerSlot?.getValue() ?? "";
            const onSave = currentOptions?.onSave;
            if (!onSave) {
                doClose(true, "save");
                return;
            }
            setFooterBusy(true);
            try {
                await onSave(values, layerId);
                doClose(true, "save");
            } catch {
                setFooterBusy(false);
            }
        }

        // Desktop: backdrop click closes modal
        overlay.addEventListener("click", (e) => {
            if (!isMobile() && e.target === overlay) doClose(false);
        });

        // Responsive breakpoint listener (mediaQuery already created above)
        mediaQuery?.addEventListener("change", onBreakpointChange);
    }

    return {
        open(options) {
            if (overlay) doClose(true);
            build(options);
            trap.activate();
        },
        close(force = false) {
            doClose(force);
        },
        isOpen() {
            return overlay !== null;
        },
        getState() {
            if (!overlay || !fieldBridge) return null;
            return {
                layerId: headerSlot?.getValue() ?? "",
                values: fieldBridge.getValues(),
                dirty: isDirty(),
            };
        },
        destroy() {
            if (overlay) doClose(true);
        },
    };
}
