/*!
 * @geoleaf/field-renderer — gallery component (multi-image upload)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * Stores one entry per image: the URL its upload returned, or whatever the host's upload strategy
 * answered for a file it keeps (an opaque token, resolved for display by the host's preview
 * resolver). An entry the data already holds may be an object `{ src, credit?, page? }`: it is
 * moved and written back as it is, and its credit is shown, never edited. Without a host strategy, uploads via fetch to
 * fieldConfig.uploadEndpoint, and falls back to a local object URL when there is none.
 * fieldConfig extras:
 *   uploadEndpoint?: string   — POST endpoint; response must be JSON { url: string }
 *   maxCount?: number         — maximum number of images (default 20)
 *   maxSizeMb?: number        — TARGET size in MB after compression (default 5). Larger
 *                               images are resized+recompressed to fit; rejected only past 5× that
 *                               value before compression. See `image-compress.ts`.
 *   keepMetadata?: boolean    — `true` to send a photo with its metadata (position, date,
 *                               device). Default false: they are taken out first.
 * https://geoleaf.dev
 */
import type { ComponentDefinition, FieldConfig, RenderCtx } from "../contract.js";
import { required as vRequired } from "../validators.js";
import { _el, _getLabel, _getLabelWith } from "../helpers.js";

import {
    ACCEPTED_ACCEPT,
    _openLightboxResolved,
    _resolveImageSrc,
    _uploadFile,
    _validateFile,
} from "./field-media.js";
import { compressToFit, PRECOMPRESSION_FACTOR, type PhotoFieldConfig } from "./image-compress.js";

/**
 * One entry of a gallery: an address or a token, or an object carrying the credit of the photo.
 */
export type GalleryEntry =
    string | { readonly src: string; readonly credit?: string; readonly page?: string };

/**
 * A text an entry holds; empty when it has none. The value comes from data, so its shape is
 * checked rather than believed: an entry that is neither form stays in the list, without a photo.
 */
function _entryText(entry: unknown, key: "src" | "credit"): string {
    if (typeof entry === "string") return key === "src" ? entry : "";
    if (typeof entry !== "object" || entry === null) return "";
    const text = (entry as Partial<Record<"src" | "credit", unknown>>)[key];
    return typeof text === "string" ? text : "";
}

/** Writes the credits of the photos that have one, each under the number of its photo. */
function _renderCredits(list: HTMLElement, entries: readonly GalleryEntry[]): void {
    list.replaceChildren();
    entries.forEach((entry, idx) => {
        const credit = _entryText(entry, "credit").trim();
        if (!credit) return;
        const line = _el("li");
        line.value = idx + 1;
        line.textContent = credit;
        list.appendChild(line);
    });
    list.hidden = list.childElementCount === 0;
}

function formRender(
    value: GalleryEntry[] | null | undefined,
    fieldConfig: PhotoFieldConfig,
    onChange: (v: GalleryEntry[]) => void,
    ctx: RenderCtx
): HTMLElement {
    const entries: GalleryEntry[] = Array.isArray(value) ? [...value] : [];
    const endpoint = fieldConfig.uploadEndpoint as string | undefined;
    const maxCount = fieldConfig.maxCount != null ? Number(fieldConfig.maxCount) : 20;
    const maxSizeMb = fieldConfig.maxSizeMb != null ? Number(fieldConfig.maxSizeMb) : 5;
    let dragSrcIdx: number | null = null;

    // A group under a legend, and not a label tied to the hidden file input: the group is the
    // control that stays while the grid is rebuilt, so the error can describe it.
    const wrap = _el("fieldset", "gl-form-field gl-form-gallery");

    const labelEl = _el("legend", "gl-form-label");
    labelEl.textContent = fieldConfig.label;
    if (fieldConfig.required) labelEl.dataset.required = "true";

    const grid = _el("div", "gl-form-gallery__editor");

    const creditsEl = _el("ol", "gl-form-gallery__credits");

    const errorEl = _el("span", "gl-form-error");
    errorEl.hidden = true;

    function renderGrid(): void {
        grid.replaceChildren();
        _renderCredits(creditsEl, entries);
        entries.forEach((entry, idx) => {
            const url = _entryText(entry, "src");
            const item = _el("div", "gl-form-gallery__item");
            item.draggable = !ctx.readOnly;

            const img = _el("img");
            // Protocol-checked like the side-panel path, and resolved through the host first:
            // a capture waiting for its upload is held as an opaque token, and only the host
            // can read its store. The item itself stays in the grid either way, so `idx`
            // keeps matching `entries`.
            // ⚠️ The `src` is set asynchronously, on THIS element: a grid rebuilt while the
            // read was in flight has dropped it, so a late answer cannot land on another photo.
            void _resolveImageSrc(url).then((src) => {
                img.src = src;
            });
            img.className = "gl-form-gallery__thumb";
            img.alt = "";
            img.style.cursor = "zoom-in";
            img.addEventListener("click", () => void _openLightboxResolved(url));

            const removeBtn = _el("button");
            removeBtn.type = "button";
            removeBtn.className = "gl-form-gallery__remove";
            removeBtn.textContent = "×";
            removeBtn.setAttribute("aria-label", _getLabelWith("form.aria.galleryRemove", idx + 1));
            removeBtn.disabled = !!ctx.readOnly;
            removeBtn.addEventListener("click", () => {
                entries.splice(idx, 1);
                onChange([...entries]);
                renderGrid();
                // The button is gone with its photo: the focus goes to the photo now in its
                // place, else to the add button — never back to <body>.
                const removes = grid.querySelectorAll<HTMLElement>(".gl-form-gallery__remove");
                const next =
                    removes[idx] ??
                    grid.querySelector<HTMLElement>(".gl-form-gallery__add-slot") ??
                    removes[removes.length - 1];
                next?.focus();
            });

            item.addEventListener("dragstart", () => {
                dragSrcIdx = idx;
                item.classList.add("is-dragging");
            });
            item.addEventListener("dragend", () => {
                dragSrcIdx = null;
                item.classList.remove("is-dragging");
            });
            item.addEventListener("dragover", (e) => {
                e.preventDefault();
                item.classList.add("is-over");
            });
            item.addEventListener("dragleave", () => item.classList.remove("is-over"));
            item.addEventListener("drop", (e) => {
                e.preventDefault();
                item.classList.remove("is-over");
                if (dragSrcIdx == null || dragSrcIdx === idx) return;
                const [moved] = entries.splice(dragSrcIdx, 1);
                if (moved === undefined) return;
                entries.splice(idx, 0, moved);
                onChange([...entries]);
                renderGrid();
            });

            item.appendChild(img);
            item.appendChild(removeBtn);
            if (!ctx.readOnly && entries.length > 1) item.appendChild(moveButtons(idx));
            grid.appendChild(item);
        });

        // Upload slot (shown when below maxCount)
        if (!ctx.readOnly && entries.length < maxCount) {
            // A real button: the clickable `div` around an input hidden by `display: none` could
            // not be reached from the keyboard, so no photo could be added without a pointer.
            const addSlot = _el("button", "gl-form-gallery__add-slot");
            addSlot.type = "button";

            const fileInput = _el("input");
            fileInput.type = "file";
            fileInput.accept = ACCEPTED_ACCEPT;
            fileInput.multiple = true;
            fileInput.id = `gl-field-${fieldConfig.id}-file`;
            fileInput.className = "gl-form-image__file-input";

            fileInput.addEventListener("change", () => {
                void handleFiles(Array.from(fileInput.files ?? []));
                fileInput.value = "";
            });

            addSlot.addEventListener("click", () => fileInput.click());
            addSlot.addEventListener("dragover", (e) => {
                e.preventDefault();
                addSlot.classList.add("is-over");
            });
            addSlot.addEventListener("dragleave", () => addSlot.classList.remove("is-over"));
            addSlot.addEventListener("drop", (e) => {
                e.preventDefault();
                addSlot.classList.remove("is-over");
                void handleFiles(Array.from(e.dataTransfer?.files ?? []));
            });

            const addLabel = _el("span");
            addLabel.textContent = "+";
            addLabel.setAttribute("aria-hidden", "true");
            const addWords = _el("span", "gl-form-sr-only");
            addWords.textContent = _getLabel("form.label.galleryAdd");
            addSlot.append(addLabel, addWords);
            grid.append(addSlot, fileInput);
        }
    }

    /**
     * Moves the photo at `from` by one place, keeping the focus on the button pressed — on its
     * other one when the photo reached an end. The buttons are the keyboard's and the finger's
     * way; dragging stays for the mouse. The new place is said by the focused button's own name
     * (« move photo 2 back »): no announcer is pulled in for it.
     */
    function move(from: number, to: number, direction: "up" | "down"): void {
        const [moved] = entries.splice(from, 1);
        if (moved === undefined) return;
        entries.splice(to, 0, moved);
        onChange([...entries]);
        renderGrid();
        const item = grid.querySelectorAll(".gl-form-gallery__item")[to];
        const same = item?.querySelector<HTMLButtonElement>(`.gl-form-gallery__move--${direction}`);
        const other = item?.querySelector<HTMLButtonElement>(
            direction === "up" ? ".gl-form-gallery__move--down" : ".gl-form-gallery__move--up"
        );
        (same && !same.disabled ? same : other)?.focus();
    }

    /** The two buttons that move the photo at `idx` one place back or forth. */
    function moveButtons(idx: number): HTMLElement {
        const box = _el("div", "gl-form-gallery__moves");
        const up = _el("button", "gl-form-gallery__move gl-form-gallery__move--up");
        up.type = "button";
        up.textContent = "‹";
        up.setAttribute("aria-label", _getLabelWith("form.aria.galleryMoveUp", idx + 1));
        up.disabled = idx === 0;
        up.addEventListener("click", () => move(idx, idx - 1, "up"));
        const down = _el("button", "gl-form-gallery__move gl-form-gallery__move--down");
        down.type = "button";
        down.textContent = "›";
        down.setAttribute("aria-label", _getLabelWith("form.aria.galleryMoveDown", idx + 1));
        down.disabled = idx === entries.length - 1;
        down.addEventListener("click", () => move(idx, idx + 1, "down"));
        box.append(up, down);
        return box;
    }

    async function handleFiles(files: File[]): Promise<void> {
        errorEl.hidden = true;
        for (const file of files) {
            if (entries.length >= maxCount) break;
            // Same shape as the `image` component: the refusal on the declared type and the size
            // is SYNCHRONOUS; the content is judged, and the metadata taken out, just after.
            // `maxSizeMb` is the size aimed for AFTER compression. See `image-compress.ts`.
            const preErr = _validateFile(file, maxSizeMb * PRECOMPRESSION_FACTOR);
            if (preErr) {
                errorEl.textContent = _getLabel(preErr);
                errorEl.hidden = false;
                continue;
            }
            const outcome = await compressToFit(file, maxSizeMb, fieldConfig);
            if (outcome.error) {
                errorEl.textContent = _getLabel(outcome.error);
                errorEl.hidden = false;
                continue;
            }
            // 🛑 ONE ROAD, WITH OR WITHOUT AN ENDPOINT — the `image` component's. This used
            // to call the upload without the field it came from, so a host that kept the file
            // could not say which attribute to write its URL back to; and with no endpoint it
            // wrote a `URL.createObjectURL` value straight into the list — an object URL dies
            // with the document, so the photos were gone at the next reload. The host strategy
            // is now handed the field, and `null` for an endpoint it then knows is absent;
            // without a host, `_uploadFile` falls back to the object URL itself.
            try {
                const url = await _uploadFile(outcome.file, endpoint ?? null, fieldConfig.id);
                entries.push(url);
                onChange([...entries]);
                renderGrid();
            } catch {
                errorEl.textContent = _getLabel("form.error.uploadFailed");
                errorEl.hidden = false;
            }
        }
    }

    renderGrid();
    wrap.appendChild(labelEl);
    wrap.appendChild(grid);
    wrap.appendChild(creditsEl);
    wrap.appendChild(errorEl);
    return wrap;
}

function validator(
    value: GalleryEntry[] | null | undefined,
    fieldConfig: FieldConfig
): string | null {
    if (fieldConfig.required) {
        const err = vRequired(value);
        if (err) return err;
    }
    return null;
}

/**
 * An ordered set of photos, each a URL or an object carrying its credit ({@link GalleryEntry}). The
 * form allows adding, moving and removing entries; it shows the credits, and never changes them.
 *
 * Registered under the id `gallery`, and selected when a field declares `"type": "gallery"`.
 * Like every component it exposes two surfaces: `formRender` (editable, honouring `ctx.readOnly`) and `validator`.
 */
export const galleryComponent: ComponentDefinition<GalleryEntry[]> = {
    id: "gallery",
    defaults: [],
    formRender,
    validator,
};
