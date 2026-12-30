/** One option of a running tool, as the plugin gave it. */
interface FakeOption {
    readonly label?: string;
    readonly icon?: string;
    readonly iconPath?: string;
    readonly description?: string;
    readonly isPressed?: boolean;
    readonly isDisabled?: boolean;
    readonly text?: string;
    readonly heading?: string;
    readonly element?: HTMLElement;
    run?(isFromKeyboard: boolean): void;
}

/** A panel or a band, as a plugin registers it. */
interface FakePane {
    readonly id: string;
    readonly selector: string;
    readonly isBand?: boolean;
    isAvailable?(): boolean;
    onOpen?(): void;
    onClose?(): void;
}

/** A map tool, as a plugin registers it. */
interface FakeTool {
    readonly id: string;
    start(host: { show(options: readonly FakeOption[]): void }): void;
    stop(): void;
    hasUnsavedInput?(): boolean;
}

/** The interface, reduced to what a plugin asks of it. */
interface FakeInterface {
    /** To be put in `GeoLeaf.UI`. */
    readonly UI: {
        registerPanelPane(pane: object): void;
        openPane(id: string): boolean;
        closePane(id?: string): void;
        getOpenPanel(): string | null;
        registerMapTool(tool: object): void;
        openMapTool(id: string): boolean;
        closeMapTool(id?: string): void;
        getOpenMapTool(): string | null;
    };
    readonly holder: HTMLElement;
    band(): string | null;
    options(): readonly FakeOption[];
    press(label: string, isFromKeyboard?: boolean): void;
    hasUnsavedInput(): boolean;
}

export function createFakeInterface(): FakeInterface;
