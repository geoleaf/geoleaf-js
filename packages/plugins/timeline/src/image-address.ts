/*!
 * @geoleaf-plugins/timeline — The address of an image, by date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** Reads and writes the date in the address of an image: `{time}`, or a query parameter. */

const TOKEN = /\{time\}|%7Btime%7D/gi;

/**
 * The address of a date.
 *
 * @param template - The address: tiles or picture.
 * @param date - The date, as the profile writes it.
 * @param param - The query parameter to set, or `null` when the address holds `{time}`.
 * @returns The address.
 */
export function addressAt(template: string, date: string, param: string | null): string {
    const value = encodeURIComponent(date);
    if (param === null) return template.replace(TOKEN, value);
    const [path = "", query = ""] = template.split("?", 2);
    const kept = query
        .split("&")
        .filter((p) => p !== "" && p.split("=", 1)[0]?.toLowerCase() !== param.toLowerCase());
    return `${path}?${[...kept, `${param}=${value}`].join("&")}`;
}

/** The addresses a source is drawn from. */
export function addressesOf(source: Readonly<Record<string, unknown>> | undefined): string[] {
    const tiles = source?.["tiles"];
    if (Array.isArray(tiles)) return tiles.map(String);
    return typeof source?.["url"] === "string" ? [source["url"]] : [];
}

/** Whether an address says where its date goes. */
export function holdsDate(template: string): boolean {
    return template.search(TOKEN) >= 0;
}
