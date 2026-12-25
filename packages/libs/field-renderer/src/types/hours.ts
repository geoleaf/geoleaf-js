/*!
 * @geoleaf/field-renderer — hours component (weekly schedule)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * Stores Record<string, Array<{ open: string; close: string; closed: boolean }>>.
 * Keys are day codes: mon, tue, wed, thu, fri, sat, sun.
 * fieldConfig extras:
 *   firstDay?: 'mon' | 'sun'  — display order (default 'mon')
 * https://geoleaf.dev
 */
import type { ComponentDefinition, FieldConfig, RenderCtx } from "../contract.js";
import { _el, _getLabel, _getLabelWith } from "../helpers.js";

interface DaySlot {
    open: string;
    close: string;
    closed: boolean;
}

type HoursValue = Record<string, DaySlot[]>;

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
type DayCode = (typeof DAYS)[number];

function _getDayOrder(firstDay: string): DayCode[] {
    if (firstDay === "sun") {
        return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    }
    return [...DAYS];
}

/**
 * A day's short name, from the label catalogue (`form.hours.day.<code>`).
 *
 * The days, « Closed » and « Copy to all days » used to live in tables of this file: translated,
 * but out of the catalogue, so a host could override every label of the form except these.
 */
function _getDayLabel(day: DayCode): string {
    return _getLabel(`form.hours.day.${day}`);
}

function _emptyDay(): DaySlot {
    return { open: "08:00", close: "18:00", closed: false };
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function formRender(
    value: HoursValue | null | undefined,
    fieldConfig: FieldConfig,
    onChange: (v: HoursValue) => void,
    ctx: RenderCtx
): HTMLElement {
    const firstDay = (fieldConfig.firstDay as string | undefined) ?? "mon";
    const dayOrder = _getDayOrder(firstDay);
    const closedLabel = _getLabel("form.hours.closed");
    const copyAllLabel = _getLabel("form.hours.copyAll");

    const hours: HoursValue = {};
    for (const day of DAYS) {
        hours[day] = value?.[day]?.map((s) => ({ ...s })) ?? [_emptyDay()];
    }

    // A group under its legend: a bare `span` named nothing, and the inputs inside it were read
    // without the field they belong to.
    const wrap = _el("fieldset", "gl-form-field gl-form-hours");

    const labelEl = _el("legend", "gl-form-label");
    labelEl.textContent = fieldConfig.label;
    if (fieldConfig.required) labelEl.dataset.required = "true";

    const table = _el("table", "gl-form-hours__editor");
    // A layout grid, not a data table: each input carries its day in its own name.
    table.setAttribute("role", "presentation");
    const rows: Array<{
        slot: DaySlot;
        closedChk: HTMLInputElement;
        openInput: HTMLInputElement;
        closeInput: HTMLInputElement;
    }> = [];

    const errorEl = _el("span", "gl-form-error");
    errorEl.hidden = true;

    function emit(): void {
        onChange({ ...hours });
    }

    for (const day of dayOrder) {
        const slot = hours[day]?.[0] ?? _emptyDay();
        const tr = _el("tr", "gl-form-hours__row");

        const dayTd = _el("td", "gl-form-hours__day");
        dayTd.textContent = _getDayLabel(day);

        const closedTd = _el("td", "gl-form-hours__closed");
        const closedChk = _el("input");
        closedChk.type = "checkbox";
        // Prefixed by the field: two hours fields on one form shared `gl-hours-mon-closed`.
        closedChk.id = `gl-field-${fieldConfig.id}-${day}-closed`;
        closedChk.checked = slot.closed;
        closedChk.disabled = !!ctx.readOnly;
        const closedLbl = _el("label");
        closedLbl.htmlFor = closedChk.id;
        closedLbl.textContent = closedLabel;
        // Named by its day AND its label: seven boxes all read « Closed » outside the grid,
        // while the time fields of the same row say their day.
        dayTd.id = `${closedChk.id}-day`;
        closedLbl.id = `${closedChk.id}-label`;
        closedChk.setAttribute("aria-labelledby", `${dayTd.id} ${closedLbl.id}`);
        closedTd.appendChild(closedChk);
        closedTd.appendChild(closedLbl);

        const openTd = _el("td");
        const openInput = _el("input");
        openInput.type = "time";
        openInput.className = "gl-form-input gl-form-hours__time";
        openInput.value = slot.open;
        openInput.disabled = !!ctx.readOnly || slot.closed;
        openInput.setAttribute(
            "aria-label",
            _getLabelWith("form.aria.hoursOpen", _getDayLabel(day))
        );

        const closeTd = _el("td");
        const closeInput = _el("input");
        closeInput.type = "time";
        closeInput.className = "gl-form-input gl-form-hours__time";
        closeInput.value = slot.close;
        closeInput.disabled = !!ctx.readOnly || slot.closed;
        closeInput.setAttribute(
            "aria-label",
            _getLabelWith("form.aria.hoursClose", _getDayLabel(day))
        );

        // Copy-to-all button on the first row
        const actionTd = _el("td");
        if (day === dayOrder[0]) {
            const copyBtn = _el("button");
            copyBtn.type = "button";
            copyBtn.className = "gl-form-hours__copy-all";
            copyBtn.textContent = copyAllLabel;
            copyBtn.disabled = !!ctx.readOnly;
            copyBtn.addEventListener("click", () => {
                const src = { ...(hours[day]?.[0] ?? _emptyDay()) };
                for (const d of DAYS) {
                    hours[d] = [{ ...src }];
                }
                // The rows are updated IN PLACE: the field used to be rebuilt and swapped,
                // which dropped the focus from this very button and the bridge's wiring of
                // the field's error slot with it.
                for (const row of rows) {
                    Object.assign(row.slot, src);
                    row.closedChk.checked = src.closed;
                    row.openInput.value = src.open;
                    row.closeInput.value = src.close;
                    row.openInput.disabled = src.closed;
                    row.closeInput.disabled = src.closed;
                }
                emit();
            });
            actionTd.appendChild(copyBtn);
        }

        closedChk.addEventListener("change", () => {
            slot.closed = closedChk.checked;
            openInput.disabled = closedChk.checked;
            closeInput.disabled = closedChk.checked;
            hours[day] = [{ ...slot }];
            emit();
        });

        openInput.addEventListener("change", () => {
            if (TIME_PATTERN.test(openInput.value)) {
                slot.open = openInput.value;
                hours[day] = [{ ...slot }];
                emit();
                errorEl.hidden = true;
            } else {
                errorEl.textContent = _getLabel("form.error.timeFormat");
                errorEl.hidden = false;
            }
        });

        closeInput.addEventListener("change", () => {
            if (TIME_PATTERN.test(closeInput.value)) {
                slot.close = closeInput.value;
                hours[day] = [{ ...slot }];
                emit();
                errorEl.hidden = true;
            } else {
                errorEl.textContent = _getLabel("form.error.timeFormat");
                errorEl.hidden = false;
            }
        });

        rows.push({ slot, closedChk, openInput, closeInput });
        openTd.appendChild(openInput);
        closeTd.appendChild(closeInput);
        tr.appendChild(dayTd);
        tr.appendChild(closedTd);
        tr.appendChild(openTd);
        tr.appendChild(closeTd);
        tr.appendChild(actionTd);
        table.appendChild(tr);
    }

    wrap.appendChild(labelEl);
    wrap.appendChild(table);
    wrap.appendChild(errorEl);
    return wrap;
}

function validator(value: HoursValue | null | undefined, fieldConfig: FieldConfig): string | null {
    if (!fieldConfig.required) return null;
    if (!value || Object.keys(value).length === 0) return "form.error.required";
    return null;
}

/**
 * Opening hours: per-day slots, each a start/end pair. The heaviest component of the set — a day may carry several slots or none.
 *
 * Registered under the id `hours`, and selected when a field declares `"type": "hours"`.
 * Like every component it exposes two surfaces: `formRender` (editable, honouring `ctx.readOnly`) and `validator`.
 */
export const hoursComponent: ComponentDefinition<HoursValue> = {
    id: "hours",
    defaults: Object.fromEntries(DAYS.map((d) => [d, [_emptyDay()]])),
    formRender,
    validator,
};
