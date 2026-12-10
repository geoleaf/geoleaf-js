# @geoleaf/profile-bundle

Internal shared library — **not published**. It assembles the bundle of a modular profile —
the one document that lets the application load a profile in one request instead of the
cascade of its `Files.*`, layer configurations and style documents.

## Why

Two places compile a bundle: the deploy script, from the files on disk, and the studio, from
the files of a draft in the browser. One assembly serves both, so a profile compiled in the
studio and the same profile compiled at deploy time are the same document.

The package holds the assembly only, and it is pure: it is handed a reader and never touches a
file system, a network or a DOM.

## API

- `assembleBundle(profile, profileId, read): ProfileBundle | null` — the bundle of a modular
  profile; `null` when the profile is not modular. `read(relativePath)` returns the parsed JSON
  of a file of the profile, or `null` / `undefined` when it is absent.
- `isModularProfile(profile): boolean` — a `Files` object, or a `version` of 1.2 or later.
- `BUNDLE_VERSION` — the format version, which the core's loader compares on read.
- `BUNDLE_FILENAME` — the name the deploy script gives the bundle, next to `profile.json`.

Serialize with `JSON.stringify(bundle, null, 2)`: the key order of the bundle and both levels
of its style documents are fixed, so the same sources give the same bytes on any machine.

## Consumers

- `scripts/lib/bundle-profiles.cjs` — the deploy script's wrapper, which reads with `fs` and
  writes the bundle next to `profile.json`.
- `@geoleaf-plugins/studio` — bundled from source into the plugin.

Declare it as a `devDependency`, never a `dependency`: it is inlined at build time.
