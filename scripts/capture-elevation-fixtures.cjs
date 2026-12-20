#!/usr/bin/env node
/**
 * @file capture-elevation-fixtures.cjs
 * @description Captures the elevation corpus of the elevation-profile plugin. Run BY HAND, never
 * in CI.
 *
 * ## What the corpus answers
 *
 * One mountain path — Flégère → Lac Blanc, the line the routing corpus already holds — seen by
 * three elevation models that owe each other nothing: the altitudes of a routing engine, and two
 * public tile sets. The suite reads the tiles with the plugin's own code and compares the three. A
 * wrong decoding, a pixel grid off by one or a swapped axis puts one of them hundreds of metres
 * away; a single source could be wrong alone and look right.
 *
 * ## Why the second tile set is rewritten as PNG
 *
 * It serves WebP, which Node cannot decode. The browser decodes it here, with the options the
 * plugin uses, and its pixels are written back without loss. What reads a WebP tile on a page is
 * therefore NOT under test in Node: that is a browser's to say.
 *
 * No test calls these hosts, and no key is needed: both tile sets and the engine are public.
 *
 * Usage: node scripts/capture-elevation-fixtures.cjs
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { crc32, deflateSync } = require("node:zlib");
const { chromium } = require("@playwright/test");

const registry = require("./lib/packages.cjs");

const PLUGIN = registry.requireByDirName("elevation-profile").absDir;
const ROUTING = registry.requireByDirName("routing").absDir;
const OUT = path.join(PLUGIN, "fixtures");

/** The tile that holds the whole path at zoom 12. */
const TILE = "12/2126/1457";
const PNG_TILES = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${TILE}.png`;
const WEBP_TILES = `https://tiles.mapterhorn.com/${TILE}.webp`;
const HEIGHTS = "https://valhalla1.openstreetmap.de/height";
const HEADERS = { "user-agent": "geoleaf-fixture-capture" };

/**
 * Decodes an encoded polyline of six decimals, the engine's own form.
 *
 * @param {string} encoded The polyline.
 * @returns {[number, number][]} `[longitude, latitude]` pairs.
 */
function decodePolyline(encoded) {
    /** @type {[number, number][]} */
    const out = [];
    let at = 0;
    const last = [0, 0];
    const next = () => {
        let value = 0;
        let shift = 0;
        let byte;
        do {
            byte = encoded.charCodeAt(at++) - 63;
            value |= (byte & 31) << shift;
            shift += 5;
        } while (byte >= 32);
        return value & 1 ? ~(value >> 1) : value >> 1;
    };
    while (at < encoded.length) {
        last[0] = (last[0] ?? 0) + next();
        last[1] = (last[1] ?? 0) + next();
        out.push([last[1] / 1e6, last[0] / 1e6]);
    }
    return out;
}

/**
 * Fetches, or says which address failed.
 *
 * @param {string} url Address.
 * @param {RequestInit} [init] Request.
 * @returns {Promise<Response>} The response.
 */
async function get(url, init = {}) {
    const response = await fetch(url, { ...init, headers: { ...HEADERS, ...init.headers } });
    if (!response.ok) throw new Error(`${response.status} — ${url}`);
    return response;
}

/**
 * Decodes an image in the browser, untouched by colour management.
 *
 * @param {Buffer} image The image.
 * @param {string} type Its media type.
 * @returns {Promise<{ size: number, rgba: Buffer }>} Its pixels.
 */
async function pixelsOf(image, type) {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const read = await page.evaluate(
            async ({ base64, type }) => {
                const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
                const bitmap = await createImageBitmap(new Blob([bytes], { type }), {
                    colorSpaceConversion: "none",
                    premultiplyAlpha: "none",
                });
                const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
                if (!context) throw new Error("no 2D context");
                context.drawImage(bitmap, 0, 0);
                const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
                let text = "";
                for (const byte of data) text += String.fromCharCode(byte);
                return { size: bitmap.width, base64: btoa(text) };
            },
            { base64: image.toString("base64"), type }
        );
        return { size: read.size, rgba: Buffer.from(read.base64, "base64") };
    } finally {
        await browser.close();
    }
}

/**
 * Writes pixels as an RGB PNG, without loss.
 *
 * @param {{ size: number, rgba: Buffer }} pixels A square image.
 * @returns {Buffer} The file.
 */
function toPng({ size, rgba }) {
    const rows = Buffer.alloc(size * (1 + size * 3));
    for (let y = 0; y < size; y++) {
        const row = y * (1 + size * 3);
        rows[row] = 1; // "Sub" filter: each byte minus the one of the pixel before.
        for (let x = 0; x < size; x++) {
            for (let c = 0; c < 3; c++) {
                const here = rgba[(y * size + x) * 4 + c] ?? 0;
                const before = x > 0 ? (rgba[(y * size + x - 1) * 4 + c] ?? 0) : 0;
                rows[row + 1 + x * 3 + c] = (here - before) & 255;
            }
        }
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(size, 0);
    header.writeUInt32BE(size, 4);
    header.set([8, 2, 0, 0, 0], 8); // 8-bit, truecolour, no interlace
    /**
     * @param {string} type Chunk type.
     * @param {Buffer} data Chunk data.
     */
    const chunk = (type, data) => {
        const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
        const length = Buffer.alloc(4);
        length.writeUInt32BE(data.length);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(body));
        return Buffer.concat([length, body, crc]);
    };
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk("IHDR", header),
        chunk("IDAT", deflateSync(rows, { level: 9 })),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

async function main() {
    const route = JSON.parse(
        fs.readFileSync(path.join(ROUTING, "fixtures", "valhalla-hike-t3.json"), "utf8")
    );
    const line = decodePolyline(route.trip.legs[0].shape);
    const answer = await get(HEIGHTS, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ shape: line.map(([lon, lat]) => ({ lon, lat })) }),
    });
    const { height } = /** @type {{ height: number[] }} */ (await answer.json());

    fs.mkdirSync(OUT, { recursive: true });
    const vertices = line.map(([lon, lat], i) => [lon, lat, height[i]]);
    fs.writeFileSync(
        path.join(OUT, "flegere-lac-blanc.json"),
        `[\n${vertices.map((v) => `    ${JSON.stringify(v).replaceAll(",", ", ")}`).join(",\n")}\n]\n`
    );
    const png = Buffer.from(await (await get(PNG_TILES)).arrayBuffer());
    fs.writeFileSync(path.join(OUT, "terrarium-256.png"), png);
    const webp = Buffer.from(await (await get(WEBP_TILES)).arrayBuffer());
    fs.writeFileSync(
        path.join(OUT, "terrarium-512.png"),
        toPng(await pixelsOf(webp, "image/webp"))
    );
    for (const file of fs.readdirSync(OUT)) {
        console.log(`${file} — ${fs.statSync(path.join(OUT, file)).size} bytes`);
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
