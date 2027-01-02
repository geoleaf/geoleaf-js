/**
 * @file bench-exposure.guard.test.ts
 * @description Guard test — the benches publish no port beyond the workstation, and run images
 * nobody can change under them.
 *
 * A published port without an address listens on every interface, and Docker opens it past the
 * host's firewall; a tag without a digest is another image the day its publisher moves it.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import YAML from "yaml";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const { PROBE_IMAGES } = createRequire(import.meta.url)(
    path.join(ROOT, "scripts", "lib", "probe-images.cjs")
) as { PROBE_IMAGES: Record<string, string> };

const PINNED = /^[\w./-]+(?::[\w.-]+)?@sha256:[0-9a-f]{64}$/;

interface Compose {
    services: Record<string, { image?: string; ports?: string[] }>;
}
const COMPOSE = fs.readdirSync(ROOT).filter((name) => /^docker-compose.*\.ya?ml$/.test(name));

describe("the benches", () => {
    it("🔴 are read at all", () => expect(COMPOSE.length).toBeGreaterThanOrEqual(2));

    it.each(COMPOSE)("🔴 %s pins every image and publishes on the loopback alone", (name) => {
        const { services } = YAML.parse(fs.readFileSync(path.join(ROOT, name), "utf8")) as Compose;
        const all = Object.entries(services);
        expect(all.length).toBeGreaterThan(0);
        for (const [service, { image, ports = [] }] of all) {
            expect(image, service).toMatch(PINNED);
            for (const port of ports) expect(port, service).toMatch(/^127\.0\.0\.1:/);
        }
    });

    it("🔴 the probes of the server recipes pin theirs", () => {
        expect(Object.keys(PROBE_IMAGES).sort()).toEqual(["apache", "nginx"]);
        for (const image of Object.values(PROBE_IMAGES)) expect(image).toMatch(PINNED);
    });

    it("🔴 the server of the browser suite names the loopback", () => {
        const text = fs.readFileSync(path.join(ROOT, "scripts", "e2e-serve-variant.cjs"), "utf8");
        expect(text).toMatch(/\.listen\(Number\(port\), "127\.0\.0\.1"\)/);
    });
});
