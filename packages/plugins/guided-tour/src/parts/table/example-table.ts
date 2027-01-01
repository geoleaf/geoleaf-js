/*!
 * @geoleaf-plugins/guided-tour — A table with rows to look at
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** Fills the table with a layer of the map, unless the user has chosen one. */
import { findMark } from "../../tour/marks.js";
import type { Stage } from "../../tour/stage.js";
import { showing } from "../example-layer.js";
import { isUnknownRecord } from "@geoleaf/host-runtime";
import type { LayerTest } from "../../tour/scene.js";

/** A layer the table can show. */
const isListed: LayerTest = ({ table }) => isUnknownRecord(table) && table["enabled"] === true;

/** Chooses the first layer of the list. `false`: none has rows. */
export async function fillTable(stage: Stage): Promise<boolean> {
    const hasRows = (): HTMLElement | null => findMark("table.sort");
    if (hasRows()) return true;
    if (!(await showing(isListed)(stage))) return false;
    const list = findMark("table.layer");
    if (!(list instanceof HTMLSelectElement)) return false;
    const first = await stage.until(() => [...list.options].find(({ value }) => value !== ""));
    if (!first) return false;
    stage.host.Table?.setLayer?.(first.value);
    return (await stage.until(hasRows)) !== null;
}
