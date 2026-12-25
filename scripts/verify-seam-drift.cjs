#!/usr/bin/env node
/**
 * Guards the DELIBERATE seams — files intentionally copied across the plugin↔core
 * boundary rather than shared through an import (PLUGINS S9).
 *
 * ## Why a gate for a copy
 *
 * A handful of helpers are duplicated on purpose. `pill-search.ts` lives in both the
 * core and `plugin-geocoding` because a plugin must not import core sources (INV-NS,
 * gated by `verify-plugin-core-boundary.cjs`); `storage-contract.ts` and
 * `field-renderer/sanitize.ts` are the same kind of documented seam. They are meant to
 * stay close, but may legitimately diverge in spots (geocoding's `_createIcon` is a
 * local re-implementation of a core helper).
 *
 * The failure mode this exists to prevent is the one PLUGINS S1 found the hard way:
 * `coreConfigGet` drifted from its nine live copies precisely because it was dead and
 * nothing ever confronted it with them. A copy that no one re-reads drifts in silence.
 *
 * ## What it asserts — and what it deliberately does NOT
 *
 * It does NOT assert the two copies are equal (they aren't, and can't be). It pins a
 * normalized hash of EACH side and fails when either changes. A red gate is not "these
 * files must match" — it is "you edited one half of a seam; go look at the other half,
 * decide whether it needs the same change, then re-pin." The re-confrontation is the
 * whole point.
 *
 * Normalization strips comments and collapses whitespace, so re-wording a comment or
 * reformatting never trips it — only a change to the code does.
 *
 * ## Re-pinning
 *
 * After a deliberate, reconciled change, refresh the pinned hashes:
 *
 *     SEAM_PIN=1 node scripts/verify-seam-drift.cjs
 *
 * paste the printed `hash` values into SEAMS below, and commit them alongside the
 * code change so the pin and the code move together.
 *
 * Paths resolve through the workspace registry (`requireByDirName` THROWS if a package
 * moves) so a relocation fails loudly instead of scanning nothing and passing green —
 * the blindness class `probe-gate-visibility.cjs` watches for.
 *
 * Usage: node scripts/verify-seam-drift.cjs (from repo root)
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const registry = require("./lib/packages.cjs");
const ROOT = registry.ROOT;

/**
 * The registered seams. Each `files` entry is one side of a deliberate copy, pinned
 * by its normalized hash. `pkg` is a directory basename resolved via the workspace
 * registry; `rel` is the path within that package.
 */
const SEAMS = [
    {
        label: "pill-search (core ↔ geocoding)",
        why: "INV-NS: geocoding must not import core sources — see ADR-11 / CDC_technique seam register.",
        files: [
            {
                pkg: "core",
                // Re-pin after the security-directory move. This seam reddened on a move
                // that did not TARGET it: `pill-search.ts` is one of `dom-security.ts`'s
                // importers, and its import path changed. Measured normalized diff = ONE
                // string, the import line
                // (`../../utils/general/dom-security.js` → `../security/dom-security.js`).
                // The twin copy received nothing, and that is correct: geocoding does not
                // import `dom-security` — it INLINES its own equivalent of `createSVGIcon`
                // (`geocoding/src/ui/pill-search.ts`), which is precisely INV-NS's
                // reason to exist. There was thus no change to propagate, only a hash to
                // re-take. Targeted re-pin, not a global `SEAM_PIN=1` — the latter would
                // also have absorbed a real drift elsewhere without showing it.
                rel: "src/kernel/ui/pill-search.ts",
                // Re-pinned 05/12/2026 with its twin: both `_createIcon` mark the icon
                // `aria-hidden` — the same two lines on each side, the button carrying the name.
                // Re-pinned 06/12/2026 with its twin: both fields take their `aria-label` as
                // `title` too (RGAA 11.1.3) — the same line on each side, read on the diff.
                // Re-pinned 25/12/2026 with its twin: Escape on an empty field keeps the focus,
                // carried to the geocoding copy after this gate caught it left behind.
                hash: "e250c5e52e9f4fca827a9e2f7b4faffb6de570d7cb37f18e60e95a050355ec83",
            },
            {
                pkg: "geocoding",
                rel: "src/ui/pill-search.ts",
                // Re-pinned 06/12/2026 with its twin (the `title` line, identical).
                // Re-pinned 25/12/2026 with its twin (Escape on an empty field, identical).
                hash: "368906b78cd7c7285d5cd3a5036296f712bc20fa89490dbd8d1c52e5c280ca75",
            },
        ],
    },
    // ── `storage-contract (core ↔ storage)` — seam REMOVED ──────────
    //
    // It recorded a deliberate COPY: the plugin held its own view of the contract, with
    // the justification "the plugin owns its copy of the contract shape".
    //
    // It was not a copy of SHAPE, it was a second INSTANCE. `StorageContract` carries
    // its state in a module-scoped `let`, initialized by the core; a plugin loaded as
    // `<script type="module">` has its own graph and cannot share it. The copy was thus
    // never initialized — `isAvailable()` returned `false` forever and `whenReady()`
    // never resolved, in the published bundle.
    //
    // The plugin now ADAPTS `globalThis.GeoLeaf.Storage`, the core's facade: there are
    // no longer two copies to keep in sync, hence nothing left to pin. A seam that
    // outlived its pair's disappearance would pin a file against itself.
    {
        label: "sanitize (core ↔ field-renderer)",
        why: "field-renderer/sanitize.ts is a documented copy of the core sanitizers.",
        files: [
            {
                pkg: "core",
                rel: "src/kernel/security/sanitizers.ts",
                // Re-pinned when `sanitizeSvgContent` became an allowlist, then when it stopped
                // handing `style` attributes to the parser: the copy carries no SVG code and never
                // calls it, so there was nothing to carry over either time. Re-pinned again when
                // its three parses went through the core's Trusted Types door (`trusted-parse.ts`):
                // the copy parses nothing with `DOMParser`, so again nothing to carry over. Then
                // when a kept link was held to http(s): the copy keeps no link, nothing to carry.
                // Then when its two `catch` logs read the thrown value through `errorMessage`
                // instead of casting it to `Error`: the copy logs nothing, nothing to carry.
                // 24/12/2026 — re-read, then re-pinned: `sanitizeSvgContent` no longer rescans a
                // source that never closes its tags. The copy carries no SVG cleaning: nothing
                // to propagate. Targeted re-pin, this one hash.
                hash: "6f14b9b01c3132ce799688722dc8a2ba58ba229182fdb2779c5e138628d11608",
            },
            {
                pkg: "field-renderer",
                // TARGETED re-pin after the gate saw the drift. The `data:` MIME
                // parser's `url.split(",")[0]` read moves to destructuring-with-default
                // on BOTH sides of the seam; the core counterpart is
                // `kernel/security/validators.ts extractDataUrlMimeType`, fixed
                // identically in the previous batch. The two copies still differ only in
                // their output (one returns `null`, the other throws), which is the
                // documented difference. Re-pinned when the type came to be read on the parsed
                // URL, anchored and case-blind, as `validateUrl` of the core does since.
                rel: "src/sanitize.ts",
                hash: "3b459efae4753a7b2735f996af239015b9f6227fc28932bfadce5bee42e28fc4",
            },
        ],
    },

    // ── The 3 seams added when the shared-fork blind spot was measured ───────────────────
    //
    // ⚠️ They fill a hole that work did NOT create: it pre-existed.
    // `verify-plugin-shared-fork` exempts BOTH sides of a core ↔ host-runtime pair
    // (`CANONICAL_HOME:46` and `PEER_SOURCE:57`), because the core owns those symbols
    // outright — it is not a fork consumer. Result: nothing confronted these pairs, and
    // PSF showed green on them. Measured at the time: the first 2 already predated the
    // work.
    //
    // ⚠️ What was set aside, and why: the `log`, `i18n`, `download` and `map-access`
    // families have NO core twin. Their seams are delegating ACCESSORS
    // (`getGeoLeaf()?.Log?.warn(…)`), not copies — `core/src/utils/log/logger.ts` is
    // 260 L of engine where `log-seam.ts` is 4 L of delegation. Pinning them together
    // would ring at every engine edit without ever having anything to reconcile. The
    // "1 family = 1 seam" target was therefore unreachable, and that is for the best.
    {
        label: "core-utils (core ↔ host-runtime)",
        why:
            "core-utils-seam.ts carries REAL implementations, not accessors: getNestedValue and " +
            "createSVGIcon were measured byte-identical to the core's after normalization " +
            "(2510699d7a / a397088b6f). host-runtime cannot import the core (bundle contract), " +
            "so nothing but this pin re-confronts the two sides when one changes.",
        files: [
            {
                pkg: "core",
                rel: "src/utils/general/object-utils.ts",
                // Re-pinned for a change that has no counterpart on the other side:
                // `setNestedValue` now replaces a `null` link of the path. The seam copies
                // `getNestedValue` only, which is untouched.
                hash: "2a6848d2c86bba0f6c678593cf7331442ec6c89b383f6c0dbaaaf94fb028a99c",
            },
            {
                pkg: "core",
                // Formerly `src/utils/general/dom-security.ts`, moved under
                // `kernel/security/`. The hash changes with the move: its 2 import lines
                // moved (`sanitizeHTML` taken from the `./sanitizers.js` leaf instead of
                // the barrel, to avoid closing the `index.ts → dom-security.ts →
                // index.ts` cycle). `createSVGIcon`, the body this seam exists to
                // re-confront with host-runtime, is UNCHANGED — verified on the diff.
                rel: "src/kernel/security/dom-security.ts",
                // Re-pinned 06/12/2026 with its twin: `createSVGIcon` sets `aria-hidden` and
                // `focusable="false"` on both sides — the same four lines, read on the diff.
                // Re-pinned 24/12/2026 with its twin: the factory is split in three on both
                // sides — `_iconRoot`, `createSVGIcon` (path data, a `null` size left to the
                // stylesheet) and `createShapesIcon` (a list of drawing primitives, any other
                // tag skipped). Same bodies but for the options type's name, read on the diff.
                // Re-pinned 24/12/2026, core side alone: eight entries of the icon table became
                // paths and `getIcon` fills three of them. The copy holds neither the table nor
                // `getIcon`: nothing to carry.
                // 24/12/2026 — re-read, then re-pinned: the core's `createShapesIcon`, a public
                // member, now keeps geometry and paint attributes only. NOT propagated, on
                // purpose: the host's copy is called with shapes written in a plugin's source,
                // never with data, and says so in its TSDoc.
                hash: "93547ba02db6f1cd319187c76b02cb2386ff18ad75b8978b8e390748795958f8",
            },
            {
                pkg: "host-runtime",
                rel: "src/core-utils-seam.ts",
                // Re-pinned 06/12/2026 with its twin (`aria-hidden`, `focusable`, identical).
                // Re-pinned 24/12/2026 with its twin (`_iconRoot`, `createSVGIcon`,
                // `createShapesIcon`: identical).
                hash: "599fe5dba493be62278307d327da738bad13608580792307cc422545086e437b",
            },
        ],
    },
    {
        label: "host-global (core ↔ host-runtime)",
        why:
            "host.ts MIRRORS the core's getGeoLeaf / ensureGeoLeaf / coreConfigGet — its own " +
            "docblock says so. The bodies are structurally identical and already DIVERGENT in " +
            "detail (host adds a `typeof cfg.get === 'function'` guard). coreConfigGet is the " +
            "very function whose drift motivated verify-plugin-shared-fork; this pair had never " +
            "been pinned. " +
            "⚠️ 04/08/2026 — `config-seam.ts` a gagné `coreProfileLayerConfig()`, et " +
            "la copie de host-runtime N'A PAS ÉTÉ SUIVIE, délibérément : le seam n'apparie que " +
            "getGeoLeaf / ensureGeoLeaf / coreConfigGet, et aucun plugin n'a besoin de lire la " +
            "config AUTORÉE d'une couche. La porter côté hôte élargirait GeoLeafHost, ce que " +
            "HOST-03 n'autorise que dans le sens inverse. Le pair a été relu avant d'être " +
            "ré-épinglé. " +
            "⚠️ 04/08/2026 encore — MÊME CAS, même verdict : `coreProfileLayers()` est " +
            "l'extraction de la boucle de `coreProfileLayerConfig()`, que le rapport de " +
            "synchronisation parcourt couche par couche. Elle lit la même source non " +
            "appariée, donc elle ne se mirroite pas davantage. RELU avant ré-épinglage : " +
            "`host.ts` porte toujours exactement getGeoLeaf / ensureGeoLeaf / coreConfigGet, " +
            "et AUCUNE des trois n'a été touchée par 4.8 — seul du code non apparié s'est " +
            "ajouté au fichier. C'est ce que le hachage a vu bouger, pas le seam lui-même. " +
            "⚠️ 07/08/2026 — TROISIÈME fois, et cette fois par SOUSTRACTION : " +
            "`coreProfileLayerConfig()` et `coreProfileLayers()` ont QUITTÉ ce fichier pour " +
            "`kernel/shared/edition-permissions.ts` (graphe de boot), parce que la façade " +
            "`GeoLeaf.Storage` doit lire une permission de couche sans que le chunk hors-ligne " +
            "soit chargé. Elles restent ré-exportées ici sous leurs noms d'origine, " +
            "donc les 6 sites appelants du moteur ne bougent pas. RELU avant ré-épinglage, et " +
            "le verdict est le même dans l'autre sens : `host.ts` n'a AUCUN diff, et " +
            "`coreConfigGet` — la seule des trois appariées qui vive dans ce fichier — est " +
            "inchangée, corps compris. Ce qui a bougé est, une fois de plus, du code NON " +
            "APPARIÉ. Le seam lui-même n'a pas dérivé. " +
            "⚠️ 20/08/2026 — QUATRIÈME fois, et pour la première fois sur un TYPE et non sur du " +
            "code : `GeoLeafHost.registry` gagne `isInitialized?(): boolean`. Sous la traîne " +
            "`[key: string]: unknown` le membre typait `unknown`, donc l'appeler rendait un " +
            "TS2349 — le seam décrivait un membre qu'un plugin pouvait lire et pas utiliser, " +
            "alors que six d'entre eux ont une décision réelle à en tirer (un créneau de barre " +
            "d'outils est honoré avant `boot()` et inerte après). RELU avant ré-épinglage : " +
            "aucune des TROIS fonctions appariées n'est touchée, `git diff` ne rend que ce " +
            "membre et son commentaire. Et le sens est celui que HOST-03 autorise — le core " +
            "déclare déjà `registry?: IModuleRegistry`, qui porte `isInitialized()` ; l'hôte " +
            "était plus ÉTROIT et le devient moins, il ne devient pas plus large. " +
            "⚠️ 17/09/2026 — CINQUIÈME fois, sur un TYPE et par SOUSTRACTION : " +
            "`GeoLeafHost.Security` perd `CSRFToken?: unknown`, parce que le core a supprimé " +
            "son module CSRF (3.4.0) — l'hôte décrivait un membre qui n'existe plus. RELU avant " +
            "ré-épinglage : `git diff` ne rend que cette ligne, aucune des TROIS fonctions " +
            "appariées n'est touchée, et l'hôte devient plus étroit, ce qui laisse HOST-03 " +
            "(tout membre nommé de l'hôte existe côté core) vrai. " +
            "⚠️ 24/09/2026 — SIXIÈME fois, sur des TYPES : `GeoLeafHost.Core` nomme `listMaps()` " +
            "et le paramètre `mapId` de `getMap()`, et deux interfaces neuves décrivent ce qu'un " +
            "plugin appelle sur l'adaptateur (`HostMapAdapter`, dont `declareOwnedStyleIds`, core " +
            "3.10.0) — pour que le seam de carte trouve l'adaptateur qui pilote une carte native " +
            "donnée. RELU avant ré-épinglage : `git diff` ne rend que ces types, aucune des TROIS " +
            "fonctions appariées n'est touchée, et le sens est celui que HOST-03 autorise — le " +
            "core déclare déjà `getMap(mapId?)` et `listMaps()` sur `GeoLeafGlobal.Core`. " +
            "⚠️ 25/09/2026 — SEPTIÈME fois, sur des TYPES : `GeoLeafHost.Layers` nomme `search`, " +
            "`focus`, `mergeFeatures` et `removeFeature` (core 3.10.0) — sous la traîne " +
            "`[key: string]: unknown` ils typaient `unknown`, donc le géocodage ne pouvait pas " +
            "appeler la recherche locale, ni l'éditeur écrire dans le magasin des couches. RELU " +
            "avant ré-épinglage : `git diff` ne rend que ces quatre membres optionnels et leurs " +
            "commentaires, aucune des TROIS fonctions appariées n'est touchée, et HOST-SYNC le " +
            "confirme dans le sens que HOST-03 autorise : les quatre existent sur " +
            "`GeoLeafGlobal.Layers`. " +
            "⚠️ 27/09/2026 — HUITIÈME fois, sur un TYPE : `GeoLeafHost.Layers` nomme " +
            "`hideFeatures` (core 3.12.0) — l'éditeur masque l'entité qu'il édite sans remplacer " +
            "le filtre de la couche, et doit pouvoir l'appeler. RELU avant ré-épinglage : " +
            "`git diff` ne rend que ce membre optionnel et son commentaire, aucune des TROIS " +
            "fonctions appariées n'est touchée, et le membre existe sur `GeoLeafGlobal.Layers` " +
            "(`LayerDataApi`) : l'hôte reste plus étroit que le core, ce que HOST-03 exige. " +
            "⚠️ 19/10/2026 — NEUVIÈME fois, par AJOUT de code non apparié : `config-seam.ts` " +
            "gagne `coreActiveProfileId()` et `belongsToActiveProfile()` (core 3.18.0), lus par le " +
            "moteur pour qu'une écriture en file ne parte que sous son profil. Aucun plugin ne " +
            "route la file : les porter côté hôte élargirait `GeoLeafHost` sans lecteur. RELU " +
            "avant ré-épinglage : `git diff` n'est qu'un ajout en fin de fichier, `coreConfigGet` " +
            "est inchangée, corps compris, et `host.ts` n'a aucun diff. " +
            "⚠️ 09/12/2026 — DIXIÈME fois, sur des TYPES : `GeoLeafHost.GeoJSON` nomme " +
            "`setLayerStyle` et `removeLayer` (core 3.26.0), montés depuis toujours sur la façade " +
            "et retypés localement par le studio faute de déclaration. RELU avant ré-épinglage : " +
            "`git diff` ne rend que ces deux membres optionnels et leurs commentaires, aucune des " +
            "TROIS fonctions appariées n'est touchée, et les deux existent sur " +
            "`GeoLeafGlobal.GeoJSON` : l'hôte reste plus étroit que le core, ce que HOST-03 exige. " +
            "⚠️ 23/12/2026 — ONZIÈME fois, et la PREMIÈRE sur une fonction APPARIÉE : " +
            "`coreConfigGet` rend le repli pour une clé posée à `null` (`== null`, là où " +
            "seul `undefined` le déclenchait) et gagne deux surcharges — `T` avec repli, " +
            "`T | undefined` sans. Une clé `null` d'un profil traversait typée `T`, et " +
            "l'appelant lisait une propriété de `null`. Les DEUX copies portent le même " +
            "changement, relues côte à côte avant ré-épinglage ; la garde " +
            "`typeof cfg.get === 'function'` de l'hôte reste leur seule différence. " +
            "⚠️ 24/12/2026 — DOUZIÈME fois, sur un TYPE : `GeoLeafHost.Sync` nomme `isWriteOriginAllowed` (core 3.33.0), que l'éditeur, le champ image et l'impression lisent avant d'envoyer. RELU avant ré-épinglage : aucune des TROIS fonctions appariées n'est touchée, et le membre existe sur `GeoLeafGlobal.Sync`, ce que HOST-03 exige. " +
            "⚠️ 25/12/2026 — TREIZIÈME fois, par AJOUT de code non apparié : `config-seam.ts` " +
            "gagne `declaredWriteBlock()`, que seul le moteur hors ligne lit. RELU avant " +
            "ré-épinglage : `coreConfigGet` est inchangée depuis la onzième, corps compris.",
        files: [
            {
                pkg: "core",
                rel: "src/utils/general/geoleaf-global.ts",
                hash: "4e09d8c60523edf7cfcb74fc8f7a6b895e9a0b8ee2924c4dc812998fbc753ec9",
            },
            {
                pkg: "core",
                rel: "src/capabilities/offline/config-seam.ts",
                hash: "3ebfd7c328d523fe39106208510d4cc181c44ab828d4075c0462e5601b3dee5a",
            },
            {
                pkg: "host-runtime",
                rel: "src/host.ts",
                // ⚠️ Re-pinned on 2026-08-19, AFTER re-reading the paired copy — fourth
                // time, and the first where the change touches one of the three paired
                // functions. `ensureGeoLeaf` lost one type assertion per branch
                // (`{} as HostCarrier`) that the useless-assertion rule flagged.
                //
                // 🔺 The re-read's verdict is that the core copy ALREADY CARRIES the
                // targeted shape: it asserts once on the whole ternary and leaves the
                // empty literal bare. The two halves therefore CONVERGE instead of
                // diverging — the direction this seam exists to preserve, and there was
                // nothing to carry to the other side. No behaviour changes, on either
                // side.
                // ⚠️ 2026-08-20 — re-pinned for a TYPE member, not for code:
                // `GeoLeafHost.registry` now names `isInitialized?(): boolean`. None of
                // the three paired functions moved (`git diff` renders only that
                // member), and the direction is the one HOST-03 allows — the host was
                // narrower than the core, it now is less so. TARGETED re-pin on this one
                // hash, never a global `SEAM_PIN=1`.
                // ⚠️ 2026-09-17 — re-pinned for a REMOVED type member: `Security.CSRFToken`,
                // whose module the core deleted. `git diff` renders that one line; the three
                // paired functions did not move. Targeted re-pin again.
                // ⚠️ 2026-09-24 — re-pinned for TYPES again: `Core.listMaps()`, `getMap(mapId)`
                // and the adapter shape a plugin calls (`HostMapAdapter`). The three paired
                // functions did not move. Targeted re-pin, this one hash.
                // ⚠️ 2026-10-06 — re-pinned for a REMOVED type member: `GeoJSON.addData`,
                // which the core had withdrawn from its own declaration on 09/08/2026 because
                // the façade never carried it, and which this copy still named. `git diff`
                // renders that one line; the three paired functions did not move. Same day,
                // same re-pin: `Utils.validateUrl` declared a `boolean` where the core returns
                // the resolved URL or `null` — the compiler's comparison of the two contracts
                // found it, no plugin read the wrong type.
                // ⚠️ 2026-10-10 — re-pinned for a TYPE member: `HostMapAdapter` names
                // `setLayerZIndex?(id, zIndex): boolean`, which the core's `IMapAdapter` gains
                // in 3.15.0. Under the `[key: string]: unknown` tail the member typed
                // `unknown`: a plugin could read it and not call it, nor trust its boolean.
                // `git diff` renders that member and its comment only; the three paired
                // functions did not move, and the host stays narrower than the core.
                // Targeted re-pin, this one hash.
                // ⚠️ 2026-10-18 — re-pinned for TYPE members: `HostMapAdapter` names
                // `enterExclusiveMode?(cursor?)`, `exitExclusiveMode?()` and `isExclusiveMode?()`,
                // which the core's `IMapAdapter` gains in 3.17.0 so a plugin stops writing the
                // exclusive-mode flag on the engine map. `git diff` renders those three members
                // and their comments only (10 lines added); the three paired functions did not
                // move, and the host stays narrower than the core. Targeted re-pin, this one hash.
                hash: "498bf84d3c89e92e6db22879e07f7667fc342ec5e664cbb5c41a17a15b9c387f",
            },
        ],
    },
];

/**
 * Derived floor on the seam register — the gate's own anti-blindness guard.
 *
 * ⚠️ The success line prints `SEAMS.length` and NOTHING about files. A seam losing one of
 * its `files[]` entries was therefore completely silent, and the historical proof is in
 * this very file: the `storage-contract` seam was REMOVED and the counter simply
 * went from 4 to 3 without a word. That is the class `probe-gate-visibility.cjs` exists to
 * catch, and this gate claimed its protection in its own docblock without ever having it.
 *
 * The floor is DERIVED from the register as it stood when it was laid — never a number
 * typed into a comment. `probe-gate-visibility.cjs` reproaches itself for exactly that
 * mistake ('DERIVED count. It was written "4/4" hardcoded, and lied').
 *
 * Raising it is a deliberate act: add seams first, then raise. LOWERING it means a pair
 * genuinely stopped existing — say so in a comment, as the `storage-contract` block does.
 */
// LOWERED from 6/15 to 5/13, with the reason written as this block demands: the
// `poi-to-feature (core ↔ addpoi)` pair CEASED TO EXIST, its second file
// (`addpoi/src/utils/core-utils.ts`) having left with the merged package.
// ⚠️ The CORE half SURVIVES: `poi-to-feature.ts` is mounted on `GeoLeaf.Utils`, covered
// by 10 tests and called by `e2e/18-security.spec.ts` on `deploy-full` — the variant
// that never had addpoi. The seam disappears, not the function.
//
// LOWERED again, from 5/13 to 4/10: the `dom-primitives (host-runtime ↔ field-renderer)`
// pair CEASED TO EXIST. field-renderer kept its own `_el` and `applyCssText` because it did
// not depend on host-runtime; it has bundled it since 06/08/2026, so the two bodies became
// local wrappers delegating to `createEl` / `applyStyleText`. There is one copy left, and
// nothing to hold equal. ⚠️ The NAMES survive on the field-renderer side — `_el` is a public
// export of the library — with written signatures: only a type could drift now, and `tsc`
// compiles the wrapper against the function it calls.
const FLOOR = { seams: 4, files: 10 };

/**
 * Strip comments and collapse whitespace so cosmetic edits do not trip the gate.
 * Line comments preceded by `:` are preserved to leave `http://`-style URLs intact.
 * Applied identically when pinning and when checking, so any imperfection is at least
 * deterministic.
 *
 * @param {string} src
 * @returns {string}
 */
function normalize(src) {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, "") // block comments (incl. the /*! banner */)
        .replace(/(^|[^:])\/\/[^\n]*/g, "$1") // line comments, but not URL "://"
        .replace(/\s+/g, " ")
        .trim();
}

/** @param {string} s @returns {string} */
function sha256(s) {
    return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}

/**
 * Resolve a seam file to its absolute path, failing loudly if the package moved or
 * the file is gone.
 * @param {{pkg: string, rel: string}} file
 * @returns {string}
 */
function resolveFile(file) {
    const abs = path.join(registry.requireByDirName(file.pkg).absDir, file.rel);
    if (!fs.existsSync(abs)) {
        throw new Error(
            `verify-seam-drift: seam file not found — ${path.relative(ROOT, abs)}. ` +
                `A registered seam vanished; update SEAMS or restore the file.`
        );
    }
    return abs;
}

const pinMode = process.env.SEAM_PIN === "1";
let failed = false;

// ── Registry floor, BEFORE any file read ──────────────────────────────────────────────
// Checked even in pin mode: a registry that has shrunk must not be re-pinnable
// silently. It is the only MUTE failure this gate had — everything else throws.
const fileCount = SEAMS.reduce((n, s) => n + s.files.length, 0);
if (SEAMS.length < FLOOR.seams || fileCount < FLOOR.files) {
    console.error(
        `\n❌ [seam-drift] le registre a RÉTRÉCI : ${SEAMS.length} seams / ${fileCount} fichiers, ` +
            `plancher ${FLOOR.seams} / ${FLOOR.files}.`
    );
    console.error(
        `   Retirer un seam, ou un fichier de son \`files[]\`, réduit la couverture SANS ` +
            `qu'aucune ligne ne rougisse : le message de succès ne compte que les seams.\n` +
            `   Si une paire a réellement cessé d'exister, baissez FLOOR en le DISANT — comme le ` +
            `bloc \`storage-contract\` le fait pour son retrait.`
    );
    process.exit(1);
}

if (pinMode) {
    console.log("# SEAM_PIN — computed normalized hashes (paste into SEAMS):\n");
}

for (const seam of SEAMS) {
    for (const file of seam.files) {
        const abs = resolveFile(file);
        const actual = sha256(normalize(fs.readFileSync(abs, "utf8")));
        const rel = path.relative(ROOT, abs);

        if (pinMode) {
            console.log(`# ${seam.label}\n${rel}\n  hash: "${actual}",\n`);
            continue;
        }

        if (file.hash !== actual) {
            failed = true;
            console.error(`\n❌ [SEAM] ${seam.label}`);
            console.error(`   ${rel}`);
            console.error(`   expected ${file.hash}`);
            console.error(`   actual   ${actual}`);
            console.error(`   → This seam file's code changed. It is a DELIBERATE copy`);
            console.error(`     (${seam.why})`);
            console.error(`     Re-read its paired copy, apply the same change if it needs it,`);
            console.error(`     then re-pin:  SEAM_PIN=1 node scripts/verify-seam-drift.cjs`);
        }
    }
}

if (pinMode) process.exit(0);

if (failed) {
    console.error("\n[seam-drift] ❌ A registered seam drifted — see above.");
    process.exit(1);
}

// The FILE count is shown, not only the seam count: it is the quantity the floor
// protects, and a number one does not see is a number one does not re-read.
console.log(
    `✅ [seam-drift] ${SEAMS.length} seams / ${fileCount} fichiers épinglés, aucun n'a dérivé ` +
        `(plancher ${FLOOR.seams} / ${FLOOR.files}).`
);
