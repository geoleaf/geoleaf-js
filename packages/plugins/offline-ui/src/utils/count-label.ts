/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * A label that carries one number, agreeing with it.
 */
import { tLabel as t } from "@geoleaf/host-runtime";

/**
 * Fills the `{0}` of a label with a count, in the singular form when there is one thing.
 *
 * The singular is the key followed by `_one`. A language that misses the key gets the key back:
 * the count is said anyway, after it.
 *
 * @param key - The label's key, in its plural form.
 * @param count - The number.
 * @returns The sentence.
 * @example
 * counted("storage.quarantine.requeued", 1); // « 1 saisie remise en file »
 */
export function counted(key: string, count: number): string {
    const one = `${key}_one`;
    const single = count === 1 ? t(one) : one;
    const label = single === one ? t(key) : single;
    return label.includes("{0}") ? label.replace("{0}", String(count)) : `${label} : ${count}`;
}
