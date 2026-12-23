#!/usr/bin/env node
"use strict";
/**
 * Packs every publishable package into a directory, with an index of what was packed.
 *
 * The release workflow builds in one job and publishes in another, so that the job
 * holding the right to sign a publication runs no install and no build. This script is
 * the hand-over: it writes one tarball per public package and a `manifest.json` giving,
 * for each npm name, the file, the version and the digest of its bytes. The publish
 * scripts refuse a tarball this index does not vouch for (`lib/publish-target.cjs`).
 *
 * 🛑 The build is the caller's responsibility, as for `publish-one.cjs`: `--ignore-scripts`
 * keeps the core's `prepack`-time purge from undoing the step that decides the tarballs'
 * content. Run it after the build and the CSS type stubs, never before.
 *
 * Usage: node scripts/pack-publishable.cjs <directory>
 */

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const registry = require("./lib/packages.cjs");
const { MANIFEST, digestOf } = require("./lib/publish-target.cjs");

function main() {
    const target = process.argv[2];
    if (!target || target.startsWith("--")) {
        console.error("✗ usage : node scripts/pack-publishable.cjs <répertoire>");
        process.exit(1);
    }
    const dir = path.resolve(target);
    fs.mkdirSync(dir, { recursive: true });

    /** @type {Record<string, { file: string, version: string, integrity: string }>} */
    const manifest = {};
    for (const pkg of registry.all().filter((p) => !p.private)) {
        const out = execFileSync(
            "npm",
            [
                "pack",
                `--workspace=${pkg.name}`,
                "--ignore-scripts",
                "--json",
                "--pack-destination",
                dir,
            ],
            { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
        );
        /** @type {{ filename: string, version: string }[]} */
        const packed = JSON.parse(out);
        const entry = packed[0];
        if (!entry) throw new Error(`pack-publishable: npm n'a rien rendu pour ${pkg.name}`);
        const file = path.basename(entry.filename);
        manifest[pkg.name] = {
            file,
            version: entry.version,
            integrity: digestOf(path.join(dir, file)),
        };
        console.info(`✓ ${pkg.name}@${entry.version} → ${file}`);
    }
    fs.writeFileSync(path.join(dir, MANIFEST), `${JSON.stringify(manifest, null, 4)}\n`, "utf8");
    console.info(`\n${Object.keys(manifest).length} tarball(s) et ${MANIFEST} dans ${dir}`);
}

main();
