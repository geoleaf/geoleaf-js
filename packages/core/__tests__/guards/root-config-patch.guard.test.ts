/**
 * Guard — the deploy leaves a REMOTE profiles base alone, and everything derived from local
 * profiles with it.
 *
 * ## The defect this closes
 *
 * `build-deploy.cjs` wrote `profilesBasePath: "./profiles"` into every deliverable's root
 * configuration, whatever the source said. An application configured to read its profiles from
 * another server (`"https://…"`) therefore shipped pointing at the local copies, silently. And
 * restoring the base by hand was not enough: the cache token measured the LOCAL folders — it
 * never changed when the remote profile did — and the switcher listed LOCAL profiles.
 *
 * ## Why HERE
 *
 * Same split as `profile-fingerprint.guard.test.ts`: the write into a shipped variant needs a
 * `deploy/` on disk; the decision is a pure function, provable without any build having run.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, vi } from "vitest";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const { patchRootConfig } = require(path.join(ROOT, "scripts", "lib", "root-config-patch.cjs"));

const HARVEST = [{ id: "tourism", displayLabel: "Tourisme" }];

describe("root-config-patch — the deployed root configuration", () => {
    it("derives base, list and token for local profiles (the flat deploy layout)", () => {
        const cfg = { data: { activeProfile: "tourism", profilesBasePath: "../profiles" } };
        const fingerprint = vi.fn(() => "abc123");
        const out = patchRootConfig(cfg, { availableProfiles: HARVEST, fingerprint });
        expect(out).toEqual({ remote: false });
        expect(cfg.data).toMatchObject({
            profilesBasePath: "./profiles",
            availableProfiles: HARVEST,
            profileVersion: "abc123",
        });
    });

    it("keeps an absolute base, and derives nothing from the local profiles", () => {
        const cfg = {
            data: {
                activeProfile: "amerique",
                profilesBasePath: "https://profils.example.org/geoleaf/",
                availableProfiles: [{ id: "amerique", displayLabel: "Amérique" }],
                profileVersion: "rev-42",
            },
        };
        const fingerprint = vi.fn(() => "local");
        const out = patchRootConfig(cfg, { availableProfiles: HARVEST, fingerprint });
        expect(out).toEqual({ remote: true });
        expect(cfg.data).toEqual({
            activeProfile: "amerique",
            profilesBasePath: "https://profils.example.org/geoleaf/",
            availableProfiles: [{ id: "amerique", displayLabel: "Amérique" }],
            profileVersion: "rev-42",
        });
        // The local folders are not even hashed: their fingerprint would say nothing of the remote.
        expect(fingerprint).not.toHaveBeenCalled();
    });

    it("leaves the token and the list ABSENT for a remote base that states neither", () => {
        const cfg: { data: Record<string, unknown> } = {
            data: { profilesBasePath: "https://profils.example.org/geoleaf" },
        };
        patchRootConfig(cfg, { availableProfiles: HARVEST, fingerprint: () => "local" });
        expect("profileVersion" in cfg.data).toBe(false);
        expect("availableProfiles" in cfg.data).toBe(false);
    });
});
