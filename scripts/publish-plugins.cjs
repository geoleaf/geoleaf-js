#!/usr/bin/env node
/**
 * publish-plugins.cjs
 * Publishes plugin workspaces to their configured npm registry.
 * Usage: node scripts/publish-plugins.cjs [--dry-run]
 *
 * 🔏 PROVENANCE — a (re)publication SHOULD go through `.github/workflows/publish.yml`
 * (tag `v*` or workflow_dispatch), NOT this script at a terminal. The workflow carries
 * `id-token: write` and upgrades npm to >= 11.5.1, so trusted publishing AUTO-emits an
 * SLSA provenance attestation with NO flag — measured present on the packages published
 * that way, absent on those published by hand (a version is immutable, so provenance
 * cannot be added retroactively). Do NOT set `publishConfig.provenance: true` nor add
 * `--provenance` here: outside CI, `npm publish` then fails on "Provenance generation
 * not supported", breaking the manual EOTP fallback documented below. The provenance of
 * the hand-published packages resolves on their next real bump via the workflow.
 * Verify: `npm view <pkg> --json | jq .dist.attestations`.
 */
"use strict";

const { execFileSync } = require("child_process");
const registry = require("./lib/packages.cjs");
const { alreadyPublished } = require("./lib/npm-registry.cjs");
const { publishTarget } = require("./lib/publish-target.cjs");

// Identified by npm NAME, not by workspace path. A name is the stable
// identity of a package: ARCHI S10 moves these directories under `packages/plugins/`
// and `npm publish --workspace=<name>` keeps working, where a path would not.
//
// ⚠️ This list is a POLICY, deliberately narrower than `registry.publishable()`
// (14 packages — measured on 2026-08-09: 17 workspaces minus the 3 `private` ones,
// namely `@geoleaf/app`, `@geoleaf/build-config` and `@geoleaf/host-runtime`. The
// "15" written here until then never matched anything measurable; it re-derives in
// one line:
// `node -e "console.log(require('./scripts/lib/packages.cjs').publishable().length)"`).
// Publishing is externally visible and hard to walk back, so widening it is a decision to
// take explicitly — never a side effect of a package ceasing to be private. Note the
// divergence: the comment below says every plugin is MIT on npmjs, yet only these two are
// pushed by this script.
//
// 🛑 Decision of 2026-08-09, written here so it is not indistinguishable from an
// oversight. The ask was to "derive the policy from `packages.cjs`": that is EXACTLY
// the side effect the paragraph above forbids, and replacing this literal with a
// function call would widen the publication surface from 2 to 14 packages with no
// line carrying the decision. **The list stays hand-written.** The widening to 14 was
// planned, as an assumed publication decision — not a refactoring side effect.
//
// ✅ **WIDENING EXECUTED on 2026-08-11 — Mattieu's decision.** The list goes from 2 to
// **12**, and it stays **hand-written**, name by name: the shape the paragraph above
// demands, and substituting `publishable().filter(…)` would have made the publication
// surface depend on a `private: true` someone removes elsewhere.
//
// ⚠️ **12 and not 14**: this script only publishes the PLUGINS. `@geoleaf/core` and
// `@geoleaf/field-renderer` publish separately and FIRST — the 12 declare the core at
// `^3.0.0`, and `editor` additionally declares `field-renderer`. Publishing them here
// would send them off before their dependencies.
//
// 📌 **The order among the 12 is indifferent, and that is measured**: no plugin
// depends on another plugin (0 inter-plugin edges as of 2026-08-11). The alphabetical
// order is thus not a publication order, it is a reading convenience.
//
// What IS derived from `packages.cjs`, however, is the coherence CHECK below: a name
// of this list that ceased to exist must make the script THROW, never publish a
// shorter list in silence.
// ✅ **SECOND WIDENING, 2026-09-01 — Mattieu's decision, asked for in those words.** The
// list goes from **12 to 15**: `navigation`, `position-share` and `routing` join it. Same
// shape as the first widening, and for the same reason — hand-written, name by name. The
// three were `publishable()` since they were written yet published by nothing, and an audit
// on 2026-08-31 first read that as a defect of the guard. **It was not**: the paragraphs
// above say in full that narrowness is a POLICY and that widening is a decision, never a
// side effect. The guard was doing exactly its job; what was missing was this line.
//
// 📌 The three were ready on their own terms before joining: `v1.0.0`, `@geoleaf/core` at
// `^3.0.0` (satisfied by the registry), `publishConfig.access: public`, `files[]`, MIT
// `LICENSE`. Nothing about them was bumped for this — joining the list is the whole change.
//
// ✅ **THIRD WIDENING, 2026-10-15 — Mattieu's decision.** `isochrone` joins, **15 to 16**,
// and only AFTER its first publication. A package that was never published has no trusted
// publisher on npmjs — one is declared per package, on a package that exists —, so the
// workflow's OIDC `PUT` for it would have died in `E404`. `isochrone@1.0.0` was therefore
// published by hand through `publish-one.cjs` (`dist.attestations: null`), its trusted
// publisher declared next, and only then did it enter this list: its next version goes
// through the workflow, with provenance. A future new plugin follows the same order.
//
// ✅ **FOURTH WIDENING, 2026-12-10 — Mattieu's decision.** `studio` joins, **16 to 17**, in
// the third widening's order: `studio@1.0.0` published by hand through `publish-one.cjs`, its
// trusted publisher declared next. npmjs does not create a package without a version, so no
// trusted publisher can precede the first one. The hand publication needs a terminal: npm
// offers the security-key link only when stdin and stdout are TTYs, and otherwise fails in
// `EOTP` asking for a code a security-key account cannot give (`script -q -c` provides one).
//
// ✅ **FIFTH WIDENING, 2026-12-12 — Mattieu's decision.** `spatial-join` joins, **17 to 18**,
// in the same order: `spatial-join@1.0.0` published by hand through `publish-one.cjs`
// (`dist.attestations: null`), its trusted publisher declared next, and only then this line.
// The workflow published the core and twelve plugins the same day without it: a name on this
// list with no trusted publisher would have died in `E404` mid-run, after the core.
//
// ✅ **SIXTH WIDENING, 2026-12-30 — Mattieu's decision.** `timeline` joins, **19 to 20**, in the
// same order: `timeline@1.0.0` published by hand, its trusted publisher declared next, and only
// then this line. That hand publication skipped `emit-css-type-stubs.cjs`, and the tarball went
// out without the declaration of its stylesheet: run it before `publish-one.cjs`.
//
// ✅ **SEVENTH WIDENING, 2027-01-01 — Mattieu's decision.** `guided-tour` joins, **20 to 21**.
// Its 1.0.0 goes by hand like the others, BEFORE the workflow runs: this script then skips it,
// already on the registry, and serves its next version. Run in the other order, its `PUT` dies
// in `E404` and the MCP, which depends on it, stays behind.
const PUBLISHED_PLUGINS = [
    "@geoleaf-plugins/cog",
    "@geoleaf-plugins/connector",
    "@geoleaf-plugins/editor",
    "@geoleaf-plugins/elevation-profile",
    "@geoleaf-plugins/file-import",
    "@geoleaf-plugins/flatgeobuf",
    "@geoleaf-plugins/geocoding",
    "@geoleaf-plugins/guided-tour",
    "@geoleaf-plugins/isochrone",
    "@geoleaf-plugins/measure",
    "@geoleaf-plugins/navigation",
    "@geoleaf-plugins/offline-ui",
    "@geoleaf-plugins/position-share",
    "@geoleaf-plugins/print",
    "@geoleaf-plugins/realtime-layer",
    "@geoleaf-plugins/routing",
    "@geoleaf-plugins/spatial-join",
    "@geoleaf-plugins/studio",
    "@geoleaf-plugins/table",
    "@geoleaf-plugins/timeline",
    "@geoleaf-plugins/websocket",
];
const dryRun = process.argv.includes("--dry-run");

// Fail loudly if a name drifts, rather than publishing a shorter list in silence.
for (const name of PUBLISHED_PLUGINS) {
    const pkg = registry.byName(name);
    if (!pkg) {
        throw new Error(
            `publish-plugins: "${name}" is not a workspace package. Known: ${registry
                .all()
                .map((p) => p.name)
                .join(", ")}`
        );
    }
    if (pkg.private) {
        throw new Error(
            `publish-plugins: "${name}" is private:true — npm would refuse to publish it.`
        );
    }
}

/**
 * Is this package's version ALREADY on the registry?
 *
 * 🛑 **The widening from 2 to 12 is what makes this check necessary, not caution on
 * principle.** At two packages, a failure on the second is retaken by hand without a
 * thought. At twelve, a failure on the seventh leaves **six packages published** and
 * five not — and a simple re-run then died with
 * `403 You cannot publish over the previously published versions` on the first of the
 * six, never reaching the five left to do. The script became non-replayable at the
 * worst moment: in the middle of an irreversible operation.
 *
 * Here, a package already published at this version is **skipped while saying so**,
 * and the run continues.
 *
 * ⚠️ Do NOT mistake it for a green: skipping is not publishing. The final tally
 * separates the two, otherwise "12/12" would read as twelve publications when there
 * may have been only five.
 *
 * ✅ **The body now lives in `lib/npm-registry.cjs`** (2026-08-15), because a SECOND
 * caller was needed: the `@geoleaf/core` and `@geoleaf/field-renderer` steps of
 * `publish.yml` were bare `npm publish` calls and died in `E403` on an
 * already-published version — the workflow thus never reached the 12 plugins below.
 * Copying this body would have let two definitions of "already published" diverge, in
 * an irreversible move.
 */

let published = 0;
let skipped = 0;
const failed = [];

for (const workspace of PUBLISHED_PLUGINS) {
    // 🛑 `.manifest.version`, and it is a FIX — this line read `.version`, which
    // `byName()` does not expose: it returned `undefined`, `npm view <name>@undefined`
    // failed, and `alreadyPublished()` thus ALWAYS concluded "not published".
    //
    // ⚠️ Consequence, measured on 2026-08-15: the replayability the twenty comment
    // lines above document **never worked**. A resume after partial failure would
    // have skipped nothing and died in `E403` on the first already-published package
    // — precisely the scenario this check exists to avoid. The guard had never been
    // seen biting, and it did not bite.
    const version = registry.byName(workspace).manifest.version;
    // 🛑 Applies to the DRY RUN TOO — see the twin comment in `publish-one.cjs`. The
    // `!dryRun` that used to stand here made the rehearsal red on a package at parity
    // with the registry (`npm publish --dry-run` still gets `E403`), while the real
    // publication would have skipped it. Run 34173334174 died exactly there.
    if (alreadyPublished(workspace, version)) {
        console.log(
            `\n↷ ${workspace}@${version} — DÉJÀ au registre, sauté` +
                `${dryRun ? " (répétition à blanc)" : " (reprise de run)"}.`
        );
        skipped++;
        continue;
    }
    console.log(`\n→ Publishing ${workspace}${dryRun ? " (dry-run)" : ""}…`);
    // --access public is explicit rather than inherited from publishConfig: every
    // plugin is MIT on npmjs since the all-MIT switch (04/07/2026), and a scoped
    // package defaults to restricted when the flag is absent.
    //
    // 🔗 `--ignore-scripts` — the measured motive is written ONCE, beside the same
    // flag in `publish-one.cjs`. Read it before removing this: the build becomes the
    // caller's responsibility, and the tarball's content depends on it.
    try {
        // The workspace, or the tarball a previous job packed when `GEOLEAF_TARBALLS` names
        // their directory. A refused tarball throws here and counts as a failed package.
        const args = ["publish", ...publishTarget(workspace, version), "--access", "public"];
        args.push("--ignore-scripts", ...(dryRun ? ["--dry-run"] : []));
        execFileSync("npm", args, { stdio: "inherit" });
        console.log(`✓ ${workspace} published.`);
        published++;
    } catch (err) {
        // 🛑 Recorded, NOT fatal. Until 19/10/2026 this branch exited on the spot: on 18/10 the
        // registry refused `isochrone` (a stale trusted-publisher link) and `measure`, next in
        // alphabetical order, was never attempted. The order among plugins is indifferent
        // (measured above), so one refusal has no reason to hold back the others. The run
        // still exits 1 below, naming every failure — a partial wave is never a green.
        console.error(`✗ Failed to publish ${workspace}:`, err.message);
        failed.push(workspace);
    }
}

// ⚠️ The tally SEPARATES published and skipped, deliberately: "12/12" on a resumed
// run would suggest twelve publications where there may have been only five.
console.log(
    `\n${dryRun ? "[dry-run] " : ""}${published} publié(s), ${skipped} déjà au registre ` +
        `(sauté), ${failed.length} échec(s), sur ${PUBLISHED_PLUGINS.length} plugin(s).`
);

if (failed.length > 0) {
    console.error(`\n✗ ${failed.length} échec(s) : ${failed.join(", ")}.`);
    console.error(
        `  Le script est REJOUABLE : les paquets déjà au registre seront sautés.\n` +
            `  ⚠️ Si l'échec est \`EOTP\`, npm exige une confirmation 2FA. LE REMÈDE EST UNE\n` +
            `     VARIABLE, PAS UN CODE — relancer avec un navigateur nommé :\n` +
            `         BROWSER=wslview node scripts/publish-plugins.cjs\n` +
            `     npm ouvre alors un onglet de confirmation PAR PAQUET, on clique, il continue.\n` +
            `     \`BROWSER=echo\` marche aussi : npm imprime l'URL et attend, on la colle à la main.\n` +
            `     Sans variable, npm meurt sur « Set the BROWSER environment variable » — un\n` +
            `     message qui ne nomme ni EOTP ni 2FA, d'où la confusion.\n` +
            `     🛑 CE MESSAGE A ENVOYÉ CHERCHER UN AUTHENTICATOR JUSQU'AU 01/09/2026, et c'est\n` +
            `     sa TROISIÈME version fausse sur ce même sujet. Il disait « npm hérite du tty et\n` +
            `     pose la question — un code par paquet » : npm ne pose pas cette question, il\n` +
            `     propose un flux WEB. Mesuré ce jour-là, depuis un vrai terminal, en publiant 5\n` +
            `     paquets sans taper un seul code. La version d'avant le 12/08 disait l'inverse\n` +
            `     symétrique (« sans tty, ne peut pas y répondre »).\n` +
            `     📌 Ce qui RESTE vrai des versions précédentes : aucun type de jeton ne lève\n` +
            `     l'exigence de 2FA, et \`auth-only\` n'y change rien. Ce qui était faux, c'est la\n` +
            `     FORME que prend cette exigence.`
    );
    process.exit(1);
}
