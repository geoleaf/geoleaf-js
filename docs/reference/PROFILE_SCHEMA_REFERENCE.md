<!-- GÉNÉRÉ — ne pas éditer à la main. -->

# Référence des schémas de profil — GÉNÉRÉE

> **Source unique : `profiles/schemas/*.json`.** Ce fichier est produit par
> `npm run gen:profile-schema` et vérifié à l'octet près par `npm run gen:profile-schema:check`
> (câblé dans `ci:local` et `ci.yml`). Ne pas l'éditer : la prochaine génération écrase.
>
> **Pour corriger une description, éditer le SCHÉMA**, pas ce document. C'est le seul endroit
> où la phrase ne peut pas diverger de ce que le validateur applique.
>
> Ce fichier ne porte ni date ni numéro de version, à dessein : c'est ce qui en fait une
> fonction pure de ses schémas, donc gatable. Les décomptes s'obtiennent par
> `npm run gen:profile-schema`, qui les imprime.

## `basemaps.schema.json`

_GeoLeaf Basemaps_

basemaps.json — basemap tile source definitions for a GeoLeaf profile. Strict schema (PRF-SCHEMA, Profile Contract v1). The `type` enum holds the 7 values the runtime maps, and every one of them is rendered — image, hillshade, wmts and wms included.

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `basemaps` | object | oui | — | — | Map of basemap entries keyed by basemap ID. |
| `basemaps.{id}.attribution` | string | — | — | — | HTML attribution string. |
| `basemaps.{id}.cacheMaxZoom` | number | — | — | — | — |
| `basemaps.{id}.cacheMinZoom` | number | — | — | — | — |
| `basemaps.{id}.defaultBasemap` | boolean | — | — | — | Set to true to make this the active basemap on startup. |
| `basemaps.{id}.encoding` | string | — | — | — | No effect: nothing reads it. The encoding of elevation tiles is declared by `demEncoding`. Still accepted so that existing profiles stay valid. |
| `basemaps.{id}.fallbackUrl` | string | — | — | — | Tile address used when `url` is absent. It is not a second server: nothing falls back to it when `url` fails. |
| `basemaps.{id}.hillshade` | object | — | — | — | Relief shading drawn from a raster-dem source. Read in two ways. On a basemap of `type: "hillshade"` the shading IS the basemap. On a basemap of any other type it is read only when `overlay` is true, and is then drawn OVER that basemap, which stays what it is. |
| `basemaps.{id}.hillshade.accentColor` | string | — | — | — | Accent colour of the hillshade layer (`hillshade-accent-color`). Any CSS colour. |
| `basemaps.{id}.hillshade.beforeLayer` | string | — | — | — | Vector basemap only: id of the layer of the basemap's style the overlay is inserted before — typically its first water or road layer, so that the shading covers the land fills and stays under water, roads and labels. Absent, or naming a layer the style does not have: the overlay goes before the first `symbol` layer of the style, which keeps the labels readable but shades whatever is drawn under them, water and roads included. |
| `basemaps.{id}.hillshade.demAttribution` | string | — | — | — | Credit of the elevation tiles, shown by the map while they are drawn, beside the basemap's own `attribution`. HTML allowed: inline formatting and links. |
| `basemaps.{id}.hillshade.demEncoding` | string | — | `"terrarium"` | "terrarium" \| "mapbox" | — |
| `basemaps.{id}.hillshade.demMaxZoom` | number | — | — | — | — |
| `basemaps.{id}.hillshade.demUrl` | string | — | — | — | — |
| `basemaps.{id}.hillshade.exaggeration` | number | — | — | — | — |
| `basemaps.{id}.hillshade.highlightColor` | string | — | — | — | — |
| `basemaps.{id}.hillshade.illuminationAnchor` | string | — | — | "viewport" \| "map" | Whether the light source follows the viewport or is anchored to the map. MapLibre default: `viewport`. |
| `basemaps.{id}.hillshade.illuminationDirection` | number | — | — | — | — |
| `basemaps.{id}.hillshade.onlyWithTerrain` | boolean | — | `false` | — | Overlay only: the shading is shown only while a 3D terrain is on the map, and hidden the rest of the time. Hidden, it requests no elevation tile: with a `terrain` block whose `activation` is `pitch`, a flat map stays exactly what it is without either block. On a basemap without an enabled `terrain` the overlay never shows. Without this key the overlay is always drawn. Ignored without `overlay`. |
| `basemaps.{id}.hillshade.overlay` | boolean | — | `false` | — | Draws the shading as an overlay of this basemap: just above the basemap's layer when it is an image (tiles, WMS, WMTS), inside the style when it is vector — see `beforeLayer`. Without it, a `hillshade` block on a basemap that is not of `type: "hillshade"` is ignored. Ignored on `type: "hillshade"`, whose shading is the basemap itself. The overlay reads a raster-dem source of its own, apart from the one of `terrain`: the same `demUrl` is then requested twice, for a shading one zoom level finer. |
| `basemaps.{id}.hillshade.shadowColor` | string | — | — | — | — |
| `basemaps.{id}.id` | string | oui | — | — | Basemap ID (mirrors the key in the parent object). |
| `basemaps.{id}.imageSource` | object | — | — | — | Static image overlay source (georeferenced by coordinates). |
| `basemaps.{id}.imageSource.coordinates` | array | — | — | — | — |
| `basemaps.{id}.imageSource.opacity` | number | — | — | — | — |
| `basemaps.{id}.imageSource.url` | string | — | — | — | — |
| `basemaps.{id}.label` | string | — | — | — | Display label. |
| `basemaps.{id}.maxZoom` | number | — | — | — | — |
| `basemaps.{id}.minZoom` | number | — | — | — | — |
| `basemaps.{id}.offline` | boolean | — | — | — | Whether the offline preparation downloads this basemap. Its resources are only downloaded from the application's own origin or from an origin declared `cacheable: true` and `prefetch: true` in `modules.offline.dataOrigins` - declare a third-party origin only if its terms allow downloading ahead of use (OpenStreetMap forbids offline use of tile.openstreetmap.org). |
| `basemaps.{id}.offlineBounds` | object | — | — | — | Geographic bounds for offline caching. |
| `basemaps.{id}.offlineBounds.east` | number | oui | — | — | — |
| `basemaps.{id}.offlineBounds.north` | number | oui | — | — | — |
| `basemaps.{id}.offlineBounds.south` | number | oui | — | — | — |
| `basemaps.{id}.offlineBounds.west` | number | oui | — | — | — |
| `basemaps.{id}.sky` | oneOf | — | — | — | Sky of this basemap: replaces the map's `sky` and the one its style may carry. `false` draws no sky on it at all. Absent: the map's `sky`, or else the style's own. |
| `basemaps.{id}.sky.atmosphereBlend` | number | — | — | — | Blend of the atmosphere seen from far out (`atmosphere-blend`). Engine default: 0.8. |
| `basemaps.{id}.sky.fogColor` | string | — | — | — | Color of the fog (`fog-color`). Engine default: `#ffffff`. |
| `basemaps.{id}.sky.fogGroundBlend` | number | — | — | — | Where the fog starts on the ground (`fog-ground-blend`): 0 at the camera, 1 at the horizon - no fog on the ground. Engine default: 0.5. |
| `basemaps.{id}.sky.horizonColor` | string | — | — | — | Color of the horizon (`horizon-color`). Engine default: `#ffffff`. |
| `basemaps.{id}.sky.horizonFogBlend` | number | — | — | — | Blend of the fog into the horizon (`horizon-fog-blend`). Engine default: 0.8. |
| `basemaps.{id}.sky.skyColor` | string | — | — | — | Color of the sky (`sky-color`). Engine default: `#88C6FC`. |
| `basemaps.{id}.sky.skyHorizonBlend` | number | — | — | — | Blend of the sky into the horizon (`sky-horizon-blend`). Engine default: 0.8. |
| `basemaps.{id}.style` | string | — | — | — | MapLibre GL style URL. Only for type: "maplibre". |
| `basemaps.{id}.subdomains` | oneOf | — | — | — | Tile subdomains. |
| `basemaps.{id}.terrain` | object | — | — | — | 3D terrain / raster-dem configuration, read whatever the basemap type. What puts the relief on is `activation`: the selection of the basemap, when `default3D` is true, or the tilt of the camera. |
| `basemaps.{id}.terrain.activateFromPitch` | number | — | `12` | — | With `activation: "pitch"` only, and refused without it: tilt, in degrees, from which the terrain is put on. Keep it at or under the map's `maxPitch`, or the terrain can never show. |
| `basemaps.{id}.terrain.activation` | string | — | `"basemap"` | "basemap" \| "pitch" | What puts the terrain on. `basemap`: selecting the basemap does, when `default3D` is true; the camera is then posted to `pitch` and `bearing`, and eased back flat when the basemap is left. `pitch`: the terrain follows the tilt of the camera — absent while the map is flat, when no elevation tile is requested; put on once the camera comes to rest tilted to `activateFromPitch` or more; removed once it comes to rest under `deactivateBelowPitch`. The decision is taken when a movement ends, never during it, and the camera is never moved: `pitch`, `bearing` and `default3D: true` are refused with `pitch`. |
| `basemaps.{id}.terrain.bearing` | number | — | `0` | — | Camera bearing in degrees, posted when the terrain is activated by the selection of the basemap. Refused with `activation: "pitch"`, which never moves the camera. |
| `basemaps.{id}.terrain.deactivateBelowPitch` | number | — | — | — | With `activation: "pitch"` only, and refused without it: tilt, in degrees, under which the terrain is removed. Must be lower than `activateFromPitch` — a value that is not is reported at start-up and replaced by the default. Default: half of `activateFromPitch`. |
| `basemaps.{id}.terrain.default3D` | boolean | — | `false` | — | When true, 3D terrain activates automatically when this basemap is selected. Not read — and refused when true — with `activation: "pitch"`. |
| `basemaps.{id}.terrain.demAttribution` | string | — | — | — | Credit of the elevation tiles, shown by the map while they are drawn, beside the basemap's own `attribution`. HTML allowed: inline formatting and links. |
| `basemaps.{id}.terrain.demEncoding` | string | — | `"terrarium"` | "terrarium" \| "mapbox" | Tile encoding format for elevation data. |
| `basemaps.{id}.terrain.demMaxZoom` | number | — | — | — | Maximum zoom of the DEM tile source. Falls back to 15 when absent. |
| `basemaps.{id}.terrain.demUrl` | string | — | — | — | URL template for the raster-dem tile source (may contain {z}/{x}/{y} placeholders). Required when enabled is true. |
| `basemaps.{id}.terrain.enabled` | boolean | oui | — | — | Enables 3D terrain rendering for this basemap. |
| `basemaps.{id}.terrain.exaggeration` | number | — | `1.5` | — | Vertical exaggeration factor. Recommended range: 1.0–3.0. |
| `basemaps.{id}.terrain.pitch` | number | — | `45` | — | Camera pitch in degrees, posted when the terrain is activated by the selection of the basemap. Refused with `activation: "pitch"`, which never moves the camera. |
| `basemaps.{id}.tiles` | array | — | — | — | Explicit tile URL array for MapLibre raster sources. Overrides url + subdomains expansion. |
| `basemaps.{id}.tileSize` | number | — | `256` | — | — |
| `basemaps.{id}.time` | object | — | — | — | The dates of this basemap, read by @geoleaf-plugins/timeline: while the timeline is shown, the basemap is drawn as an image under the layers at the shown date. Either one period (`from`, `to`), or dates in the tile address (`dates`, with `{time}` or `param`). |
| `basemaps.{id}.time.dates` | `timeDates` | — | — | — | The dates its address accepts: a list, or a regular step. |
| `basemaps.{id}.time.dates.from` | `timeDate` | oui | — | — | First date. |
| `basemaps.{id}.time.dates.step` | string | oui | — | — | Regular step, as an ISO 8601 duration of one unit: `P1Y`, `P1M`, `P1D`, `PT6H`. |
| `basemaps.{id}.time.dates.to` | `timeDate` | oui | — | — | Last date, included. |
| `basemaps.{id}.time.from` | `timeDate` | — | — | — | Period of the whole basemap: its first date. A date stands for the whole of what it names: `2010` is the year, `2010-03` the month. |
| `basemaps.{id}.time.hold` | boolean | — | `true` | — | Whether a date's state lasts until the next one (`columns` and address forms). `false`: nothing is shown outside the declared dates. |
| `basemaps.{id}.time.param` | string | — | — | — | Query parameter that carries the date (`TIME` on a WMS). Omitted, the address holds `{time}`. |
| `basemaps.{id}.time.to` | `timeDate` | — | — | — | Last date of the period, included. Omitted, the period is the one `from` names. |
| `basemaps.{id}.type` | string | — | — | "tile" \| "raster" \| "maplibre" \| "image" \| "hillshade" \| "wmts" \| "wms" | Source type — the 7 values the runtime maps (`_resolveBasemapType` and its dispatch). `raster` is a runtime alias of `tile` (default raster path). When omitted, defaults to the raster path. |
| `basemaps.{id}.url` | string | — | — | — | Tile URL template with {s}, {z}, {x}, {y} placeholders. |
| `basemaps.{id}.wms` | object | — | — | — | WMS source configuration. |
| `basemaps.{id}.wms.crs` | string | — | — | — | Coordinate reference system requested from the WMS server (e.g. `EPSG:3857`). |
| `basemaps.{id}.wms.format` | string | — | — | — | — |
| `basemaps.{id}.wms.layers` | string | — | — | — | — |
| `basemaps.{id}.wms.styles` | string | — | — | — | WMS `STYLES` parameter. Empty string requests the server default. |
| `basemaps.{id}.wms.tileSize` | number | — | — | — | Tile size in pixels requested from the WMS server. Falls back to 256 when absent. |
| `basemaps.{id}.wms.transparent` | boolean | — | — | — | — |
| `basemaps.{id}.wms.url` | string | — | — | — | — |
| `basemaps.{id}.wms.version` | string | — | — | — | — |
| `basemaps.{id}.wmts` | object | — | — | — | WMTS source configuration (GetCapabilities-driven). |
| `basemaps.{id}.wmts.format` | string | — | — | — | — |
| `basemaps.{id}.wmts.getCapabilitiesUrl` | string | — | — | — | — |
| `basemaps.{id}.wmts.layer` | string | — | — | — | — |
| `basemaps.{id}.wmts.tileMatrixSet` | string | — | — | — | — |

## `features.schema.json`

_GeoLeaf Core Features_

config/core/features.json — core feature configuration (map options). A POI is a generic point layer styled by taxonomy/cluster/feature-info: there is no top-level `poiConfig` key. Cluster configuration belongs to the in-core cluster capability (modules.cluster, config/plugins/cluster.json); the top-level `clusteringConfig` key, never read at runtime, is gone. Address geocoding belongs to the @geoleaf-plugins/geocoding plugin (modules.geocoding, config/plugins/geocoding.json).

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `mapOptions` | object | — | — | — | Map engine options a profile may set. A closed list, not a pass-through: only the keys declared here reach the engine, read at boot. |
| `mapOptions.preserveDrawingBuffer` | boolean | — | `false` | — | Asks the engine to keep its drawing buffer, which lets the map canvas be read back (an export, a capture). It has a rendering cost. Kept without this key when the print plugin is registered before the map is created. |

## `geoleaf-config.schema.json`

_GeoLeaf Root Config_

geoleaf.config.json — root configuration file loaded at application startup. Strict schema (PRF-SCHEMA, Profile Contract v1). modules.<id> blocks stay open (plugin-owned, INV-CONFIG).

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `data` | object | — | — | — | Profile and data configuration. |
| `data.activeProfile` | string | — | — | — | Name of the active profile to load (must match a directory in profiles/). |
| `data.availableProfiles` | array | — | — | — | INJECTÉE PAR LE BUILD, jamais écrite à la main : inventaire des profils réellement embarqués dans la variante, récolté au moment de la copie et lu par le sélecteur de profil. Seule exception : quand `profilesBasePath` est une URL absolue (profils servis par un autre serveur), le build ne récolte rien et garde la liste que la source écrit, ou aucune. ⚠️ Elle n'a de sens que dans un artefact déployé — la source ne sait pas ce qu'une variante embarquera. Déclarée ici parce que le bloc est `additionalProperties: false` et que la configuration déployée doit valider. |
| `data.availableProfiles[].displayLabel` | string | oui | — | — | Libellé court du sélecteur. Le build le dérive de `displayLabel`, à défaut `label`, à défaut l'identifiant — il est donc toujours présent. |
| `data.availableProfiles[].icon` | string | — | — | — | Emoji facultatif rendu devant le libellé. Omis, et non vide, quand le profil n'en déclare pas. |
| `data.availableProfiles[].id` | string | oui | — | — | Identifiant du profil, égal au nom de son répertoire sous `profiles/`. |
| `data.enableProfilePoiMapping` | boolean | — | `true` | — | Enable POI data normalization via mapping.json. |
| `data.profileBundle` | object | — | — | — | The active profile handed over in memory instead of being fetched. Carries both on-disk artefacts: `profile` (profile.json) and `bundle` (profile-bundle.json). Present, no HTTP request is issued for the profile configuration; absent, the cascade stays the default path. |
| `data.profilesBasePath` | string | — | `"profiles"` | — | Base path to the profiles directory: a path relative to the page, or an absolute http(s) URL when the profiles live on another server. The active profile is read at `<profilesBasePath>/<activeProfile>/profile.json`; a trailing slash is ignored. An absolute base is kept as-is by the build, which then derives neither `availableProfiles` nor `profileVersion`. |
| `data.profileVersion` | string \| number | — | `0` | — | Empreinte de CONTENU du profil, ajoutée en `?t=` à chaque requête de ressource de profil — `profile.json`, `mapping.json`, les fichiers de section, les configs de couche et le bundle. ⚠️ Opaque, et JAMAIS une date : la valeur n'est ni lue ni comparée ni ordonnée, seul importe qu'elle change quand le contenu change — une empreinte, un compteur de révision, un identifiant de déploiement. Une horloge défait le mécanisme, puisqu'elle change à chaque chargement et fait re-télécharger ce qui n'a pas bougé. Fournie par l'APPLICATION INTÉGRANTE, seule à savoir quand son profil a changé ; l'écrire dans `profile.json` est trop tard, le jeton est résolu avant que ce fichier soit requêté. Absente, le jeton vaut `0` — URL fixe, comportement historique conservé, mais un serveur envoyant un `max-age` long épingle alors le profil et toutes ses annexes pour la durée de cet en-tête. |
| `data.useMapping` | boolean | — | — | — | Former name of `enableProfilePoiMapping`, read last. Write `enableProfilePoiMapping`. |
| `data.useProfilePoiMapping` | boolean | — | — | — | Former name of `enableProfilePoiMapping`, read when that one is absent. Write `enableProfilePoiMapping`. |
| `debug` | boolean | — | `false` | — | Enable verbose debug logging, a CLOCK-based cache-bust (?t=<epoch ms>) on config requests, and skipBundle (the pre-built profile bundle is ignored, so section files edited in a deployed profile are picked up without a rebuild). ⚠️ The clock TAKES PRECEDENCE over `data.profileVersion`: it is a debugging mode, and it defeats every cache on every load — including the browser cache and the service worker's. It is not the answer to a stale profile in production; `data.profileVersion` is. |
| `logging` | object | — | — | — | Logging verbosity. |
| `logging.level` | string | — | `"info"` | "debug" \| "info" \| "warn" \| "error" \| "production" | Minimum log level displayed in console. |
| `modules` | object | — | — | — | Per-plugin configuration blocks, keyed by module id (Plugin Contract v1, INV-CONFIG). Usually declared in the profile — see profile.schema.json for the known module ids. |

## `layer-config.schema.json`

_GeoLeaf Layer Config_

Per-layer configuration file (layers/*/[name]_config.json). Defines data source, styles, popup, table, clustering. Strict schema (PRF-SCHEMA, Profile Contract v1). Polymorphic / plugin-extended blocks (data, realtimeLayer, write) stay permissive — see PROFILE_CONTRACT_SPEC §7. ⚠️ There is no `formSchema` key: capture is a projection of the single field list (`attributes.fields[].edit`), which is strict rather than permissive. Aliases geometryType↔geometry and tooltipMode↔tooltip.mode are tolerated.

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `attributes` | object | — | — | — | The layer's attribute model: one list of fields, two projections (`display` for reading, `edit` for capture). Lives at the layer root rather than under `capabilities` so the edition rule below stays pure JSON Schema and no entry can outlive its layer. Types mirror contracts/attributes.contract.ts. |
| `attributes.fields` | array | oui | — | — | The fields, in declaration order. |
| `attributes.fields[].computed` | string | — | — | "geometry.length" \| "geometry.area" \| "geometry.centroid" \| "geometry.vertexCount" | Fills the value from the drawn geometry instead of from user input. |
| `attributes.fields[].display` | object | — | — | — | Reading projection. Omitted when the field is capture-only. |
| `attributes.fields[].display.emptyText` | string | — | — | — | Text shown in place of an empty value, e.g. 'No data'. Omitted, an empty field is left out of the surface. Meant for a field whose absence is information (a joined field on a feature without a table row). Never applied to the title. |
| `attributes.fields[].display.mode` | string | — | `"rendered"` | "rendered" \| "raw" | There is deliberately no mode delegating reading to field-renderer: capture is its role, reading belongs to the core. |
| `attributes.fields[].display.presentation` | object | — | — | — | Presentation modifiers that belong to the SURFACE, not to the value — which is why they are not per-widget options. |
| `attributes.fields[].display.presentation.accordion` | boolean | — | — | — | Wraps the field in a collapsible section. Side panel only. |
| `attributes.fields[].display.presentation.defaultOpen` | boolean | — | — | — | Whether that collapsible section starts open. Meaningless without `accordion`. |
| `attributes.fields[].display.presentation.emphasis` | string | — | — | "title" \| "category" \| "subcategory" | The ONLY three values the render code branches on, out of the 29 the legacy `FieldStyle` union declared. The other 26 produced neither a branch nor a CSS class — measured, and the reason they are not carried over. |
| `attributes.fields[].display.presentation.hero` | boolean | — | — | — | Lifts an image out of the field flow, as a header image. `image` widget, side panel only. |
| `attributes.fields[].display.presentation.label` | boolean | — | — | — | Shows the field's label beside its value, on the popup, the side panel and the tooltip. A bare value reads well when the title says what it is; a measure does not. Opt-in, so no existing surface changes. |
| `attributes.fields[].display.surfaces` | array | oui | — | — | The three surfaces are addressable one by one. A single 'displayed yes/no' boolean is refused: it could not express 'in the side panel, not in the tooltip'. |
| `attributes.fields[].edit` | object | — | — | — | Capture projection. Declaring it on ANY field obliges the layer to declare `edition.update: true` and `write` (a rule at the root of this schema). `widget` and `options` are OVERRIDES: absent, the capture reuses the field-level pair, which is why they are optional rather than required. |
| `attributes.fields[].edit.options` | `attributeOptions` | — | — | — | Options of the CAPTURE widget. `dependencies` above makes `widget` mandatory alongside it — an options bag with no capture widget would be typed by the reading widget, that is, by something other than what it configures. |
| `attributes.fields[].edit.options.actionId` | string | — | — | — | `action` only — identifier carried in the emitted event. Opaque to the core: never interpreted, only forwarded. |
| `attributes.fields[].edit.options.addLabel` | string | — | — | — | — |
| `attributes.fields[].edit.options.columns` | array | — | — | — | — |
| `attributes.fields[].edit.options.columns[].key` | string | oui | — | — | — |
| `attributes.fields[].edit.options.columns[].label` | string | oui | — | — | — |
| `attributes.fields[].edit.options.confirm` | string | — | — | — | `action` only — literal confirmation text shown before the event is emitted. |
| `attributes.fields[].edit.options.confirmKey` | string | — | — | — | `action` only — i18n key of the confirmation text. Takes precedence over `confirm`. |
| `attributes.fields[].edit.options.currencies` | array | — | — | — | — |
| `attributes.fields[].edit.options.emptyLabel` | string | — | — | — | — |
| `attributes.fields[].edit.options.fetchOptions` | string | — | — | — | URL of a JSON array `[{ value, label }]` — the choices of a `dropdown`, loaded instead of `options`. Kept on the device for off-network use: by the offline preparation, and by any form opened online; read from the device first, refreshed behind the answer while online. An `options` list declared beside it is the fallback when the list cannot load. |
| `attributes.fields[].edit.options.firstDay` | string | — | — | "mon" \| "tue" \| "wed" \| "thu" \| "fri" \| "sat" \| "sun" | — |
| `attributes.fields[].edit.options.format` | string | — | — | "integer" \| "decimal" | — |
| `attributes.fields[].edit.options.halfStars` | boolean | — | — | — | — |
| `attributes.fields[].edit.options.keepMetadata` | boolean | — | — | — | `true` pour envoyer la photo avec ses métadonnées (position, date, appareil). Elles sont retirées par défaut, sur l'appareil comme à l'envoi ; une photo compressée pour tenir sous `maxSizeMb` les perd dans tous les cas. |
| `attributes.fields[].edit.options.labelKey` | string | — | — | — | `action` only — i18n key of the button's text, resolved in the active language. Takes precedence over the field's `label`, shown when no dictionary holds the key. |
| `attributes.fields[].edit.options.locale` | string | — | — | — | — |
| `attributes.fields[].edit.options.max` | number \| string | — | — | — | — |
| `attributes.fields[].edit.options.maxCount` | number | — | — | — | — |
| `attributes.fields[].edit.options.maxItems` | number | — | — | — | — |
| `attributes.fields[].edit.options.maxLength` | number | — | — | — | — |
| `attributes.fields[].edit.options.maxReviews` | number | — | — | — | — |
| `attributes.fields[].edit.options.maxRows` | number | — | — | — | — |
| `attributes.fields[].edit.options.maxSizeMb` | number | — | — | — | Taille VISÉE après compression, en Mo (défaut 5). Une image plus lourde est redimensionnée et recompressée pour tenir sous cette borne ; elle n'est refusée que si elle dépasse 5 fois cette valeur AVANT compression, ou si elle dépasse encore après. ⚠️ C'était d'abord un plafond de refus sec — une photo de téléphone (4 à 12 Mo) était alors refusée sans recours. |
| `attributes.fields[].edit.options.maxStars` | number | — | — | — | — |
| `attributes.fields[].edit.options.maxTags` | number | — | — | — | — |
| `attributes.fields[].edit.options.min` | number \| string | — | — | — | — |
| `attributes.fields[].edit.options.minItems` | number | — | — | — | — |
| `attributes.fields[].edit.options.minTags` | number | — | — | — | — |
| `attributes.fields[].edit.options.multiple` | boolean | — | — | — | — |
| `attributes.fields[].edit.options.options` | array | — | — | — | — |
| `attributes.fields[].edit.options.options[].label` | string | oui | — | — | — |
| `attributes.fields[].edit.options.options[].value` | string | oui | — | — | — |
| `attributes.fields[].edit.options.ordered` | boolean | — | — | — | — |
| `attributes.fields[].edit.options.payloadFields` | array | — | — | — | `action` only — whitelist of properties joined to the emitted event. ⚠️ Without it, NO property is joined: the event is a document event any script on the page can listen to, so the default goes to confidentiality. |
| `attributes.fields[].edit.options.placeholder` | string | — | — | — | — |
| `attributes.fields[].edit.options.prefix` | string | — | — | — | — |
| `attributes.fields[].edit.options.requiresPlugin` | string | — | — | — | `action` only — the button is NOT rendered when the named plugin is absent. |
| `attributes.fields[].edit.options.restricted` | boolean | — | — | — | — |
| `attributes.fields[].edit.options.rows` | number | — | — | — | — |
| `attributes.fields[].edit.options.showLabel` | boolean | — | — | — | — |
| `attributes.fields[].edit.options.step` | number | — | — | — | — |
| `attributes.fields[].edit.options.suffix` | string | — | — | — | — |
| `attributes.fields[].edit.options.unit` | string | — | — | — | — |
| `attributes.fields[].edit.options.uploadEndpoint` | string | — | — | — | — |
| `attributes.fields[].edit.options.variant` | string | — | — | "primary" \| "secondary" \| "danger" | `action` only — visual weight of the button: `primary` is the filled accent button (also the look of a button declaring none), `secondary` and `danger` are outlined. Rendered as the `gl-poi-popup__action--<variant>` modifier plus `data-gl-variant`; the legacy `capabilities.feature-info` descriptor carries the same key flat. |
| `attributes.fields[].edit.required` | boolean | — | — | — | — |
| `attributes.fields[].edit.widget` | string | — | — | "badge" \| "checkbox" \| "color" \| "coordinates" \| "date" \| "dropdown" \| "email" \| "gallery" \| "hours" \| "image" \| "link" \| "list" \| "longtext" \| "metric" \| "number" \| "phone" \| "price" \| "radio" \| "rating" \| "reviews" \| "table" \| "tags" \| "text" \| "url" | Capture widget, when it differs from the reading one. `action` is absent from this list on purpose: field-renderer registers no action component, so it has no capture form at all. |
| `attributes.fields[].field` | string | oui | — | — | Dotted path to the value inside the feature (e.g. "properties.statut"). |
| `attributes.fields[].label` | string | oui | — | — | — |
| `attributes.fields[].options` | `attributeOptions` | — | — | — | — |
| `attributes.fields[].options.actionId` | string | — | — | — | `action` only — identifier carried in the emitted event. Opaque to the core: never interpreted, only forwarded. |
| `attributes.fields[].options.addLabel` | string | — | — | — | — |
| `attributes.fields[].options.columns` | array | — | — | — | — |
| `attributes.fields[].options.columns[].key` | string | oui | — | — | — |
| `attributes.fields[].options.columns[].label` | string | oui | — | — | — |
| `attributes.fields[].options.confirm` | string | — | — | — | `action` only — literal confirmation text shown before the event is emitted. |
| `attributes.fields[].options.confirmKey` | string | — | — | — | `action` only — i18n key of the confirmation text. Takes precedence over `confirm`. |
| `attributes.fields[].options.currencies` | array | — | — | — | — |
| `attributes.fields[].options.emptyLabel` | string | — | — | — | — |
| `attributes.fields[].options.fetchOptions` | string | — | — | — | URL of a JSON array `[{ value, label }]` — the choices of a `dropdown`, loaded instead of `options`. Kept on the device for off-network use: by the offline preparation, and by any form opened online; read from the device first, refreshed behind the answer while online. An `options` list declared beside it is the fallback when the list cannot load. |
| `attributes.fields[].options.firstDay` | string | — | — | "mon" \| "tue" \| "wed" \| "thu" \| "fri" \| "sat" \| "sun" | — |
| `attributes.fields[].options.format` | string | — | — | "integer" \| "decimal" | — |
| `attributes.fields[].options.halfStars` | boolean | — | — | — | — |
| `attributes.fields[].options.keepMetadata` | boolean | — | — | — | `true` pour envoyer la photo avec ses métadonnées (position, date, appareil). Elles sont retirées par défaut, sur l'appareil comme à l'envoi ; une photo compressée pour tenir sous `maxSizeMb` les perd dans tous les cas. |
| `attributes.fields[].options.labelKey` | string | — | — | — | `action` only — i18n key of the button's text, resolved in the active language. Takes precedence over the field's `label`, shown when no dictionary holds the key. |
| `attributes.fields[].options.locale` | string | — | — | — | — |
| `attributes.fields[].options.max` | number \| string | — | — | — | — |
| `attributes.fields[].options.maxCount` | number | — | — | — | — |
| `attributes.fields[].options.maxItems` | number | — | — | — | — |
| `attributes.fields[].options.maxLength` | number | — | — | — | — |
| `attributes.fields[].options.maxReviews` | number | — | — | — | — |
| `attributes.fields[].options.maxRows` | number | — | — | — | — |
| `attributes.fields[].options.maxSizeMb` | number | — | — | — | Taille VISÉE après compression, en Mo (défaut 5). Une image plus lourde est redimensionnée et recompressée pour tenir sous cette borne ; elle n'est refusée que si elle dépasse 5 fois cette valeur AVANT compression, ou si elle dépasse encore après. ⚠️ C'était d'abord un plafond de refus sec — une photo de téléphone (4 à 12 Mo) était alors refusée sans recours. |
| `attributes.fields[].options.maxStars` | number | — | — | — | — |
| `attributes.fields[].options.maxTags` | number | — | — | — | — |
| `attributes.fields[].options.min` | number \| string | — | — | — | — |
| `attributes.fields[].options.minItems` | number | — | — | — | — |
| `attributes.fields[].options.minTags` | number | — | — | — | — |
| `attributes.fields[].options.multiple` | boolean | — | — | — | — |
| `attributes.fields[].options.options` | array | — | — | — | — |
| `attributes.fields[].options.options[].label` | string | oui | — | — | — |
| `attributes.fields[].options.options[].value` | string | oui | — | — | — |
| `attributes.fields[].options.ordered` | boolean | — | — | — | — |
| `attributes.fields[].options.payloadFields` | array | — | — | — | `action` only — whitelist of properties joined to the emitted event. ⚠️ Without it, NO property is joined: the event is a document event any script on the page can listen to, so the default goes to confidentiality. |
| `attributes.fields[].options.placeholder` | string | — | — | — | — |
| `attributes.fields[].options.prefix` | string | — | — | — | — |
| `attributes.fields[].options.requiresPlugin` | string | — | — | — | `action` only — the button is NOT rendered when the named plugin is absent. |
| `attributes.fields[].options.restricted` | boolean | — | — | — | — |
| `attributes.fields[].options.rows` | number | — | — | — | — |
| `attributes.fields[].options.showLabel` | boolean | — | — | — | — |
| `attributes.fields[].options.step` | number | — | — | — | — |
| `attributes.fields[].options.suffix` | string | — | — | — | — |
| `attributes.fields[].options.unit` | string | — | — | — | — |
| `attributes.fields[].options.uploadEndpoint` | string | — | — | — | — |
| `attributes.fields[].options.variant` | string | — | — | "primary" \| "secondary" \| "danger" | `action` only — visual weight of the button: `primary` is the filled accent button (also the look of a button declaring none), `secondary` and `danger` are outlined. Rendered as the `gl-poi-popup__action--<variant>` modifier plus `data-gl-variant`; the legacy `capabilities.feature-info` descriptor carries the same key flat. |
| `attributes.fields[].primitive` | string | oui | — | "string" \| "number" \| "boolean" \| "string[]" \| "object" \| "object[]" | What the value IS in the GeoJSON. ⚠️ `badge`, `link` and `price` hold OBJECTS, not scalars — handing one to a plain text renderer is what produces `[object Object]`. |
| `attributes.fields[].widget` | string | oui | — | "action" \| "badge" \| "checkbox" \| "color" \| "coordinates" \| "date" \| "dropdown" \| "email" \| "gallery" \| "hours" \| "image" \| "link" \| "list" \| "longtext" \| "metric" \| "number" \| "phone" \| "price" \| "radio" \| "rating" \| "reviews" \| "table" \| "tags" \| "text" \| "url" | The components registered by field-renderer, plus `action` — which is NOT one: field-renderer has no action component. It is a core-only reading widget, a button emitting `geoleaf:popup:action`. This list is the reference vocabulary; the core render tables align on it. |
| `attributes.titleField` | string | — | — | — | Names one entry of `fields`, by its `field` path. That field becomes the title of each surface it is displayed on: a popup or a side panel whose `display.surfaces` does not list it opens without a title. |
| `capabilities` | object | — | — | — | Plugin capability bindings keyed by capability id. `feature-info` is typed below because it is the LEGACY attribute model, superseded by the root `attributes` block: it stays valid for the migration window (both shapes are live) and disappears with the dry switch. Any other capability id stays opaque and plugin-owned. |
| `cluster` | boolean | — | `false` | — | FlatGeobuf layers only (`plugin: "flatgeobuf"`): point clustering on or off. Read by the plugin's loader, and by nothing else — the schema refuses the key on any other layer, where clustering is the `clustering` object. The plugin does not read `clustering`. |
| `clustering` | object | — | — | — | Point clustering configuration. |
| `clustering.disableClusteringAtZoom` | number | — | — | — | — |
| `clustering.enabled` | boolean | — | — | — | — |
| `clustering.maxClusterRadius` | number | — | — | — | — |
| `clustering.style` | object | — | — | — | How this layer's clusters are drawn. Each key absent here follows `modules.cluster.style`. |
| `clustering.style.blur` | number | — | — | — | Blur of the disc and its outline: above 0, the edge fades out. Absent: `modules.cluster.style`. |
| `clustering.style.color` | string | — | — | — | Outline colour, for the steps that declare none. Absent: `modules.cluster.style`. |
| `clustering.style.fillOpacity` | number | — | — | — | Opacity of the disc. Absent: `modules.cluster.style`. |
| `clustering.style.label` | object | — | — | — | The number drawn on the cluster. Same keys as a layer's labels. Its font is not a key: it comes from the basemap's glyph server. |
| `clustering.style.label.buffer` | object | — | — | — | Halo around the number. |
| `clustering.style.label.buffer.color` | string | — | — | — | Colour of the halo. Absent: `modules.cluster.style`. |
| `clustering.style.label.buffer.enabled` | boolean | — | — | — | Draws the halo. Absent: `modules.cluster.style`. |
| `clustering.style.label.buffer.sizePx` | number | — | — | — | Width of the halo in pixels. Absent: `modules.cluster.style`. |
| `clustering.style.label.color` | string | — | — | — | Colour of the number. Keep it readable on every step's `fillColor`. Absent: `modules.cluster.style`. |
| `clustering.style.label.font` | object | — | — | — | — |
| `clustering.style.label.font.sizePt` | number | — | — | — | Size of the number in points. Absent: `modules.cluster.style`. |
| `clustering.style.opacity` | number | — | — | — | Outline opacity. Absent: `modules.cluster.style`. |
| `clustering.style.steps` | array | — | — | — | Look by number of points: each step applies from its `from` on, in strictly increasing order, the first at 0. Replaced as a whole. Absent: `modules.cluster.style`. |
| `clustering.style.steps[].color` | string | — | — | — | Outline colour of this step. Absent: the style's `color`. |
| `clustering.style.steps[].fillColor` | string | oui | — | — | Colour of the disc. |
| `clustering.style.steps[].from` | integer | oui | — | — | Number of points from which the step applies. 0 for the first step. |
| `clustering.style.steps[].radius` | number | oui | — | — | Radius of the disc in pixels. The outline adds its own width around it. |
| `clustering.style.weight` | number | — | — | — | Outline width in pixels. A wide and translucent one draws a halo. Absent: `modules.cluster.style`. |
| `colorMap` | array | — | — | — | COG layers only (`plugin: "cog"`): colour table of a single-band image — 256 entries `[r, g, b, a]`, each channel an integer from 0 to 255. The lowest value of the image takes entry 0, the highest entry 255. Absent: greyscale. Read by the plugin's loader, and by nothing else — the schema refuses the key on any other layer. |
| `data` | object | — | — | — | Data source configuration. Extensible block (local GeoJSON, remote URL, vector tiles, realtime, OGC…) — kept permissive. |
| `data.attribution` | string | — | — | — | Where the layer's data comes from — the producer, the dataset. Shown in the map's attribution while the layer is drawn, followed by `licence`: "© IGN France — BD TOPO · Licence Ouverte 2.0". HTML is cleaned: inline formatting and links with a safe URL are kept. A raster layer's `raster.attribution`, when given, stands for it. |
| `data.autoRefresh` | boolean \| number | — | — | — | — |
| `data.dataUrl` | string | — | — | — | Remote GeoJSON URL fetched by the core loader (WFS, opendata APIs). Read by the GeoJSON loader's `_resolveLayerUrl` and by the theme applier's `_resolveDataFilePath`. |
| `data.directory` | string | — | — | — | Relative directory containing data files (local layers). |
| `data.file` | string | — | — | — | GeoJSON filename, relative to `data.directory` — or an absolute http(s) URL (an open-data link, another server), used as-is. |
| `data.format` | string | — | — | — | No effect: nothing reads it, the format of a source is inferred. Still accepted so that existing profiles stay valid. |
| `data.headers` | object | — | — | — | Arbitrary HTTP headers for remote fetches. |
| `data.itemsPath` | string | — | — | — | Dot-path to the items array inside a non-array response (e.g. "results" for the GBIF Occurrence API). Used with `mapping` when the raw response wraps the array. |
| `data.licence` | string | — | — | — | The licence of the layer's data ("Licence Ouverte 2.0", "ODbL"). Shown in the map's attribution while the layer is drawn, after `attribution` — alone when the layer declares no credit. |
| `data.limit` | number | — | — | — | — |
| `data.mapping` | oneOf | — | — | — | Name of a per-source block declared in mapping.json (string, e.g. "gbif"). When set, raw fetched data is normalized to the GeoLeaf POI shape via that block before rendering. (A legacy inline object form is tolerated.) |
| `data.mappingFile` | string | — | — | — | No effect: nothing reads it on a layer. The mapping file is declared once for the profile, by `Files.mappingFile`, and a layer names its block by `data.mapping`. Still accepted so that existing profiles stay valid. |
| `data.ogcApi` | object | — | — | — | OGC API Features source — when present, the layer is loaded from an OGC API Features endpoint (single-layer.ts → _loadFromOgcApi). |
| `data.ogcApi.autoRefresh` | boolean | — | — | — | Re-fetch on moveend (viewport bbox). Default false. |
| `data.ogcApi.autoRefreshDebounce` | number | — | — | — | Debounce (ms) for moveend refreshes. Default 300. |
| `data.ogcApi.bbox` | array | — | — | — | BBox filter [minLon, minLat, maxLon, maxLat] (WGS-84). |
| `data.ogcApi.collectionId` | string | — | — | — | Collection id appended as /collections/{id}/items when `url` lacks the items path. |
| `data.ogcApi.cursorPath` | string | — | — | — | Dot-path to the next-page cursor in the response envelope (e.g. "pagination.next_cursor"). Consulted before the standard links[rel=next] relation; when absent, that relation drives pagination alone. The resolved value must be an absolute http(s) URL — anything else stops pagination with a warning. |
| `data.ogcApi.headers` | object | — | — | — | Additional HTTP request headers (e.g. Authorization). |
| `data.ogcApi.limit` | number | — | — | — | Features per page (limit query param). Default 1000; never above `maxFeatures`. |
| `data.ogcApi.maxFeatures` | number | — | — | — | Max features accumulated across pages (anti-DoS). Default 10000, which is also the maximum: a larger value is read as 10000. |
| `data.ogcApi.url` | string | oui | — | — | Base endpoint URL of the OGC API Features service (may include the collection items path). |
| `data.raster` | object | — | — | — | Raster overlay source: an image drawn as a LAYER — ranked by `zIndex` among the vector layers, switched by themes, shown in the layer manager and the legend. Not a basemap: the basemap stays alone of its kind. `kind` selects the source; each kind accepts its own keys only. Loaded by the in-core `raster-layer` capability. |
| `data.raster.attribution` | string | — | — | — | Credit shown in the map attribution, in place of `data.attribution`; `data.licence` follows it. |
| `data.raster.blend` | string | — | — | "normal" \| "multiply" \| "color" \| "luminosity" \| "plus-lighter" \| "screen" \| "overlay" \| "difference" \| "exclusion" \| "soft-light" \| "hard-light" \| "darken" \| "lighten" \| "color-dodge" \| "color-burn" \| "hue" \| "saturation" | Blend mode of the layer with what lies under it (MapLibre `raster-layer-blend`, engine 6.22 or later), for every kind. One value for the whole layer, not interpolated by zoom. Omitted, the layer draws over (`normal`). |
| `data.raster.cacheMaxZoom` | number | — | — | — | Highest zoom prepared offline. Default: `maxZoom`, else 15. |
| `data.raster.cacheMinZoom` | number | — | — | — | Lowest zoom prepared offline. Default: `minZoom`, else 1. |
| `data.raster.coordinates` | array | — | — | — | `image` only, required: the image corners as [lng, lat], in the order top-left, top-right, bottom-right, bottom-left. |
| `data.raster.crs` | string | — | — | — | `wms` only: coordinate reference system of the request. Default `EPSG:3857`. |
| `data.raster.format` | string | — | — | — | `wms` and `wmts`: image MIME type. Default `image/png`. |
| `data.raster.getCapabilitiesUrl` | string | — | — | — | `wmts` only, required: URL of the GetCapabilities document. |
| `data.raster.kind` | string | oui | — | "xyz" \| "wms" \| "wmts" \| "image" | Source kind: `xyz` (tile URL template, also TMS through `scheme`), `wms` (GetMap requested tile by tile), `wmts` (tile URL resolved from GetCapabilities, as for basemaps), `image` (one georeferenced image, placed by its four corners). |
| `data.raster.layer` | string | — | — | — | `wmts` only: WMTS layer identifier. The first layer when omitted. |
| `data.raster.layers` | string | — | — | — | `wms` only, required: comma-separated WMS layer names. |
| `data.raster.legendUrl` | string | — | — | — | Legend image of the layer: an image URL, or `auto` on a `wms` source to ask the service for it (GetLegendGraphic). An image that fails to load removes the entry, never the legend. |
| `data.raster.maxZoom` | number | — | — | — | Zoom above which the layer is not drawn. |
| `data.raster.minZoom` | number | — | — | — | Zoom under which the layer is not drawn. |
| `data.raster.offline` | boolean | — | — | — | Tiled kinds only (`xyz`, `wms`, `wmts`): the offline preparation downloads the layer's tiles within `offlineBounds`, like an offline basemap. Refused on `image`. |
| `data.raster.offlineBounds` | object | — | — | — | Extent of the tiles prepared offline. Required when `offline` is true. |
| `data.raster.offlineBounds.east` | number | oui | — | — | — |
| `data.raster.offlineBounds.north` | number | oui | — | — | — |
| `data.raster.offlineBounds.south` | number | oui | — | — | — |
| `data.raster.offlineBounds.west` | number | oui | — | — | — |
| `data.raster.opacity` | number | — | — | — | Initial opacity, 0 to 1. Default 1. The layer manager's slider starts from it. |
| `data.raster.scheme` | string | — | — | "xyz" \| "tms" | `xyz` only: tile grid scheme, y-down (`xyz`, default) or y-up (`tms`). |
| `data.raster.styles` | string | — | — | — | `wms` only: comma-separated WMS style names. Default empty. |
| `data.raster.subdomains` | string \| array | — | — | — | `xyz` only: values of `{s}` in `url`. |
| `data.raster.tileMatrixSet` | string | — | — | — | `wmts` only: TileMatrixSet identifier. The first one when omitted. |
| `data.raster.tiles` | array | — | — | — | `xyz` only: explicit tile URLs, instead of `url`. |
| `data.raster.tileSize` | number | — | — | — | Tile size in pixels, for `xyz`, `wms` and `wmts`. Default 256. |
| `data.raster.transparent` | boolean | — | — | — | `wms` only: transparent background. Default true. |
| `data.raster.url` | string | — | — | — | `xyz`: tile URL template ({z}/{x}/{y}, optional {s}). `wms`: service base URL, without query string. `image`: image URL (http, https or data), or a `geoleaf-<name>://` address a plugin registered with the engine. |
| `data.raster.version` | string | — | — | — | `wms` only: WMS version. Default `1.3.0`. |
| `data.realtime` | object | — | — | — | Realtime data block (realtime-layer/websocket plugins) — kept permissive (plugin-owned). |
| `data.url` | string | — | — | — | Source URL of a PLUGIN-BACKED layer (e.g. flatgeobuf), resolved by the plugin rather than the core loader. ⚠️ NOT an alias of `dataUrl`: the theme applier's `_resolveDataFilePath` reads it ONLY when `plugin` is set, and falls through to `dataUrl` otherwise. The two keys select two different loaders — merging them would break the plugin path. |
| `data.vectorTiles` | object | — | — | — | Optional vector tile source (MVT). Needs `enabled: true` and an absolute `tilesUrl`; otherwise the layer is read as GeoJSON. |
| `data.vectorTiles.enabled` | boolean | — | — | — | — |
| `data.vectorTiles.interactive` | boolean | — | — | — | — |
| `data.vectorTiles.layerName` | string | — | — | — | — |
| `data.vectorTiles.maxNativeZoom` | number | — | — | — | — |
| `data.vectorTiles.maxZoom` | number | — | — | — | — |
| `data.vectorTiles.minZoom` | number | — | — | — | — |
| `data.vectorTiles.scheme` | string | — | — | "xyz" \| "tms" | Tile grid scheme (vector-tiles.ts). "xyz" (MapLibre default, y-down) or "tms" (y-up — e.g. IGN Géoplateforme). |
| `data.vectorTiles.tilesDirectory` | string | — | — | — | No effect: without an absolute `tilesUrl` the layer is read as GeoJSON, and with one this directory is not used. Still accepted so that existing profiles stay valid. |
| `data.vectorTiles.tilesUrl` | string | — | — | — | Remote tile URL — MVT template ({z}/{x}/{y}) or .pmtiles file. |
| `defaultVisible` | boolean | — | `true` | — | FlatGeobuf layers only (`plugin: "flatgeobuf"`): whether the layer is visible once loaded. Read by the plugin's loader, and by nothing else — the schema refuses the key on any other layer, whose visibility belongs to the themes (`layers[].visible`). |
| `editableGeometryTypes` | array | — | — | — | Allowed geometry types for edition, in CANONICAL GeoJSON casing. ⚠️ This is NOT the same vocabulary as `geometry`/`geometryType`, which are domain lowercase — the two are deliberately kept apart (contracts/attributes.contract.ts: GeometryCanonicalType vs GeometryDomainName). The editor maps a drawing mode back to this casing (editor mode-names.ts geometryTypeForMode), so a lowercase value here matches nothing and drops the layer out of the edition picker with no error. The enum is what makes that failure loud. |
| `edition` | object | — | — | — | What this layer permits, PER OPERATION. Replaces the pair `enableEdition`/`enableEditionFull`: the second name did not mean what it said — it was read once usefully, as `canDelete()`, so "full edition" was in fact the right to DELETE. ⚠️ ABSENT MEANS REFUSED, and so does an empty object: declaring the block grants nothing. Each key is independent — `update` does not imply `delete`, `create` does not imply `update`. Deriving one from another is the exact mechanism by which the old pair acquired a name that lied. The permission is enforced on EVERY write path, online included: the editor's persistence factory wraps every adapter it returns with a gate that consults `GeoLeaf.Storage.mayEdit()` before choosing a route — `online`, `offline` and `auto` modes alike, whatever the write dialect. ⚠️ The editor toolbar gates its delete TOOL on its own `enabledTools`, never on the layer — the button may be offered where the write is refused. |
| `edition.accuracyField` | string | — | — | — | Property the capture's GPS accuracy (metres) is written into, when the position came from the device rather than a map tap. ⚠️ DECLARATIVE ON PURPOSE, and inert until set: `buildCollectionBody` only copies the keys `write.properties` whitelists, so a property no profile declared is dropped on the wire — an undeclared magic key would look like it worked and reach nothing. Naming the field here is what makes the intent, the whitelist and the server column line up. ⚠️ Nothing is written for a point placed by tapping the map: attributing a GPS precision to a finger-placed position would be a false measurement, which is worse than a missing one. The value must also appear in `write.properties` for it to reach the server. |
| `edition.create` | boolean | — | — | — | Right to create a feature. Absent or false = refused. |
| `edition.delete` | boolean | — | — | — | Right to delete a feature — what `enableEditionFull` actually gated. |
| `edition.update` | boolean | — | — | — | Right to modify an existing feature. Absent or false = refused. |
| `geometry` | string | — | — | "polygon" \| "polyline" \| "line" \| "point" \| "multipolygon" \| "multiline" \| "multipoint" \| "fill-extrusion" \| "mixed" | Geometry type of this layer's features. `mixed` is for a vector-tile layer whose source-layer holds points, lines and polygons at once — it is refused on any other layer, where it names no geometry. |
| `geometryType` | string | — | — | "polygon" \| "polyline" \| "line" \| "point" \| "multipolygon" \| "multiline" \| "multipoint" \| "fill-extrusion" \| "mixed" | Root-level alias of `geometry`. Canonical form READ BY THE CODE (editor layer-dropdown.ts, storage data-fetching.ts) — do NOT migrate. Enum mirrors `geometry` (gate-safe: profile values ⊆ enum). |
| `id` | string | oui | — | — | Unique layer identifier. Must match the key in layers.json. |
| `inlineData` | object | — | — | — | A layer born empty: an EMPTY GeoJSON FeatureCollection that makes the layer exist at boot without any request, its features written afterwards by the host with `Layers.setData`. Read by the GeoJSON loader (`loader/profile.ts`) and by the theme applier (`theme-applier/deferred.ts`). ⚠️ Empty only: a profile is a static document, and features frozen into it are what `dataFile` exists to avoid — a payload is handed over at runtime (`Layers.create`), never declared here. |
| `inlineData.features` | array | oui | — | — | Always empty: the features are written at runtime with `Layers.setData`. |
| `inlineData.type` | — | oui | — | — | Always `FeatureCollection`. |
| `interaction` | object | — | — | — | How a click or a hover lands on the layer's features. |
| `interaction.lineHitTolerance` | oneOf | — | — | — | Pixels on each side of a line's axis that a click or a hover still lands on the line: a transparent band, twice as wide, is drawn under it. Lines only — a polygon is clicked through its fill. `0` or `false`: the drawn stroke only. Absent: `ui.lineHitTolerance`, else 6. Ignored when `interactiveShape` is false. |
| `interactiveShape` | boolean | — | — | — | Whether features are clickable/hoverable. |
| `join` | object | — | — | — | Attribute join: a table without geometry (CSV or JSON) joined to this layer's features by a shared code. The table is read when the layer loads; the joined fields read like native properties. A join report (`geoleaf:join:report`) says what was joined and what was not, on both sides; it cannot be switched off. Requires the `join` capability in the bundle — without it the layer loads without the joined values and a warning says so. |
| `join.fields` | object | oui | — | — | The fields added to each feature, named by the key of this object — never by the source header. A field named like an existing property replaces it, and the report lists it. |
| `join.fields.{id}.column` | string | oui | — | — | The table column it is read from. |
| `join.fields.{id}.kind` | string | — | — | "rate" \| "count" | What a number counts: a rate, or a raw count. |
| `join.fields.{id}.type` | string | oui | — | "number" \| "string" | Converted once, when the table is read; an unreadable cell becomes null and is counted. |
| `join.keys` | object | — | — | — | Explicit key normalization, per side. Only surrounding spaces are trimmed implicitly. |
| `join.keys.feature` | object | — | — | — | Explicit key normalization for one side. Literal operations only: no regular expression is accepted from a profile. Applied in this order: unwrap, trim (always), stripPrefix, case, padStart; `ignore` is compared to the result. |
| `join.keys.feature.case` | string | — | — | "upper" \| "lower" | Case folding. |
| `join.keys.feature.ignore` | array | — | — | — | Sentinel keys that never join, counted apart in the report. |
| `join.keys.feature.padStart` | object | — | — | — | Left padding, for the leading zeros a spreadsheet drops. |
| `join.keys.feature.padStart.char` | string | — | `"0"` | — | Padding character. |
| `join.keys.feature.padStart.length` | integer | oui | — | — | Target length. |
| `join.keys.feature.stripPrefix` | array | — | — | — | Literal prefixes removed from the start of the key — the first that matches. |
| `join.keys.feature.unwrap` | boolean | — | `false` | — | A one-element array becomes its element. |
| `join.keys.table` | object | — | — | — | Explicit key normalization for one side. Literal operations only: no regular expression is accepted from a profile. Applied in this order: unwrap, trim (always), stripPrefix, case, padStart; `ignore` is compared to the result. |
| `join.keys.table.case` | string | — | — | "upper" \| "lower" | Case folding. |
| `join.keys.table.ignore` | array | — | — | — | Sentinel keys that never join, counted apart in the report. |
| `join.keys.table.padStart` | object | — | — | — | Left padding, for the leading zeros a spreadsheet drops. |
| `join.keys.table.padStart.char` | string | — | `"0"` | — | Padding character. |
| `join.keys.table.padStart.length` | integer | oui | — | — | Target length. |
| `join.keys.table.stripPrefix` | array | — | — | — | Literal prefixes removed from the start of the key — the first that matches. |
| `join.keys.table.unwrap` | boolean | — | `false` | — | A one-element array becomes its element. |
| `join.on` | object | oui | — | — | The key on each side. |
| `join.on.feature` | string | oui | — | — | The feature property that carries the code. |
| `join.on.table` | string | oui | — | — | The table column that carries the code. |
| `join.recode` | object | — | — | — | A correspondence table between two vintages of codes (a merged territory, a renumbered one), supplied by the integrator and read like `join.table`. Applied after the key normalization, on one side, by exact match: a source with two different targets, and a target that is itself rewritten (a chain, a cycle), are refused and listed in the report. A row whose two codes are equal rewrites nothing. A table that cannot be read rewrites no key; the join goes on and the report says why. |
| `join.recode.apply` | string | — | `"feature"` | "feature" \| "table" | The side whose keys are rewritten. After a merge, on the feature side each former outline receives the merged territory's values (a count included); on the table side the former rows meet as duplicates, refused. |
| `join.recode.from` | string | oui | — | — | The column of the codes to rewrite, normalized by the rule of the rewritten side. |
| `join.recode.table` | object | oui | — | — | Where the correspondence table is, and how to read it: the keys of `join.table` but `decimal`, a correspondence table carrying codes only. |
| `join.recode.table.delimiter` | string | — | `","` | — | CSV only — the field separator. |
| `join.recode.table.format` | string | oui | — | "csv" \| "json" | Table format. A SDMX-CSV file is a CSV. |
| `join.recode.table.itemsPath` | string | — | — | — | JSON only — dot path to the array of rows; a numeric segment indexes an array. Absent: the document itself is the array. |
| `join.recode.table.limits` | object | — | — | — | Per-layer override of the size limits. A limit can be moved, never switched off. |
| `join.recode.table.limits.maxBytes` | integer | — | — | — | Bytes read from the network, counted on the stream itself. |
| `join.recode.table.limits.maxCellLength` | integer | — | — | — | Characters in one cell. |
| `join.recode.table.limits.maxColumns` | integer | — | — | — | Columns of the header. |
| `join.recode.table.limits.maxRows` | integer | — | — | — | Data rows, header excluded. |
| `join.recode.table.url` | string | oui | — | — | `https:` URL, or a relative path read from the profile folder (a path beginning with `profiles/` is read from the page, unless it names this very profile). Read without credentials. |
| `join.recode.to` | string | oui | — | — | The column of the codes they become, normalized by the rule of the other side. |
| `join.table` | object | oui | — | — | Where the table is, and how to read it. |
| `join.table.decimal` | string | — | `"."` | "." \| "," | Decimal separator of the numeric cells. |
| `join.table.delimiter` | string | — | `","` | — | CSV only — the field separator. |
| `join.table.format` | string | oui | — | "csv" \| "json" | Table format. A SDMX-CSV file is a CSV. |
| `join.table.itemsPath` | string | — | — | — | JSON only — dot path to the array of rows; a numeric segment indexes an array. Absent: the document itself is the array. |
| `join.table.limits` | object | — | — | — | Per-layer override of the size limits. A limit can be moved, never switched off. |
| `join.table.limits.maxBytes` | integer | — | — | — | Bytes read from the network, counted on the stream itself. |
| `join.table.limits.maxCellLength` | integer | — | — | — | Characters in one cell. |
| `join.table.limits.maxColumns` | integer | — | — | — | Columns of the header. |
| `join.table.limits.maxRows` | integer | — | — | — | Data rows, header excluded. |
| `join.table.url` | string | oui | — | — | `https:` URL, or a relative path read from the profile folder (a path beginning with `profiles/` is read from the page, unless it names this very profile). Read without credentials. |
| `join.where` | object | — | — | — | Rows kept before the join, by equality on dimension columns: one admitted value, or a list of them, per column. A long table (one row per territory, measure and period) needs it, or every key is a duplicate. |
| `label` | string | — | — | — | Display label shown in the layer manager. |
| `labels` | `labelConfig` | — | — | — | Map labels declared on the layer itself — the same object as a style file's `label`, with the same meaning. A style that carries its own `label` object keeps priority; this block applies otherwise, including when the default style file is missing. `visibleByDefault` defaults to false, as in a style file. |
| `labels.buffer` | object | — | — | — | — |
| `labels.buffer.color` | string | — | `"#ffffff"` | — | — |
| `labels.buffer.enabled` | boolean | — | `false` | — | — |
| `labels.buffer.sizePx` | number | — | `2` | — | — |
| `labels.color` | string | — | `"#000000"` | — | — |
| `labels.enabled` | boolean | oui | — | — | Enable/disable these labels. |
| `labels.field` | string | — | — | — | GeoJSON properties field name to display as label text. |
| `labels.font` | object | — | — | — | — |
| `labels.font.sizePt` | number | — | `9` | — | Label text size in points, mapped to MapLibre `text-size`. Absent: 12 px, which is 9 pt. It is the only font key: the font stack comes from the loaded map style. |
| `labels.maxPitch` | number | — | — | — | Tilt of the map, in degrees, above which these labels are hidden (MapLibre `["pitch"]` in the label layer's filter, engine 6.22 or later). Not `map.maxPitch`, which caps how far the camera tilts. Absent: labels at every tilt. |
| `labels.offset` | object | — | — | — | Label placement relative to the feature — LIVE (mapped to MapLibre text-anchor + text-radial-offset by _buildLabelOffsetLayout). Absent, or placement 'center', renders exactly as before: no anchor property is emitted at all. |
| `labels.offset.distancePx` | number | — | `12` | — | Gap in CSS pixels between the feature and the nearest edge of the text box; converted to ems of text-size. Ignored when placement is 'center'. Rule of thumb: at least the marker radius plus 3 px, or half the drawn icon height. Below roughly 0.3 x text-size the engine's baseline correction cancels it out. |
| `labels.offset.placement` | string | — | `"center"` | "center" \| "top" \| "bottom" \| "left" \| "right" \| "top-left" \| "top-right" \| "bottom-left" \| "bottom-right" | Side the LABEL sits on, NOT the MapLibre anchor (whose vocabulary is the opposite: a label above its feature anchors by its 'bottom'). The renderer holds the conversion table. |
| `labels.opacity` | number | — | `1` | — | — |
| `labels.visibleByDefault` | boolean | — | — | — | Labels visible on layer load without user action. When set, it WINS over the caller: a plugin asking for its labels (routing's step numbers) is overridden by `false`. When absent, the caller decides — shown if it asks for them, hidden until the user toggles them otherwise. |
| `legends` | object | — | — | — | Legend file references for this layer (unused by current profiles). |
| `legends.default` | string | — | — | — | Filename of the default legend. |
| `legends.directory` | string | — | `"legends"` | — | Relative directory containing legend JSON files. |
| `offline` | object | — | — | — | Per-layer offline READ declaration. `enabled: true` makes the layer loader read its entities from the IndexedDB `features` store instead of refetching. ⚠️ Declares a READ, never write access: pull never grants editability, which is decided by the layer's online edition flags alone. A layer whose store is empty falls back to the network, so declaring is safe before the first pull. |
| `offline.enabled` | boolean | oui | — | — | Gate. When false or absent the layer always loads from the network. |
| `offline.maxAgeMs` | integer | — | — | — | Staleness threshold in milliseconds. A layer whose last successful pull is older than this is reported `pulledStale` by GeoLeaf.Storage.getSyncReport(). ⚠️ Deliberately WITHOUT a default: absent means a pulled layer is reported `pulled` forever. Inventing a default would make the report raise staleness warnings no integrator asked for and none could silence — a status that cannot be computed is not guessed. |
| `offline.maxFeatures` | integer | — | — | — | Hard cap on entities pulled for this layer (LayerSyncConfig.maxFeatures), and REQUIRED as soon as `enabled` is true. Without it the OGC loader falls back to its own default of 10 000 and a larger layer is truncated in silence. The loader cuts at the bound and reports it through the collection's `truncated` member; the pull reads that member and cuts nothing itself. |
| `offline.source` | object | — | — | — | Where `GeoLeaf.Storage.pullLayer()` fetches this layer's entities — an OGC API Features collection. 🛑 Deliberately NOT `data.ogcApi`, and the reason is measured: `data.*` is the DISPLAY source, and the loader's `data.ogcApi` early exit returns before the local-read branch, silently bypassing the very store this pull fills. `loader/profile.ts` also drops a layer whose only source is `ogcApi`. After a pull, the display source IS the local store — the two are different by nature. |
| `offline.source.collectionId` | string | — | — | — | Collection to pull. Defaults to the layer id when absent. |
| `offline.source.delta` | object | — | — | — | Declares that the source serves CHANGES and DELETIONS, so a pull after a complete one asks only for what changed. Absent, every pull is complete (the fallback): it rewrites only the entities whose `versionProperty` changed, and removes from the device the synchronised ones it no longer returns. Present, once a complete pull of the same source and extent has recorded the greatest marker it was served, the next pull sends OGC API Features `datetime=<marker>/..` and removes the tombstones it receives — it removes nothing else, since a delta answers only what changed. What the server must guarantee is written in `packages/core/docs/SERVER_CONTRACT.md`. |
| `offline.source.delta.deletedProperty` | string | oui | — | — | Property whose presence marks a served entity as DELETED — a tombstone. Set (anything but absent, `null` or `false`), the entity is never written, and its synchronised copy leaves the device; a copy holding local work is kept for the write queue. |
| `offline.source.delta.freshness` | string | oui | — | "datetime" | How the source filters by freshness. `datetime`: the OGC API Features Part 1 parameter, as an open interval `<marker>/..`, closed at its start. The server's temporal property for this collection must be the `versionProperty` marker. |
| `offline.source.url` | string | oui | — | — | Landing URL of the OGC API Features service (e.g. https://host/ogc). The collection path is appended from `collectionId`. |
| `offline.source.versionProperty` | string | — | — | — | Feature property carrying the per-entity freshness marker recorded as VersionMarker (kind `timestamp`), which the sync compares. Defaults to `updated_at`. Declarable because it varies by backend — the sync contract names `updated_at` and `write_date` among the forms it has seen. |
| `plugin` | string | — | — | — | Optional plugin tag associated with this layer. |
| `realtimeLayer` | object | — | — | — | Read by nothing: @geoleaf-plugins/realtime-layer takes its per-layer configuration from `data.realtime`. Kept only so that a layer which already sets this key is not refused. |
| `searchable` | object | — | — | — | Makes the layer findable by `GeoLeaf.Layers.search` — and by the geocoding search box when its `provider` lists `layers` — on the feature's id and on `fields`. Searches what the map holds, so it works off-network for a layer read from the device store; a layer never loaded, or a vector-tile layer, is not found. Accents, case and word order are ignored. Absent: the layer is never searched. |
| `searchable.fields` | array | oui | — | — | Property names searched besides the id, bare (`ref`) or dotted (`properties.ref`). The first non-empty one is what a result displays. |
| `searchable.otherMaps` | boolean | — | `true` | — | `false` leaves the layer out of the index the build writes (`search-index.json`): its features are then found only on a map that shows it. For a layer whose features have no name of their own — a kind, a town — and would fill the answers of every other map. |
| `showIconsOnMap` | boolean | — | — | — | Show custom icons on the map (requires taxonomy icon config). |
| `showInLayerManager` | boolean | — | `true` | — | `false` keeps the layer out of the layer manager, and out of it only: the layer still loads, follows its theme's visibility, keeps its legend and stays drivable through `GeoLeaf.GeoJSON` / `GeoLeaf.Layers`. For a layer that must not be offered as a toggle (a snapping support, a computation layer). A section left with no listed layer is not created — unless `layerManagerConfig.sections` declares it, in which case its title shows with no rows. |
| `styles` | object | — | — | — | Style references for this layer. |
| `styles.available` | array | — | — | — | All available styles for this layer. |
| `styles.available[].file` | string | oui | — | — | — |
| `styles.available[].id` | string | oui | — | — | — |
| `styles.available[].label` | string | — | — | — | — |
| `styles.default` | string | oui | — | — | Filename of the default style (e.g. "defaut.json"). |
| `styles.directory` | string | oui | — | — | Relative directory containing style JSON files. |
| `table` | object | — | — | — | Data table panel configuration. |
| `table.columns` | array | — | — | — | — |
| `table.columns[].field` | string | oui | — | — | — |
| `table.columns[].label` | string | — | — | — | — |
| `table.columns[].sortable` | boolean | — | — | — | — |
| `table.columns[].type` | string | — | — | "string" \| "number" \| "date" | How the cell is formatted: `number` in the active language's digits (thousands separated), `date` as a local date (an ISO string or epoch milliseconds). Unset, the value is shown as it comes. |
| `table.columns[].width` | string | — | — | — | — |
| `table.defaultSort` | object | — | — | — | — |
| `table.defaultSort.field` | string | — | — | — | — |
| `table.defaultSort.order` | string | — | — | "asc" \| "desc" | — |
| `table.enabled` | boolean | — | — | — | — |
| `table.searchFields` | array | — | — | — | — |
| `themeable` | boolean | — | `true` | — | `false` puts the layer out of the themes' reach: applying a theme neither hides it for not listing it, nor changes its visibility or style when it lists it. For a technical layer whose visibility no theme decides (a clustering support, a computation layer) — typically paired with `showInLayerManager: false`, which leaves no toggle to switch it back on. Its visibility stays drivable through `GeoLeaf.GeoJSON` / `GeoLeaf.Layers`. |
| `time` | object | — | — | — | The dates of this layer, read by @geoleaf-plugins/timeline, which draws every dated layer at one shared date. One form at a time: `field`, or `start` and `end`, for a date per feature; `from` and `to` for a layer that stands for one period; `columns` and `as` for one property per date; `dates` alone for a date in the address of an image. Dates are written `YYYY`, `YYYY-MM`, `YYYY-MM-DD` or as an ISO 8601 date and time. Without the plugin the layer is drawn whole. |
| `time.as` | string | — | — | — | Name under which the style, the legend and the card read the value of the shown date (`columns` form). |
| `time.columns` | object | — | — | — | One property per date: each key is a date, each value the property that holds the features' value at that date. |
| `time.cumulative` | boolean | — | `false` | — | Whether what appeared stays shown to the last date (`field`, `start`/`end` and `from` forms). |
| `time.dates` | `timeDates` | — | — | — | The dates: a list, or a regular step. Alone, those of an image service; beside `field` or `start`, those of tiles, which never hand their features over. |
| `time.dates.from` | `timeDate` | oui | — | — | First date. |
| `time.dates.step` | string | oui | — | — | Regular step, as an ISO 8601 duration of one unit: `P1Y`, `P1M`, `P1D`, `PT6H`. |
| `time.dates.to` | `timeDate` | oui | — | — | Last date, included. |
| `time.end` | string | — | — | — | Property that holds the date a feature disappears; an empty value means it is still there. |
| `time.field` | string | — | — | — | Property that holds each feature's date. |
| `time.from` | `timeDate` | — | — | — | Period of the whole layer: its first date. A date stands for the whole of what it names: `2010` is the year, `2010-03` the month. |
| `time.hold` | boolean | — | `true` | — | Whether a date's state lasts until the next one (`columns` and address forms). `false`: nothing is shown outside the declared dates. |
| `time.param` | string | — | — | — | Query parameter that carries the date (`TIME` on a WMS). Omitted, the address holds `{time}`. |
| `time.start` | string | — | — | — | Property that holds the date a feature appears; goes with `end`. |
| `time.to` | `timeDate` | — | — | — | Last date of the period, included. Omitted, the period is the one `from` names. |
| `type` | string | — | — | — | Optional layer type tag. |
| `write` | object | — | — | — | Per-layer write target: where this layer's edits are pushed. Declared per layer because on many backends each layer is a distinct collection. Shape mirrors contracts/sync.contract.ts (LayerWriteTarget) and what the persistence adapters actually read. |
| `write.auth` | string | — | — | "bearer" \| "none" | How the endpoint is authenticated. `none`: it takes no credential — the connector plugin attaches no token to the layer's writes, even under its base URL. `bearer`: it requires a session — while no session is open the capture stays queued instead of being sent without one. Absent: the request goes out, with the connector's token when it falls under its base URL. The core sends no authentication header of its own. `csrf` was removed in core 3.4.0 with the CSRF module, which no server could verify. |
| `write.dialect` | string | — | `"collection"` | "rest" \| "collection" | `collection` (the default, and the only one the offline queue sends): rows addressed by query filters — `POST {endpoint}`, `PATCH` and `DELETE {endpoint}?id=eq.<id>` with the freshness marker as a filter — carrying a flat body of the whitelisted properties, the geometry under `geometryProperty` and the client identity `local_id`; authentication is the connector's. `rest`: spoken by the editor plugin's ONLINE adapter only — `POST|PUT|DELETE {api.baseUrl}/features[/<id>]?layerId=<layer>` with a `{ feature, layerId }` body, addressed by the plugin's own `api.baseUrl` — and a layer declaring it has its offline writes set aside under `dialectNotSupported`. Exactly the two the code dispatches on: a third value would be indistinguishable from a typo. The full wire contract is `packages/core/docs/SERVER_CONTRACT.md`. |
| `write.enabled` | boolean | oui | — | — | Gate — only `true` lets the drain send. A layer whose write target is absent, disabled or without an `endpoint` still KEEPS the edits made on it, locally; the drain then sets each one aside as `layerNoLongerWritable`, until the target is enabled and the edits are requeued. |
| `write.endpoint` | string | — | — | — | URL edits are pushed to. |
| `write.geometryProperty` | string | — | `"geom"` | — | Property key carrying the geometry in a `collection` body. |
| `write.properties` | array | — | — | — | Whitelist of property keys sent in a `collection` body. Absent: EVERY property of the feature is sent. Nothing checks that the list names the fields the form edits (`edit`) or `edition.accuracyField`: a field left out is edited on the device and never reaches the server. |
| `zIndex` | number | — | — | — | Rendering z-order. Higher values render on top. |

## `layers.schema.json`

_GeoLeaf Layers Index_

layers.json — index of all layers loaded for a GeoLeaf profile. Strict schema (PRF-SCHEMA, Profile Contract v1). layerTemplates[].template/.instances stay permissive (partial layer-config, merged at runtime — see PROFILE_CONTRACT_SPEC §7).

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `layers` | array | — | — | — | Individual layer references. Each entry points to a layer config file. |
| `layers[].configFile` | string | — | — | — | Relative path to the layer config JSON file. |
| `layers[].id` | string | oui | — | — | Unique layer identifier. |
| `layers[].label` | string | — | — | — | Optional display label override (otherwise read from the layer config). |
| `layers[].layerManagerId` | string | — | — | — | Layer manager section this layer belongs to. |
| `layerTemplates` | array | — | — | — | Layer templates: one template expanded into N individual layer configs at runtime. |
| `layerTemplates[].instances` | array | oui | — | — | One entry per expanded layer. Merged with template at runtime — kept permissive (per-instance layer-config overrides). |
| `layerTemplates[].instances[].dataFile` | string | oui | — | — | Data file name relative to the template's data.directory. |
| `layerTemplates[].instances[].id` | string | oui | — | — | Unique layer ID for this instance. |
| `layerTemplates[].instances[].label` | string | oui | — | — | Display label for this instance. |
| `layerTemplates[].layerManagerId` | string | — | — | — | Layer manager section for all instances. |
| `layerTemplates[].template` | object | oui | — | — | Base layer config shared by all instances. Partial layer-config — kept permissive (additionalProperties:true) because it carries arbitrary layer-config keys merged at runtime. |
| `layerTemplates[].template.clustering` | object | — | — | — | — |
| `layerTemplates[].template.clustering.disableClusteringAtZoom` | number | — | — | — | — |
| `layerTemplates[].template.clustering.enabled` | boolean | — | — | — | — |
| `layerTemplates[].template.clustering.maxClusterRadius` | number | — | — | — | — |
| `layerTemplates[].template.clustering.style` | object | — | — | — | How the clusters of these layers are drawn: the same keys as a layer configuration's `clustering.style`. |
| `layerTemplates[].template.data` | object | — | — | — | — |
| `layerTemplates[].template.data.directory` | string | — | — | — | — |
| `layerTemplates[].template.geometry` | string | — | — | "polygon" \| "line" \| "point" \| "multipolygon" | — |
| `layerTemplates[].template.styles` | object | — | — | — | — |
| `layerTemplates[].template.styles.available` | array | — | — | — | — |
| `layerTemplates[].template.styles.default` | string | — | — | — | — |
| `layerTemplates[].template.styles.directory` | string | — | — | — | — |
| `layerTemplates[].template.table` | object | — | — | — | — |
| `layerTemplates[].template.table.enabled` | boolean | — | — | — | — |
| `layerTemplates[].template.zIndex` | number | — | — | — | — |
| `layerTemplates[].templateId` | string | — | — | — | No effect: nothing reads it, no layer refers to a template by its id. A label for whoever reads the file; no longer required. |

## `mapping.schema.json`

_GeoLeaf Data Mapping_

mapping.json — POI data normalization contract consumed by ConfigNormalizer.normalizePoiWithMapping. ALWAYS multi-source: an object of named per-source blocks { <sourceId>: { mapping, ... } }. A single source is simply one block — there is NO special-case top-level form. Each `mapping` is a FLAT object { normalizedField : "rawSourceField" } — keys are normalized GeoLeaf fields with dotted paths allowed (e.g. "id", "title", "location.lat", "attributes.kind"), values are raw source field names (strings).

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |

## `menu.schema.json`

_GeoLeaf Menu_

menu.json — the menu of the interface: its tabs, the functions each one holds, those that stand beside the tabs, the functions of the bottom panel and the settings menu. Names are written in the language of the profile. The menu arranges functions, it never enables one: a module turned off stays absent. What a schema cannot tell — a function no module declares, the same function or the same tab identifier twice — is not judged here.

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `bottom` | array | — | — | — | The functions of the bottom panel, in the order they are shown. |
| `bottom[].function` | string | oui | — | — | The function, as `<module>.<function>`: the identifier of the capability or plugin that declares it, or `core`. |
| `bottom[].icon` | `iconName` | — | — | — | Name of the icon shown instead of the module's own. A name of the list only: neither markup nor an address. |
| `bottom[].label` | `menuName` | — | — | — | Name shown instead of the module's own, in the language of the profile. Plain text. Absent: the module's name, in the language of the interface. |
| `bottom[].separator` | boolean | oui | — | — | A line between two groups of functions. |
| `defaultTab` | `tabId` | — | — | — | Identifier of the tab open at start-up. Absent, or naming a tab that is not shown: the first tab shown. |
| `main` | array | — | — | — | The functions that stand beside the tabs, one press away whichever tab is open, in the order they are shown. For one or two functions used most: a phone counts them among its five buttons. |
| `main[].function` | string | oui | — | — | The function, as `<module>.<function>`: the identifier of the capability or plugin that declares it, or `core`. |
| `main[].icon` | `iconName` | — | — | — | Name of the icon shown instead of the module's own. A name of the list only: neither markup nor an address. |
| `main[].label` | `menuName` | — | — | — | Name shown instead of the module's own, in the language of the profile. Plain text. Absent: the module's name, in the language of the interface. |
| `settings` | array | — | — | — | The functions of the settings menu, in the order they are shown. |
| `settings[].function` | string | oui | — | — | The function, as `<module>.<function>`: the identifier of the capability or plugin that declares it, or `core`. |
| `settings[].icon` | `iconName` | — | — | — | Name of the icon shown instead of the module's own. A name of the list only: neither markup nor an address. |
| `settings[].label` | `menuName` | — | — | — | Name shown instead of the module's own, in the language of the profile. Plain text. Absent: the module's name, in the language of the interface. |
| `settings[].separator` | boolean | oui | — | — | A line between two groups of functions. |
| `tabs` | array | oui | — | — | The tabs, in the order they are shown. |
| `tabs[].icon` | `iconName` | — | — | — | Name of the tab's icon. A name of the list only: neither markup nor an address. |
| `tabs[].id` | `tabId` | oui | — | — | Stable identifier of the tab: lowercase letters, digits and hyphens, unique in the file. |
| `tabs[].items` | array | oui | — | — | The functions of the tab and the separators between them, in the order they are shown. |
| `tabs[].items[].function` | string | oui | — | — | The function, as `<module>.<function>`: the identifier of the capability or plugin that declares it, or `core`. |
| `tabs[].items[].icon` | `iconName` | — | — | — | Name of the icon shown instead of the module's own. A name of the list only: neither markup nor an address. |
| `tabs[].items[].label` | `menuName` | — | — | — | Name shown instead of the module's own, in the language of the profile. Plain text. Absent: the module's name, in the language of the interface. |
| `tabs[].items[].separator` | boolean | oui | — | — | A line between two groups of functions. |
| `tabs[].label` | `menuName` | — | — | — | Name of the tab, in the language of the profile. Plain text. Absent: the core's name, in the language of the interface, for the identifiers `explore`, `observe`, `map`, `analyze`, `access`, `edit`, `capture`, `workshop`, `field`, `tools` and `share`; the identifier itself for any other. |

## `profile.schema.json`

_GeoLeaf Profile_

profile.json — core profile metadata and configuration. UI, basemaps, search and table config live in separate files referenced via the Files section. Strict schema (PRF-SCHEMA, Profile Contract v1): additionalProperties:false on fixed-shape objects, _comment* tolerated. modules.<id> blocks stay open (plugin-owned, INV-CONFIG).

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `bundleFile` | string | — | — | — | INJECTÉE PAR LE BUILD, jamais écrite à la main : nom du bundle de configuration agrégé, déposé à côté de ce fichier par l'étape de groupage. ⚠️ Elle n'existe que dans les profils DÉPLOYÉS ; un profil de `profiles/` qui la porte est le signe qu'un artefact a été recopié vers la source. Déclarée ici parce que le schéma est `additionalProperties: false` et que le profil déployé doit valider — sans quoi le build produit, à chaque exécution, un artefact que le schéma du dépôt interdit. |
| `description` | string | — | — | — | Profile description. |
| `displayLabel` | string | — | — | — | Short label shown in the profile switcher (capability `profile-switcher`). Optional — falls back to `label`, then to the profile id. Kept separate from `label` because the latter is descriptive ('Réseau ferroviaire France') where a selector needs to be terse ('France Rail'). |
| `Files` | object | — | — | — | Relative paths to companion config files loaded at startup (profile layout v2: config/core/*.json + config/plugins/<moduleId>.json). |
| `Files.basemapsFile` | string | — | — | — | Path to the basemaps file (layout v2: config/core/basemaps.json). |
| `Files.featuresFile` | string | — | — | — | Path to the core features file (mapOptions…) — spread at the merged profile root (layout v2: config/core/features.json). |
| `Files.layersFile` | string | — | — | — | Path to the layers registry (layout v2: config/core/layers.json). |
| `Files.mappingFile` | string | — | — | — | Path to the POI data normalization mapping (multi-source named blocks — layout v2: config/core/mapping.json). Consumed by ConfigNormalizer for layers declaring data.mapping. |
| `Files.menuFile` | string | — | — | — | Path to the menu file (layout v2: config/core/menu.json): the tabs of the interface and the functions each one holds. |
| `Files.modules` | object | — | — | — | Module id -> plugin config file path (layout v2: config/plugins/<moduleId>.json). Each file content is merged into modules.<id> (Plugin Contract v1, INV-CONFIG). |
| `Files.themesFile` | string | — | — | — | Path to the themes file (layout v2: config/core/themes.json). |
| `Files.uiFile` | string | — | — | — | Path to the UI config file (layout v2: config/core/ui.json). |
| `geojson` | object | — | — | — | Holds the former `geojson.layers`. |
| `geojson.layers` | array | — | — | — | Former place of the layers, read after `geojsonLayers`. Write the file named by `Files.layersFile`. |
| `geojsonLayers` | array | — | — | — | Former place of the layers, read before the file named by `Files.layersFile`. Write that file. |
| `icon` | string | — | — | — | Emoji of the profile, harvested into `data.availableProfiles` and returned by `GeoLeaf.ProfileSwitcher.list()`. The selector does not draw it: an option holds text only, and a screen reader spelled the emoji out. Optional. |
| `id` | string | oui | — | — | Unique profile identifier. Must match the directory name. |
| `label` | string | — | — | — | Human-readable profile label. |
| `listed` | boolean | — | `true` | — | Whether the profile appears in the profile switcher (capability `profile-switcher`). `false` keeps it deployed and bootable — by `localStorage['gl-profile']` or the `profile` boot option — but out of the list: a test bench, a profile being written. Read at deploy time, when `data.availableProfiles` is harvested. The active profile (`data.activeProfile`) must stay listed. |
| `listOrder` | integer | — | — | — | Position of the profile in the profile switcher, ascending. Optional — profiles without it come after those that have it, by id. Read at deploy time, when `data.availableProfiles` is harvested. |
| `map` | object | oui | — | — | Map view configuration. Required, with the extent the map starts on: `bounds`, or `center` with `zoom` - the core creates no map without one. |
| `map.bounds` | array | — | — | — | Geographic bounds [[south, west], [north, east]], in degrees: latitudes within ±90, longitudes within ±360. |
| `map.boundsMargin` | number | — | — | — | — |
| `map.center` | array | — | — | — | Starting centre [latitude, longitude], in degrees. |
| `map.id` | string | — | — | — | Alias of `target`, read only when `target` is absent. |
| `map.initialMaxZoom` | number | — | — | — | Ceiling on the zoom of the initial framing: a map that starts on an extent - `map.bounds`, or the `view.bounds` of the start theme - never frames closer than this zoom. Only a declared key caps. It caps neither the user's zoom (`maxZoom` does) nor a later theme switch, and has no effect when the map starts on a centre and a zoom. |
| `map.maxPitch` | number | — | — | — | Maximum map pitch in degrees (0-85). MapLibre default: 60. |
| `map.maxZoom` | number | — | — | — | — |
| `map.minZoom` | number | — | — | — | — |
| `map.padding` | oneOf | — | — | — | Map padding in pixels - array [horizontal, vertical] (left and right, then top and bottom; only the first two numbers are read) or object {top, right, bottom, left}, an edge it does not name being 0. |
| `map.padding.bottom` | number | — | — | — | — |
| `map.padding.left` | number | — | — | — | — |
| `map.padding.right` | number | — | — | — | — |
| `map.padding.top` | number | — | — | — | — |
| `map.positionFixed` | boolean | — | — | — | — |
| `map.sky` | object | — | — | — | Sky, horizon and fog of the tilted map, the default of every basemap: replaces the `sky` of the basemap style and is put back after each basemap switch. Constant values only. With a sky the engine fogs the ground even without a 3D terrain: `fogGroundBlend: 1` keeps it clear. |
| `map.sky.atmosphereBlend` | number | — | — | — | Blend of the atmosphere seen from far out (`atmosphere-blend`). Engine default: 0.8. |
| `map.sky.fogColor` | string | — | — | — | Color of the fog (`fog-color`). Engine default: `#ffffff`. |
| `map.sky.fogGroundBlend` | number | — | — | — | Where the fog starts on the ground (`fog-ground-blend`): 0 at the camera, 1 at the horizon - no fog on the ground. Engine default: 0.5. |
| `map.sky.horizonColor` | string | — | — | — | Color of the horizon (`horizon-color`). Engine default: `#ffffff`. |
| `map.sky.horizonFogBlend` | number | — | — | — | Blend of the fog into the horizon (`horizon-fog-blend`). Engine default: 0.8. |
| `map.sky.skyColor` | string | — | — | — | Color of the sky (`sky-color`). Engine default: `#88C6FC`. |
| `map.sky.skyHorizonBlend` | number | — | — | — | Blend of the sky into the horizon (`sky-horizon-blend`). Engine default: 0.8. |
| `map.target` | string | — | — | — | Id of the HTML element that hosts the map, without `#` - it is resolved with `document.getElementById`, not as a CSS selector. Read by `GeoLeaf.boot()`; absent, the boot looks for `geoleaf-map`. `GeoLeaf.mount()` hosts the map in the element it is given and does not read this key. |
| `map.zoom` | number | — | — | — | — |
| `modules` | object | — | — | — | Configuration blocks keyed by module id — in-core capabilities such as `offline`, and plugins (Plugin Contract v1, INV-CONFIG). Every block stays additionalProperties:true: the schema does not describe its keys. A block is named below only if something reads it. For a plugin block, neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.cluster` | object | — | — | — | In-core clustering capability. Only `style` is described here; the other keys (`enabled`, `clustering`, `clusterRadius`, `disableClusteringAtZoom`, `clusterStrategy`, `clusterStrategies`) are listed in the configuration reference. |
| `modules.cluster.style` | object | — | — | — | How clusters are drawn. A layer's `clustering.style` overrides it key by key. |
| `modules.cluster.style.blur` | number | — | — | — | Blur of the disc and its outline: above 0, the edge fades out. Default: 0. |
| `modules.cluster.style.color` | string | — | — | — | Outline colour, for the steps that declare none. Default: #ffffff. |
| `modules.cluster.style.fillOpacity` | number | — | — | — | Opacity of the disc. Default: 1. |
| `modules.cluster.style.label` | object | — | — | — | The number drawn on the cluster. Same keys as a layer's labels. Its font is not a key: it comes from the basemap's glyph server. |
| `modules.cluster.style.label.buffer` | object | — | — | — | Halo around the number. |
| `modules.cluster.style.label.buffer.color` | string | — | — | — | Colour of the halo. Default: #ffffff. |
| `modules.cluster.style.label.buffer.enabled` | boolean | — | — | — | Draws the halo. Default: false. |
| `modules.cluster.style.label.buffer.sizePx` | number | — | — | — | Width of the halo in pixels. Default: 2. |
| `modules.cluster.style.label.color` | string | — | — | — | Colour of the number. Keep it readable on every step's `fillColor`. Default: #333333. |
| `modules.cluster.style.label.font` | object | — | — | — | — |
| `modules.cluster.style.label.font.sizePt` | number | — | — | — | Size of the number in points. Default: 9, which is 12 px. |
| `modules.cluster.style.opacity` | number | — | — | — | Outline opacity. Default: 1. |
| `modules.cluster.style.steps` | array | — | — | — | Look by number of points: each step applies from its `from` on, in strictly increasing order, the first at 0. Replaced as a whole. Default: three steps, at 0, 100 and 750 points. |
| `modules.cluster.style.steps[].color` | string | — | — | — | Outline colour of this step. Absent: the style's `color`. |
| `modules.cluster.style.steps[].fillColor` | string | oui | — | — | Colour of the disc. |
| `modules.cluster.style.steps[].from` | integer | oui | — | — | Number of points from which the step applies. 0 for the first step. |
| `modules.cluster.style.steps[].radius` | number | oui | — | — | Radius of the disc in pixels. The outline adds its own width around it. |
| `modules.cluster.style.weight` | number | — | — | — | Outline width in pixels. A wide and translucent one draws a halo. Default: 2. |
| `modules.editor` | object | — | — | — | Read by @geoleaf-plugins/editor, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.elevation-profile` | object | — | — | — | Read by @geoleaf-plugins/elevation-profile, whose README lists its keys. Elevation tiles it cannot use — an address that is not https, no attribution — are refused and reported, never replaced in silence; a misspelled key is silently ignored. |
| `modules.geocoding` | object | — | — | — | Read by @geoleaf-plugins/geocoding, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.guided-tour` | object | — | — | — | Read by @geoleaf-plugins/guided-tour, whose README lists its keys. `enabled: false` takes away the question of the first visit and the function of the settings. A misspelled key is silently ignored. |
| `modules.guided-tour.steps` | array | — | — | — | What the profile changes in the steps of the tour, applied in order. An entry names a function of the interface. Its texts are in the language of the profile; markup is dropped. |
| `modules.guided-tour.steps[].action` | string | — | `"replace"` | "replace" \| "add" \| "remove" \| "open" | `replace` puts this step in place of those about the function, `add` puts it after them, `remove` takes them away, `open` puts it first in the short chapter: what the map is about. |
| `modules.guided-tour.steps[].chapter` | string | — | `"tools"` | "essentials" \| "map" \| "profiles" \| "themes" \| "find" \| "cards" \| "routes" \| "relief" \| "table" \| "tools" \| "time" \| "share" \| "settings" | The chapter of the step when none speaks about the function yet. |
| `modules.guided-tour.steps[].function` | string | oui | — | — | The id of the function, as a menu file writes it; a function of the host application too. |
| `modules.guided-tour.steps[].text` | string | — | — | — | What the step says. Needed unless `action` is `remove`. |
| `modules.guided-tour.steps[].title` | string | — | — | — | The title of the step. Needed unless `action` is `remove`. |
| `modules.isochrone` | object | — | — | — | Read by @geoleaf-plugins/isochrone, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. ⚠️ A profile is a served file: no key of a routing engine is ever written here, neither in `endpoint` nor elsewhere — it is given at runtime. |
| `modules.measure` | object | — | — | — | Read by @geoleaf-plugins/measure, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.navigation` | object | — | — | — | Read by @geoleaf-plugins/navigation, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.offline` | object | — | — | — | In-core offline capability — modules.offline.{enabled,cache}. Kept additionalProperties:true (opaque to the schema). |
| `modules.offline-ui` | object | — | — | — | One key is read here, by the core's toolbar guard rather than by the plugin: `showButton` (boolean, default false) shows the cache button of @geoleaf-plugins/offline-ui, with `ui.showCacheButton` as legacy fallback. Nothing else in this block is read, and nothing reports a key it does not know. |
| `modules.position-share` | object | — | — | — | Read by @geoleaf-plugins/position-share, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.print` | object | — | — | — | Read by @geoleaf-plugins/print, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.routing` | object | — | — | — | Read by @geoleaf-plugins/routing, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. ⚠️ `labelField` names a feature property that must ALSO appear in the `payloadFields` of the `action` widget declaring the entry-point button: the two are a cross-file rule no schema expresses, and a profile valid on both sides can still render a panel with no destination name. |
| `modules.spatial-join` | object | — | — | — | Read by @geoleaf-plugins/spatial-join, whose README lists its keys. A join it cannot run is refused and reported (`GeoLeaf.SpatialJoin.getReport`), never dropped in silence; a misspelled key outside `joins` is silently ignored. |
| `modules.studio` | object | — | — | — | Read by @geoleaf-plugins/studio, the in-app profile editor, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.table` | object | — | — | — | Read by @geoleaf-plugins/table, whose README lists its keys. Neither the core nor the plugin reports a key it does not know: a misspelled key is silently ignored. |
| `modules.timeline` | object | — | — | — | Read by @geoleaf-plugins/timeline, whose README lists its keys. The dates themselves are declared on the layers and basemaps, in their `time` block. A value out of range falls back on its default; a misspelled key is silently ignored. |
| `performance` | object | — | — | — | Loading tuning. One key: the three once documented here (`maxConcurrentLayers`, `layerLoadDelay`, `fitBoundsOnThemeChange`) have no reader and are refused. |
| `performance.themeBatchSize` | integer | — | `6` | — | How many layers of a theme are revealed at a time when a theme is applied. Read by the theme applier; absent, 6. |
| `searchIndexFile` | string | — | — | — | INJECTÉE PAR LE BUILD, jamais écrite à la main : nom du fichier qui nomme les objets de chaque thème (`search-index.json`), déposé à côté de ce fichier et demandé à la première recherche. Elle n'existe que dans les profils DÉPLOYÉS, comme `bundleFile`. |
| `version` | string | — | — | — | Profile version (SemVer). |

## `style.schema.json`

_GeoLeaf Layer Style_

Style definition for a GeoLeaf layer (flat format). Used in layers/*/styles/*.json. Strict schema (PRF-SCHEMA, Profile Contract v1). `id` is no longer required (filename acts as id for ~20% of style files). The MapLibre pass-through key is `paint` (kept open); `style.extends` enables style inheritance. Tolerated: `condition` as an alias of `when`, and root-level `paint`/`type` (misplaced). (`labelScale` is NOT a duplicate of `scaleConfig`: same unit, but it gates the labels, not the layer.)

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `classes` | object | — | — | — | Graduated (choropleth) style: class bounds computed on the loaded values of a numeric field — joined or not — and drawn as style rules (a 'no data' rule, then one 'between' rule per class). Exclusive of `styleRules`. Needs the join capability. |
| `classes.colors` | array | oui | — | — | Hex colours painting `fillColor`: one per class, or stops interpolated into as many as needed. |
| `classes.count` | integer | oui | — | — | Classes asked for. Fewer are drawn when the values have fewer distinct values. |
| `classes.decimals` | integer | — | — | — | Decimals in the legend labels. Default: 0 for whole bounds, else 2. |
| `classes.field` | string | oui | — | — | Numeric field classified. |
| `classes.method` | string | oui | — | "quantile" \| "jenks" \| "equal" | quantile: about the same number of features per class; jenks: natural breaks; equal: equal intervals. |
| `classes.noDataColor` | string | — | — | — | Fill of the features without a value. Default: #cccccc. |
| `description` | string | — | — | — | Optional description for this style. |
| `id` | string | — | — | — | Unique identifier for this style (optional — defaults to the file name). |
| `label` | oneOf | — | — | — | — |
| `label.buffer` | object | — | — | — | — |
| `label.buffer.color` | string | — | `"#ffffff"` | — | — |
| `label.buffer.enabled` | boolean | — | `false` | — | — |
| `label.buffer.sizePx` | number | — | `2` | — | — |
| `label.color` | string | — | `"#000000"` | — | — |
| `label.enabled` | boolean | oui | — | — | Enable/disable these labels. |
| `label.field` | string | — | — | — | GeoJSON properties field name to display as label text. |
| `label.font` | object | — | — | — | — |
| `label.font.sizePt` | number | — | `9` | — | Label text size in points, mapped to MapLibre `text-size`. Absent: 12 px, which is 9 pt. It is the only font key: the font stack comes from the loaded map style. |
| `label.maxPitch` | number | — | — | — | Tilt of the map, in degrees, above which these labels are hidden (MapLibre `["pitch"]` in the label layer's filter, engine 6.22 or later). Not `map.maxPitch`, which caps how far the camera tilts. Absent: labels at every tilt. |
| `label.offset` | object | — | — | — | Label placement relative to the feature — LIVE (mapped to MapLibre text-anchor + text-radial-offset by _buildLabelOffsetLayout). Absent, or placement 'center', renders exactly as before: no anchor property is emitted at all. |
| `label.offset.distancePx` | number | — | `12` | — | Gap in CSS pixels between the feature and the nearest edge of the text box; converted to ems of text-size. Ignored when placement is 'center'. Rule of thumb: at least the marker radius plus 3 px, or half the drawn icon height. Below roughly 0.3 x text-size the engine's baseline correction cancels it out. |
| `label.offset.placement` | string | — | `"center"` | "center" \| "top" \| "bottom" \| "left" \| "right" \| "top-left" \| "top-right" \| "bottom-left" \| "bottom-right" | Side the LABEL sits on, NOT the MapLibre anchor (whose vocabulary is the opposite: a label above its feature anchors by its 'bottom'). The renderer holds the conversion table. |
| `label.opacity` | number | — | `1` | — | — |
| `label.visibleByDefault` | boolean | — | — | — | Labels visible on layer load without user action. When set, it WINS over the caller: a plugin asking for its labels (routing's step numbers) is overridden by `false`. When absent, the caller decides — shown if it asks for them, hidden until the user toggles them otherwise. |
| `labelScale` | object | — | — | — | Label visibility by scale range — LIVE feature (isScaleInRange in scale-utils.ts, consumed by labels.ts). minScale/maxScale are scale denominators, same unit as scaleConfig, but scoped to the layer's labels rather than the layer itself — NOT a duplicate. |
| `labelScale.maxScale` | number \| null | — | — | — | — |
| `labelScale.minScale` | number \| null | — | — | — | — |
| `legend` | object | — | — | — | Legend entry for this style. |
| `legend.label` | string | — | — | — | — |
| `proportional` | object | — | — | — | Proportional symbols: one circle per feature whose AREA is proportional to a numeric field (radius = maxRadius x sqrt(value / maxValue)), drawn over the layer. A polygon's circle stands on a point inside it, a point's on the point; lines and vector-tile layers draw none (said in the console). Combines with `classes` or `styleRules`: a rate in classes and a count in circles is the usual pairing. Needs no capability. |
| `proportional.field` | string | oui | — | — | Numeric field the circles size — joined or not. A feature without a positive value draws no circle. |
| `proportional.fillColor` | string | — | — | — | Fill of the circles. Default: #3a6ea5. |
| `proportional.fillOpacity` | number | — | — | — | Fill opacity of the circles. Default: 0.6, so the shape under them stays readable. |
| `proportional.maxRadius` | number | oui | — | — | Radius in pixels of the circle of maxValue. |
| `proportional.maxValue` | number | — | — | — | Value drawn at maxRadius. Default: the largest value loaded when the style is applied. Declared, the scale stays the same whatever the data; a larger value draws a larger circle. |
| `proportional.minRadius` | number | — | — | — | Smallest radius drawn, in pixels, so a small value stays visible. No larger than maxRadius (than the smallest step of radiusByZoom). Default: 0. |
| `proportional.radiusByZoom` | array | — | — | — | Radius in pixels of the circle of maxValue per zoom level, so the circles grow as the map is zoomed in and do not cover each other on a small screen at the overall view. Zooms strictly increasing; between two steps the radius is interpolated linearly, and held beyond the first and the last. Declared, it replaces maxRadius on the map and in the legend, which redraws its circles at the end of every zoom. |
| `proportional.radiusByZoom[].maxRadius` | number | oui | — | — | Radius in pixels of the circle of maxValue at that zoom. |
| `proportional.radiusByZoom[].zoom` | number | oui | — | — | Map zoom of the step. |
| `proportional.strokeColor` | string | — | — | — | Outline of the circles. Default: #ffffff. |
| `proportional.strokeWidth` | number | — | — | — | Outline width in pixels. Default: 1. |
| `scaleConfig` | object | — | — | — | Layer visibility by scale range. Bounds are SCALE DENOMINATORS (the X in 1:X), NOT MapLibre zoom levels — a denominator grows as you zoom OUT, so minScale is the widest view allowed and must be the LARGER number. Optional: omit for no constraint. Consumed by updateLayerVisibilityByZoom via isScaleInRange (scale-utils.ts). Replaces the retired `zoomConfig`, whose minZoom/maxZoom naming led authors to write zoom levels that the engine read as denominators — hiding those layers at every zoom (measured before the rename). |
| `scaleConfig.maxScale` | number \| null | — | — | — | Closest view allowed, as a scale denominator (e.g. 1126 for 1:1 126 ≈ zoom 18 at lat 4°). Hidden when zoomed in past it. null or 0 = no upper bound. |
| `scaleConfig.minScale` | number \| null | — | — | — | Widest view allowed, as a scale denominator (e.g. 4611074 for 1:4 611 074 ≈ zoom 6 at lat 4°). Hidden when zoomed out past it. null or 0 = no lower bound. |
| `style` | `flatStyle` | — | — | — | — |
| `style.casing` | object | — | — | — | Double-line casing effect (thick outline rendered behind the main stroke). |
| `style.casing.color` | string | — | — | — | — |
| `style.casing.dashArray` | string \| null | — | — | — | Dash pattern for the casing, e.g. "2 2". null = solid. |
| `style.casing.enabled` | boolean | — | — | — | — |
| `style.casing.lineCap` | string | — | — | "butt" \| "round" \| "square" | Casing line cap style. |
| `style.casing.lineJoin` | string | — | — | "bevel" \| "miter" \| "round" | Casing line join style. |
| `style.casing.opacity` | number | — | — | — | — |
| `style.casing.widthPx` | number | — | — | — | — |
| `style.color` | string | — | — | — | Stroke/line color (hex/CSS). |
| `style.cornerRadius` | number | — | — | — | Polygon layers: distance in metres over which each corner is rounded (MapLibre `fill-rounded-corner-distance`, engine 6.22 or later). 0 or absent: sharp corners. Only the fill is rounded: the outline (`weight`) keeps square corners and hides the rounding unless it is thin or 0. One value per layer: in a style rule it is ignored, with a warning, and the default style's value is kept. A `paint` entry for the same property wins. |
| `style.dashArray` | string \| null | — | — | — | Dash pattern, e.g. "5 10". null = solid line. |
| `style.expressionPaint` | object | — | — | — | Native MapLibre GL paint properties (expression form) passed through as-is. |
| `style.extends` | string | — | — | — | Style id this rule-style inherits from (style inheritance). |
| `style.fillColor` | string | — | — | — | Fill color (hex/CSS). Polygon layers. |
| `style.fillExtrusionBase` | oneOf | — | — | — | Fill-extrusion base height in metres. Default: 0. |
| `style.fillExtrusionColor` | string | — | — | — | Fill-extrusion face color (hex/CSS). Required for fill-extrusion layers. |
| `style.fillExtrusionHeight` | oneOf | — | — | — | Fill-extrusion height in metres. Number = fixed value, string = feature field name. Required for fill-extrusion layers. |
| `style.fillExtrusionOpacity` | number | — | — | — | Fill-extrusion global opacity (0–1). Default: 1.0. |
| `style.fillOpacity` | number | — | — | — | Fill opacity (0–1). |
| `style.hatch` | object | — | — | — | Canvas-based hatch fill pattern. |
| `style.hatch.angleDeg` | number \| null | — | — | — | — |
| `style.hatch.enabled` | boolean | — | — | — | — |
| `style.hatch.renderMode` | string | — | — | "overlay" \| "pattern_only" | — |
| `style.hatch.spacingPx` | number | — | — | — | — |
| `style.hatch.stroke` | object | — | — | — | — |
| `style.hatch.stroke.color` | string | — | — | — | — |
| `style.hatch.stroke.opacity` | number | — | — | — | — |
| `style.hatch.stroke.widthPx` | number | — | — | — | — |
| `style.hatch.type` | string | — | — | — | — |
| `style.lineCap` | string | — | — | "butt" \| "round" \| "square" | Line cap style. |
| `style.lineJoin` | string | — | — | "bevel" \| "miter" \| "round" | Line join style. |
| `style.opacity` | number | — | — | — | Stroke opacity (0–1). |
| `style.paint` | object | — | — | — | Native MapLibre GL paint properties passed through as-is. Keys are MapLibre property names (e.g. "fill-color", "circle-radius"). |
| `style.radius` | number | — | — | — | Circle radius in pixels. Point layers. |
| `style.shape` | string | — | — | "circle" | Point shape. ONLY "circle" is supported. The key is currently inert — nothing reads it — and is kept as a reserved extension point. Previously typed as free-form text advertising "square", which the engine never rendered: MapLibre's `circle` layer draws circles only, and a square would require a whole second render path (a `symbol` layer over a generated SDF icon), plus re-implementing taxonomy paint, the pending-sync badge and styleRules on that path. Restricted so the schema stops promising a capability that does not exist. |
| `style.weight` | number | — | — | — | Stroke width in pixels. |
| `styleRules` | array | — | — | — | Data-driven style rules applied in order. First matching rule wins. |
| `styleRules[].label` | string | — | — | — | Optional human-readable rule label. |
| `styleRules[].legend` | object | — | — | — | — |
| `styleRules[].legend.label` | string | — | — | — | — |
| `styleRules[].legend.order` | number | — | — | — | — |
| `styleRules[].style` | `flatStyle` | oui | — | — | — |
| `styleRules[].style.casing` | object | — | — | — | Double-line casing effect (thick outline rendered behind the main stroke). |
| `styleRules[].style.casing.color` | string | — | — | — | — |
| `styleRules[].style.casing.dashArray` | string \| null | — | — | — | Dash pattern for the casing, e.g. "2 2". null = solid. |
| `styleRules[].style.casing.enabled` | boolean | — | — | — | — |
| `styleRules[].style.casing.lineCap` | string | — | — | "butt" \| "round" \| "square" | Casing line cap style. |
| `styleRules[].style.casing.lineJoin` | string | — | — | "bevel" \| "miter" \| "round" | Casing line join style. |
| `styleRules[].style.casing.opacity` | number | — | — | — | — |
| `styleRules[].style.casing.widthPx` | number | — | — | — | — |
| `styleRules[].style.color` | string | — | — | — | Stroke/line color (hex/CSS). |
| `styleRules[].style.cornerRadius` | number | — | — | — | Polygon layers: distance in metres over which each corner is rounded (MapLibre `fill-rounded-corner-distance`, engine 6.22 or later). 0 or absent: sharp corners. Only the fill is rounded: the outline (`weight`) keeps square corners and hides the rounding unless it is thin or 0. One value per layer: in a style rule it is ignored, with a warning, and the default style's value is kept. A `paint` entry for the same property wins. |
| `styleRules[].style.dashArray` | string \| null | — | — | — | Dash pattern, e.g. "5 10". null = solid line. |
| `styleRules[].style.expressionPaint` | object | — | — | — | Native MapLibre GL paint properties (expression form) passed through as-is. |
| `styleRules[].style.extends` | string | — | — | — | Style id this rule-style inherits from (style inheritance). |
| `styleRules[].style.fillColor` | string | — | — | — | Fill color (hex/CSS). Polygon layers. |
| `styleRules[].style.fillExtrusionBase` | oneOf | — | — | — | Fill-extrusion base height in metres. Default: 0. |
| `styleRules[].style.fillExtrusionColor` | string | — | — | — | Fill-extrusion face color (hex/CSS). Required for fill-extrusion layers. |
| `styleRules[].style.fillExtrusionHeight` | oneOf | — | — | — | Fill-extrusion height in metres. Number = fixed value, string = feature field name. Required for fill-extrusion layers. |
| `styleRules[].style.fillExtrusionOpacity` | number | — | — | — | Fill-extrusion global opacity (0–1). Default: 1.0. |
| `styleRules[].style.fillOpacity` | number | — | — | — | Fill opacity (0–1). |
| `styleRules[].style.hatch` | object | — | — | — | Canvas-based hatch fill pattern. |
| `styleRules[].style.hatch.angleDeg` | number \| null | — | — | — | — |
| `styleRules[].style.hatch.enabled` | boolean | — | — | — | — |
| `styleRules[].style.hatch.renderMode` | string | — | — | "overlay" \| "pattern_only" | — |
| `styleRules[].style.hatch.spacingPx` | number | — | — | — | — |
| `styleRules[].style.hatch.stroke` | object | — | — | — | — |
| `styleRules[].style.hatch.stroke.color` | string | — | — | — | — |
| `styleRules[].style.hatch.stroke.opacity` | number | — | — | — | — |
| `styleRules[].style.hatch.stroke.widthPx` | number | — | — | — | — |
| `styleRules[].style.hatch.type` | string | — | — | — | — |
| `styleRules[].style.lineCap` | string | — | — | "butt" \| "round" \| "square" | Line cap style. |
| `styleRules[].style.lineJoin` | string | — | — | "bevel" \| "miter" \| "round" | Line join style. |
| `styleRules[].style.opacity` | number | — | — | — | Stroke opacity (0–1). |
| `styleRules[].style.paint` | object | — | — | — | Native MapLibre GL paint properties passed through as-is. Keys are MapLibre property names (e.g. "fill-color", "circle-radius"). |
| `styleRules[].style.radius` | number | — | — | — | Circle radius in pixels. Point layers. |
| `styleRules[].style.shape` | string | — | — | "circle" | Point shape. ONLY "circle" is supported. The key is currently inert — nothing reads it — and is kept as a reserved extension point. Previously typed as free-form text advertising "square", which the engine never rendered: MapLibre's `circle` layer draws circles only, and a square would require a whole second render path (a `symbol` layer over a generated SDF icon), plus re-implementing taxonomy paint, the pending-sync badge and styleRules on that path. Restricted so the schema stops promising a capability that does not exist. |
| `styleRules[].style.weight` | number | — | — | — | Stroke width in pixels. |
| `styleRules[].when` | `styleCondition` | — | — | — | — |
| `styleRules[].when.all` | array | — | — | — | Compound AND condition. |
| `styleRules[].when.field` | string | — | — | — | Feature property path, e.g. "properties.type". |
| `styleRules[].when.operator` | string | — | — | "==" \| "===" \| "eq" \| "!=" \| "!==" \| "neq" \| ">" \| ">=" \| "<" \| "<=" \| "contains" \| "startsWith" \| "endsWith" \| "in" \| "notIn" \| "between" | Comparison operator. |
| `styleRules[].when.value` | — | — | — | — | Value to compare against. Can be string, number, boolean, or array (for in/notIn/between). |

## `themes.schema.json`

_GeoLeaf Themes_

themes.json — layer visibility presets (themes) for a GeoLeaf profile. Strict schema (PRF-SCHEMA, Profile Contract v1). Note: the canonical default-theme key is the root-level `defaultTheme`; the legacy/typo `config.defautTheme` is tolerated.

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `config` | object | — | — | — | Global theme configuration. |
| `config.defautTheme` | string | — | — | — | LEGACY/TYPO of defaultTheme (present in one profile), read when the root-level defaultTheme names no theme of the list. Use the root-level defaultTheme. |
| `config.primaryThemes` | object | — | — | — | — |
| `config.primaryThemes.enabled` | boolean | — | — | — | Show primary themes UI. |
| `config.primaryThemes.position` | string | — | — | "top-map" \| "top-layermanager" | No effect: nothing reads it, the primary themes control has one place. Still accepted so that existing profiles stay valid. |
| `config.secondaryThemes` | object | — | — | — | — |
| `config.secondaryThemes.enabled` | boolean | — | — | — | Show secondary themes UI. |
| `config.secondaryThemes.placeholder` | string | — | — | — | No effect: the map is chosen in a list, which shows no placeholder. Still accepted so that existing profiles stay valid. |
| `config.secondaryThemes.position` | string | — | — | "top-map" \| "top-layermanager" | No effect: nothing reads it, the secondary themes control has one place. Still accepted so that existing profiles stay valid. |
| `config.secondaryThemes.showNavigationButtons` | boolean | — | — | — | No effect: nothing reads it. Still accepted so that existing profiles stay valid. |
| `defaultTheme` | string | — | — | — | ID of the theme active on startup (canonical, root-level). Absent, or naming no theme of the list: the first theme with an id, which also decides the layers loaded at startup. |
| `themes` | array | — | — | — | Theme definitions. |
| `themes[].description` | string | — | — | — | Theme description. |
| `themes[].icon` | string | — | — | — | Emoji or icon name. |
| `themes[].id` | string | oui | — | — | Unique theme identifier. |
| `themes[].label` | string | — | — | — | Display label (defaults to id). |
| `themes[].layers` | array | — | — | — | Layer visibility settings for this theme. |
| `themes[].layers[].id` | string | oui | — | — | Layer ID (must match layers.json). |
| `themes[].layers[].style` | string | — | — | — | Style ID to apply in this theme. |
| `themes[].layers[].visible` | boolean | — | — | — | Layer visibility in this theme. |
| `themes[].type` | string | — | `"secondary"` | "primary" \| "secondary" | Theme type. Affects UI placement. |
| `themes[].view` | object | — | — | — | Where this theme frames the map: `bounds`, or `center` with `zoom`. Activating the theme moves the camera there, before its layers load. When it is the theme the profile starts on, the map starts on it, unless the page address carries a view. Absent: activating the theme leaves the camera where it is, and a profile whose start theme declares none starts on its `map` extent. The navigation limit (`map.positionFixed`) and the padding (`map.padding`) stay the profile's. A legacy root-level `themes.json`, read after the map exists, frames on activation only. |
| `themes[].view.bounds` | array | — | — | — | Extent to fit, [[south, west], [north, east]] - the writing of `map.bounds`. Wins over `center` when both are given and it is usable; an unreadable extent beside a valid `center` and `zoom` yields to them. |
| `themes[].view.center` | array | — | — | — | Point to stand on, [lat, lng] - the writing of `map.center`. Read with `zoom`. |
| `themes[].view.zoom` | number | — | — | — | Zoom level at `center`. |

## `ui.schema.json`

_GeoLeaf UI Config_

ui.json — UI controls, search/filter panel, layer manager and scale configuration. The data table panel config lives in modules.table (plugin-table). The theme selector flag lives in modules.theme-selector (in-core capability). The legend config (showLegend + legendConfig) lives in modules.legend (in-core capability). The share button flag (showShareButton) lives in modules.permalink.share (sub-feature of the in-core permalink capability). Strict schema (PRF-SCHEMA, Profile Contract v1). The real search section key is `searchConfig` (the previous `search` was a never-matched ghost — corrected here). Filter items stay permissive (polymorphic by type).

| Chemin | Type | Requis | Défaut | Valeurs | Description |
| ------ | ---- | ------ | ------ | ------- | ----------- |
| `$schema` | string | — | — | — | — |
| `layerManagerConfig` | object | — | — | — | Layer manager panel configuration. |
| `layerManagerConfig.sections` | array | — | — | — | — |
| `layerManagerConfig.sections[].collapsedByDefault` | boolean | — | — | — | — |
| `layerManagerConfig.sections[].id` | string | oui | — | — | — |
| `layerManagerConfig.sections[].label` | string | — | — | — | — |
| `layerManagerConfig.sections[].order` | number | — | — | — | — |
| `ui` | object | — | — | — | UI control visibility flags and global settings. |
| `ui.interactiveShapes` | boolean | — | — | — | Whether the accuracy circle of the geolocation answers a click. Default false. The layers of the profile do not read it: each has its own `interactiveShape`. |
| `ui.language` | string | — | — | — | — |
| `ui.lineHitTolerance` | oneOf | — | `6` | — | Default, for every layer, of `interaction.lineHitTolerance`: pixels on each side of a line's axis that a click or a hover still lands on the line, through a transparent band drawn under it. `0` or `false`: the drawn stroke only. A layer's own value wins. |
| `ui.openPanel` | string | — | — | — | Panel open when the application starts, on a wide screen: "filters", "layers", "legend", or the id of a panel a plugin registers. Absent: none. |
| `ui.showBars` | boolean | — | — | — | false: the map alone, without header, ribbon nor status bar, for a page that has its own controls and opens the panels through GeoLeaf.UI.openPanel(). The zoom buttons and the credits stay. Default: true. |
| `ui.showBaseLayerControls` | boolean | — | — | — | — |
| `ui.showCacheButton` | boolean | — | — | — | — |
| `ui.showCredentialButton` | boolean | — | — | — | — |
| `ui.showEditor` | boolean | — | — | — | — |
| `ui.showGeocoding` | boolean | — | — | — | Legacy alias of modules.geocoding.showButton (@geoleaf-plugins/geocoding): shows or hides the geocoding button. Read ONLY when modules.geocoding.showButton is absent — the module key wins whenever present. Prefer the module key in a new profile. |
| `ui.showLayerManager` | boolean | — | — | — | — |
| `ui.showMeasure` | boolean | — | — | — | Legacy alias of modules.measure.showButton (@geoleaf-plugins/measure): shows or hides the measure button. Read ONLY when modules.measure.showButton is absent — the module key wins whenever present. Prefer the module key in a new profile. |
| `ui.showPrint` | boolean | — | — | — | Legacy alias of modules.print.showButton (@geoleaf-plugins/print): shows or hides the print button. Read ONLY when modules.print.showButton is absent — the module key wins whenever present. Prefer the module key in a new profile. |
| `ui.syncDocumentLang` | boolean | — | — | — | Publish the resolved language to the page's `<html lang>` attribute. Default true (opt-out). Set false when GeoLeaf is embedded in a host that owns `<html lang>` for its own session — a map mounted in such a host would otherwise rewrite the attribute for the whole page. Does NOT change which language the map itself uses: `ui.language`, `?lang=` and the stored preference resolve exactly as before, only the document attribute stops being written. |
| `ui.theme` | string | — | — | "light" \| "dark" \| "auto" | — |

