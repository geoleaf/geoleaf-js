/** The views of a config whose choices are all known: what the map gives when it bears everything. */
import type { FilterConfig } from "../../../src/capabilities/filter/types.js";
import type { FieldView, OptionsByField } from "../../../src/capabilities/filter/panel/render.js";

export const viewsOf = (
    config: Pick<FilterConfig, "fields">,
    options: OptionsByField = {}
): FieldView[] =>
    (config.fields ?? []).map((field) => ({ field, options: options[field.id] ?? {} }));
