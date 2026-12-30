/**
 * Mock Config for plugin-storage tests
 */
const Config = {
    get(key: string, defaultValue?: unknown): unknown {
        if (key === "data.profilesBasePath") return defaultValue || "../profiles";
        return defaultValue;
    },
};
export { Config };
