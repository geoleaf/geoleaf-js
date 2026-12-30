/**
 * Shared side-effect module — ensure `--import tsx` in NODE_OPTIONS.
 *
 * Vitest 4 rewrote its pools (no tinypool), and at the time this module was written
 * it did not reliably load tsx via per-project `poolOptions.forks.execArgv` for
 * forked workers. Setting NODE_OPTIONS at config-load time propagates tsx to every
 * worker regardless of how the config is invoked (root `projects` run OR a
 * standalone `--config package/vitest.config.ts` run).
 *
 * ⚠️ The rest of that original rationale did NOT survive measurement — see the
 * "Measured 24/07/2026" section below before reasoning from it. In particular the
 * `ERR_MODULE_NOT_FOUND` on the `.js` → `.ts` convention it used to claim is not
 * what happens: Vite's `resolveJsToTs` plugin handles that case.
 *
 * ## Why this file is .mjs and not .ts
 *
 * A robustness choice, NOT a hard constraint. The claim it replaces ("Vite
 * externalises bare specifiers, so a `.ts` here throws ERR_UNKNOWN_FILE_EXTENSION")
 * was tested and is FALSE in this setup: a `.ts` module under build-config,
 * imported by npm specifier from a `vitest.config.ts`, loads fine — including with
 * NODE_OPTIONS explicitly cleared. Vitest transpiles the config graph with its own
 * esbuild-based loader.
 *
 * `.mjs` is kept anyway, for reasons that do not depend on that behaviour:
 *
 *  - This module's entire purpose is to install the loader that would be needed to
 *    read it. Depending on a transpiler to load the thing that installs the
 *    transpiler is a circularity worth refusing on principle, even where it
 *    currently happens to work.
 *  - Vitest's config-loading behaviour is an implementation detail, not a contract;
 *    it already changed between v3 and v4 (this module exists because of one such
 *    change).
 *  - Plain `.mjs` also loads from a non-Vite context — a bare node script, a gate —
 *    with no toolchain at all.
 *
 * Keep new files here `.mjs` and type them in JSDoc. If that ever becomes costly,
 * revisit it as a decision, not as an inherited prohibition.
 *
 * ## Ordering
 *
 * `base.mjs` imports this module, and so does each leaf config (core, addpoi,
 * storage, `_plugin-template`, `vitest.bundle.config.ts`) — belt and braces. A
 * static ESM import is fully evaluated before the importing module's body runs,
 * so the side effect lands before Vitest spawns anything either way.
 *
 * ## Measured 24/07/2026 — what actually depends on tsx
 *
 * The question was whether build-config can stop loading tsx, on the premise that it
 * exists to serve `require()` calls on `.ts` files and that the S5 conversion
 * removed the last of them. Both halves of that premise are wrong, and so was
 * the reason stated above this block. Measured by neutralising each channel and
 * running the full core suite (420 files, 8475 tests):
 *
 *   • **NODE_OPTIONS alone neutralised → 420/420 files pass.** This module's own
 *     side effect is currently INERT: `poolOptions.forks.execArgv` carries tsx on
 *     its own in the Vitest version in use. It is kept as the belt to that
 *     braces — the v3→v4 change that created this module is exactly the kind of
 *     thing that recurs — but it is not what holds the suite up today.
 *   • **Both channels neutralised → 6 files / 48 tests FAIL.** So tsx is still
 *     required. The answer was "no, it cannot be removed".
 *   • **The failure is not `ERR_MODULE_NOT_FOUND` on the `.js` → `.ts`
 *     convention** described above — Vite's `resolveJsToTs` plugin covers that.
 *     It is `ReferenceError: module is not defined in ES module scope`, thrown by
 *     CJS `.js` files living in a `"type": "module"` package, which only tsx's
 *     transpilation accepts.
 *
 * ⚠️ The CommonJS files that verdict was measured against are gone: the last test helpers of
 * the core are TypeScript modules. It has NOT been re-measured since, so do not read this note
 * as saying tsx can go: the question is open, and the measurement is cheap.
 *
 * ## Measured 15/08/2026 — why the specifier is RESOLVED and no longer bare
 *
 * This file used to inject the bare `--import tsx`. Node resolves a bare specifier
 * given to `--import` relative to the process CWD, NOT relative to this file — so
 * which copy of tsx got loaded depended on where npm had happened to place it:
 *
 *   • turbo swarm     → CWD = the package dir → walks up, lands on the ROOT copy
 *   • `npx vitest run`→ CWD = repo root       → the ROOT copy
 *   • core standalone → CWD = packages/core   → core's own nested copy
 *
 * And the root copy was there by accident: nothing declared tsx at the root, it was
 * installed only as an OPTIONAL PEER of vite. npm 10 keeps such an entry, npm 11
 * recalculates it away — and `publish.yml` is the one workflow that runs npm >= 11
 * (trusted publishing). Measured: every suite but core's died on
 * "Cannot find package 'tsx'". No gate could see it, because both `ci.yml` and
 * `ci:local` run under the npm bundled with Node 22 (10.9.x).
 *
 * The fix is not to re-declare tsx somewhere hoisting happens to favour: it is to
 * stop depending on hoisting at all. `import.meta.resolve` resolves from THIS
 * module, inside the package that declares tsx (`@geoleaf/build-config`), and
 * yields an absolute file URL. Where npm puts tsx no longer matters, and a path
 * containing spaces survives (a file URL percent-encodes them; a bare path in
 * NODE_OPTIONS would not).
 */

/** Absolute `file://` URL of tsx's ESM loader — its `"."` export, `dist/loader.mjs`. */
const TSX_LOADER = import.meta.resolve("tsx");

// Accepts BOTH forms: a parent process may have exported the historical bare
// `--import tsx` before spawning us. Re-registering the loader is wasteful and the
// duplicate hook has bitten before, so either form counts as "already installed".
const ALREADY_INSTALLED = /--import[=\s]+(?:tsx(?=$|[\s"'])|\S*[/\\]tsx[/\\])/;

if (!ALREADY_INSTALLED.test(process.env.NODE_OPTIONS ?? "")) {
    process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS || "", `--import ${TSX_LOADER}`]
        .filter(Boolean)
        .join(" ");
}
