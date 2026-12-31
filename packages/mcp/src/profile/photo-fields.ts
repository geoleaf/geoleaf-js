/*!
 * @geoleaf/mcp — the photos the cards of a profile show
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A photo is a value of the data, not of the configuration: a card declares an image field, and
 * each feature holds an address. Nothing in the compiled profile names the host it is on, so the
 * page's policy refused every photo. The addresses are read here, from the embedded features and
 * from the table a join adds to them.
 *
 * Its credit is the property of the same name followed by `_credit`: `photo`, `photo_credit`.
 * The page it was published on, where its licence is stated, is `photo_page`.
 * A free licence asks for the author of each photo, not of the layer, so the export lists them.
 *
 * A gallery holds its photos in one property, each an address or `{ src, credit, page }`.
 *
 * Only GeoJSON features and CSV tables of the profile are read. A FlatGeobuf or a linked source
 * keeps its photos to itself: the page then refuses them, and its error names the host.
 */

import {
    type JsonObject,
    type JsonValue,
    type ProfileDraft,
    isJsonObject,
    layerAssets,
    layerIds,
    sanitizeJson,
} from "@geoleaf/profile-kit";

import {
    type Cell,
    parsedJson,
    PrepareError,
    readCsv,
    readGeoJson,
    type Table,
} from "../data/data-table.js";
import { readSourceText } from "../data/source-text.js";
import { declaredHosts } from "../preview/page-policy.js";
import { heldFields } from "./attribute-fields.js";
import { layerConfig } from "./open-profile.js";

/** What ends the name of the property holding a photo's credit. */
export const CREDIT_SUFFIX = "_credit";

/** What ends the name of the property holding the page a photo was published on. */
const PAGE_SUFFIX = "_page";

/** A photo a card shows, with its credit and its page when the data holds them. */
interface ShownPhoto {
    readonly address: string;
    readonly credit: string;
    readonly page: string;
}

/** The photos of one layer. */
export interface LayerPhotos {
    readonly layer: string;
    readonly photos: readonly ShownPhoto[];
}

/** The properties a layer's card shows with a widget. */
function propertiesShown(config: JsonObject, widget: "image" | "gallery"): string[] {
    return heldFields(config["attributes"])
        .filter((field) => field["widget"] === widget)
        .flatMap((field) => /^properties\.(.+)$/.exec(String(field["field"]))?.[1] ?? []);
}

/** A file of the profile as a table, or `null` when it is neither a GeoJSON nor a CSV that reads. */
function tableOf(path: string, bytes: Uint8Array): Table | null {
    try {
        if (/\.(geo)?json$/.test(path)) return readGeoJson(readSourceText(bytes).text);
        return path.endsWith(".csv") ? readCsv(readSourceText(bytes).text) : null;
    } catch (err) {
        if (err instanceof PrepareError) return null;
        throw err;
    }
}

/** The columns a photo is read from; `""` for one the data lacks. */
interface PhotoColumns {
    readonly address: string;
    readonly credit: string;
    readonly page: string;
}

/** The photos the columns of a table hold. */
function photosIn(table: Table, columns: PhotoColumns): ShownPhoto[] {
    if (columns.address === "" || !table.columns.includes(columns.address)) return [];
    return table.rows.flatMap(({ cells }): ShownPhoto[] => {
        const address = cells.get(columns.address);
        const textOf = (column: string): string => String(cells.get(column) ?? "").trim();
        if (typeof address !== "string" || !/^https:\/\//i.test(address)) return [];
        return [{ address, credit: textOf(columns.credit), page: textOf(columns.page) }];
    });
}

/** An entry of a gallery as a photo; none for an address that is not https. */
function photoOf(entry: JsonValue): ShownPhoto[] {
    const photo = isJsonObject(entry) ? entry : { src: entry };
    const textOf = (key: string): string => {
        const value = photo[key];
        return typeof value === "string" ? value.trim() : "";
    };
    const address = textOf("src");
    return /^https:\/\//i.test(address)
        ? [{ address, credit: textOf("credit"), page: textOf("page") }]
        : [];
}

/** The entries of a gallery's cell: a list of a feature reads back as its JSON (see `cellOf`). */
function entriesOf(cell: Cell | undefined): JsonValue[] {
    if (typeof cell !== "string" || !cell.startsWith("[")) return [];
    try {
        const entries = sanitizeJson(parsedJson(cell));
        return Array.isArray(entries) ? entries : [];
    } catch (err) {
        if (err instanceof PrepareError) return [];
        throw err;
    }
}

/** The photos the gallery of a table holds. */
function galleryIn(table: Table, property: string): ShownPhoto[] {
    if (!table.columns.includes(property)) return [];
    return table.rows.flatMap(({ cells }) => entriesOf(cells.get(property)).flatMap(photoOf));
}

/** The column of a joined table a property is read from, or `""`. */
function joinedColumn(config: JsonObject, property: string): string {
    const join = config["join"];
    const fields = isJsonObject(join) ? join["fields"] : undefined;
    const field = isJsonObject(fields) ? fields[property] : undefined;
    const column = isJsonObject(field) ? field["column"] : undefined;
    return typeof column === "string" ? column : "";
}

/**
 * The photos the cards of a profile show.
 *
 * @param draft - The profile.
 * @param bytes - The content of its data files, by path.
 * @returns One entry per layer that shows at least one photo.
 */
export function photosOf(
    draft: ProfileDraft,
    bytes: ReadonlyMap<string, Uint8Array>
): LayerPhotos[] {
    return layerIds(draft).flatMap((layer): LayerPhotos[] => {
        const config = layerConfig(draft, layer);
        const properties = propertiesShown(config, "image");
        const galleries = propertiesShown(config, "gallery");
        if (properties.length + galleries.length === 0) return [];
        const tables = layerAssets(draft, layer).flatMap((asset) => {
            const content = bytes.get(asset.path);
            const table = content === undefined ? null : tableOf(asset.path, content);
            return table === null ? [] : [{ table, isJoined: asset.path.endsWith(".csv") }];
        });
        const listed = galleries.flatMap((property) =>
            tables.flatMap(({ table, isJoined }) => (isJoined ? [] : galleryIn(table, property)))
        );
        const single = properties.flatMap((property) => {
            const own: PhotoColumns = {
                address: property,
                credit: `${property}${CREDIT_SUFFIX}`,
                page: `${property}${PAGE_SUFFIX}`,
            };
            const joined: PhotoColumns = {
                address: joinedColumn(config, own.address),
                credit: joinedColumn(config, own.credit),
                page: joinedColumn(config, own.page),
            };
            return tables.flatMap(({ table, isJoined }) =>
                photosIn(table, isJoined ? joined : own)
            );
        });
        const photos = [...single, ...listed];
        return photos.length === 0 ? [] : [{ layer, photos }];
    });
}

/**
 * The hosts the photos are on, as a page policy names them.
 *
 * @param layers - The photos, as {@link photosOf} reads them.
 * @returns The policy sources, without repeats.
 */
export function photoHosts(layers: readonly LayerPhotos[]): string[] {
    return declaredHosts(layers.map(({ photos }) => photos.map(({ address }) => address)));
}
