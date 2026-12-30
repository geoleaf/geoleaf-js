/**
 * The part of the core's interface a plugin talks to, for its tests: it shows one panel, one band
 * and one tool at a time, moves each into the page the way the real one does, and answers what is
 * open. It draws nothing.
 *
 * The real one is `packages/core/src/kernel/ui/shell/`: the contract is judged there, and in a
 * browser by the end-to-end suite.
 *
 * @typedef {import("./fake-interface.mjs").FakePane} FakePane
 * @typedef {import("./fake-interface.mjs").FakeTool} FakeTool
 * @typedef {import("./fake-interface.mjs").FakeOption} FakeOption
 */

/** @returns {import("./fake-interface.mjs").FakeInterface} */
export function createFakeInterface() {
    /** @type {Map<string, FakePane>} */
    const panes = new Map();
    /** @type {Map<string, FakeTool>} */
    const tools = new Map();
    const holder = document.createElement("div");
    holder.className = "fake-interface";
    // Where a closed panel stays: in the page, out of sight, as the real one keeps it.
    const closed = document.createElement("div");
    closed.hidden = true;
    document.body.append(holder, closed);
    /** @type {string | null} */
    let panel = null;
    /** @type {string | null} */
    let band = null;
    /** @type {string | null} */
    let tool = null;
    /** @type {readonly FakeOption[]} */
    let options = [];
    /** @param {FakePane} pane */
    const take = (pane) => {
        pane.onOpen?.();
        const el = document.querySelector(pane.selector);
        if (el) holder.append(el);
    };
    /** @param {string | null} id */
    const settle = (id) => {
        const pane = id === null ? undefined : panes.get(id);
        if (!pane) return;
        const el = document.querySelector(pane.selector);
        if (el?.parentElement === holder) closed.append(el);
        pane.onClose?.();
    };
    const UI = {
        /** @param {object} pane */
        registerPanelPane(pane) {
            const registered = /** @type {FakePane} */ (pane);
            panes.set(registered.id, registered);
        },
        /** @param {string} id */
        openPane(id) {
            const pane = panes.get(id);
            if (!pane || pane.isAvailable?.() === false) return false;
            const previous = pane.isBand ? band : panel;
            if (previous === id) return true;
            if (pane.isBand) band = id;
            else panel = id;
            settle(previous);
            take(pane);
            return true;
        },
        /** @param {string} [id] */
        closePane(id) {
            if (id !== undefined && id === band) {
                band = null;
                settle(id);
            } else if (panel !== null && (id === undefined || id === panel)) {
                const previous = panel;
                panel = null;
                settle(previous);
            }
        },
        getOpenPanel: () => panel,
        /** @param {object} item */
        registerMapTool(item) {
            const registered = /** @type {FakeTool} */ (item);
            tools.set(registered.id, registered);
        },
        /** @param {string} id */
        openMapTool(id) {
            const opened = tools.get(id);
            if (!opened) return false;
            if (tool === id) return true;
            UI.closeMapTool();
            tool = id;
            opened.start({
                show(next) {
                    options = next;
                    for (const { element } of next) if (element) holder.append(element);
                },
            });
            return true;
        },
        /** @param {string} [id] */
        closeMapTool(id) {
            if (tool === null || (id !== undefined && id !== tool)) return;
            const stopped = tool;
            tool = null;
            options = [];
            tools.get(stopped)?.stop();
        },
        getOpenMapTool: () => tool,
    };
    return {
        UI,
        holder,
        /** The band shown, or `null`. */
        band: () => band,
        /** What the running tool shows: texts, buttons and elements. */
        options: () => options,
        /** Presses a button of the running tool, by its label. */
        press(label, isFromKeyboard = false) {
            const found = options.find((option) => option.label === label);
            if (!found) throw new Error(`no option: ${label}`);
            if (found.isDisabled) throw new Error(`option of no use now: ${label}`);
            found.run?.(isFromKeyboard);
        },
        hasUnsavedInput: () => tool !== null && tools.get(tool)?.hasUnsavedInput?.() === true,
    };
}
