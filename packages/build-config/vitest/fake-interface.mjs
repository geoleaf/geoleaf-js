/**
 * The part of the core's interface a plugin talks to, for its tests: it shows one panel, one band
 * and one tool at a time, moves each into the page the way the real one does, and answers what is
 * open. It draws nothing.
 *
 * The real one is `packages/core/src/kernel/ui/shell/`: the contract is judged there, and in a
 * browser by the end-to-end suite.
 */
export function createFakeInterface() {
    const panes = new Map();
    const tools = new Map();
    const holder = document.createElement("div");
    holder.className = "fake-interface";
    // Where a closed panel stays: in the page, out of sight, as the real one keeps it.
    const closed = document.createElement("div");
    closed.hidden = true;
    document.body.append(holder, closed);
    let panel = null;
    let band = null;
    let tool = null;
    let options = [];
    const isOffered = (item) => item !== undefined && item.isAvailable?.() !== false;
    const take = (pane) => {
        pane.onOpen?.();
        const el = document.querySelector(pane.selector);
        if (el) holder.append(el);
    };
    const settle = (id) => {
        if (id === null) return;
        const el = document.querySelector(panes.get(id).selector);
        if (el?.parentElement === holder) closed.append(el);
        panes.get(id).onClose?.();
    };
    const UI = {
        registerPanelPane: (pane) => void panes.set(pane.id, pane),
        openPane(id) {
            const pane = panes.get(id);
            if (!isOffered(pane)) return false;
            const previous = pane.isBand ? band : panel;
            if (previous === id) return true;
            if (pane.isBand) band = id;
            else panel = id;
            settle(previous);
            take(pane);
            return true;
        },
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
        registerMapTool: (item) => void tools.set(item.id, item),
        openMapTool(id) {
            if (!tools.has(id)) return false;
            if (tool === id) return true;
            UI.closeMapTool();
            tool = id;
            tools.get(id).start({
                show(next) {
                    options = next;
                    for (const { element } of next) if (element) holder.append(element);
                },
            });
            return true;
        },
        closeMapTool(id) {
            if (tool === null || (id !== undefined && id !== tool)) return;
            const stopped = tool;
            tool = null;
            options = [];
            tools.get(stopped).stop();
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
            found.run(isFromKeyboard);
        },
        hasUnsavedInput: () => tools.get(tool)?.hasUnsavedInput?.() === true,
    };
}
