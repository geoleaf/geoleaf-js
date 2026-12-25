# @geoleaf/profile-kit

Internal shared library — **not published**. It is what an editor of a GeoLeaf profile does to
the profile: the draft and the commands that change it, the settings descriptor, validation,
write-out, compilation into a bundle and export.

## Why

The studio edits a profile in the browser; other tools write one elsewhere. One implementation
serves them all, so a profile written by any of them is checked, compiled and laid out by the same
rules.

The package is pure: reading and writing are handed in. It touches no file system, network or
DOM, and runs as it is under Node and in a browser. An ESLint block refuses an import of the core,
of host-runtime or of a browser global in its sources.

## What it holds

- **The draft** — `createEmptyDraft`, `createFile`, a tree of immutable files, each a base and the
  changes made to it; `materialize` writes a file back with only those changes.
- **The commands** — `addLayer`, `setValue`, `declareSource`, `addStyle`… Each one is pure and
  labelled; `startSession`, `execute`, `undo` and `redo` hold the history.
- **The descriptor** — `loadDescriptor`, `entryFor`: every parameter of a profile, its type, its
  default and its help, generated from the sources that declare them.
- **Validation** — `validate`, `loadValidators`: each file against its JSON Schema, each module
  against the parameters its plugin declares, then the checks no schema can make.
- **Output** — `writeOut`, `compileProfile`, `archiveFiles`, `readmeText`: the files of the profile,
  its bundle named by its content, and the archive an export writes.
- **Opening** — `sortEntries`, `draftFromFiles`: the files of an archive or a server, sorted by the
  profile structure (`profileFileKind`); a file the profile does not name is set aside.
- **Data** — `summarize`, `readAsset`, `checkUrl`, `maskUrl`, `basemapEntry`.

Messages are translation keys (`studio.check.*`, `studio.url.*`…): the editor's dictionaries turn
them into words.

## Build

- `tools/validators.mjs` — a Rollup and Vite plugin, exported as
  `@geoleaf/profile-kit/tools/validators`. It compiles the profile schemas with AJV into the module
  `virtual:profile-kit-validators`, at build time: an application never compiles a schema. A
  consumer that inlines the kit adds the plugin to its own build and test configurations.
- `src/generated/descriptor.json` — written by `npm run gen:studio-descriptor` from the
  configuration inventory, the profile schemas and `src/editorial.json`, and held equal to them by
  `npm run gen:studio-descriptor:check`. Never edited by hand.

## Consumers

- `@geoleaf-plugins/studio` — bundled from source into the plugin.
- `@geoleaf/mcp` — bundled into the server.

Declare it as a `devDependency`, never a `dependency`: it is inlined at build time.
