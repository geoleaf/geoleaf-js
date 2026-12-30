/**
 * Mock formatters for plugin-storage tests (metrics.js dependency)
 */
function formatFileSize(): string {
    return "0 B";
}
function formatDateTime(date?: Date | null): string {
    return date ? date.toISOString() : "";
}
export { formatFileSize, formatDateTime };
