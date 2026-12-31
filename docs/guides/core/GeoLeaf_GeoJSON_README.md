# GeoLeaf — Module GeoJSON (module interne)

**Version** : celle de `@geoleaf/core` (`npm run versions:check`)
**Fichiers (monorepo)** : `packages/core/src/kernel/geojson/`

---

> **Le module est interne ; sa façade, `GeoLeaf.GeoJSON`, est publique** — globale uniquement,
> pas un export ESM nommé (voir la [référence d'API](../../../packages/core/docs/API_REFERENCE.md)).
> Les couches se déclarent dans le profil : `layers.json` en dresse la liste, et chaque entrée
> pointe le fichier de configuration de sa couche.

---

## 1. Rôle fonctionnel

Le module GeoJSON (`kernel/geojson/`) gère en interne :

- le chargement des couches déclarées dans le registre du profil (`config/core/layers.json`) ;
- le rendu MapLibre GL (polygones, lignes, points, clusters) via sources et layers natifs ;
- la synchronisation avec le `LayerManager` pour la légende ;
- les popups unifiés compatibles avec le système POI ;
- le clustering natif MapLibre via `clusterMaxZoom` et `clusterRadius` sur les sources GeoJSON ;
- l'aiguillage des tuiles vectorielles vers la capacité `capabilities/vector-tiles/`, et des couches de greffon ;
- le traitement différé en Web Worker (`geojson-worker.ts`) pour les grands jeux de données.

Ce module est initialisé automatiquement lors du chargement du profil. **Aucun appel explicite n'est requis depuis le code applicatif.**

### Architecture interne

```
kernel/geojson/
├── core.ts                    // Agrégateur principal, délègue aux sous-modules
├── core-types.ts              // Types d'exécution (état, adaptateur, carte native)
├── shared.ts                  // État partagé et constantes
├── style-resolver.ts          // Évaluation styleRules, buildLayerOptions
├── style-operators.ts         // STYLE_OPERATORS
├── layer-config-manager.ts    // Résolution de la config d'une couche
├── layers-public-api.ts       // La façade GeoLeaf.Layers
├── layers/                    // Store, style, visibilité, intégration légende
├── loader/                    // Chargement (profile, single-layer, data, clustering-normalize, ogc-api…)
├── feature-interaction.ts     // Clic / survol sur une feature
├── feature-validator.ts       // Validation de features
├── geojson-filter.ts          // getFeatures et son filtrage
├── geojson-worker.ts          // Web Worker pour traitement async
├── worker-manager.ts          // Gestion du cycle de vie du worker
├── visibility-manager.ts      // État de visibilité par couche
└── geojson-utils.ts           // Utilitaires (validateFeature, calculateBounds, etc.)
```

> L'arbre ci-dessus ne nomme que les modules principaux. L'arbre complet et gaté est
> [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), régénéré par `npm run docs:tree`.

---

## 2. Déclarer une couche

`Files.layersFile` de `profile.json` nomme la liste, `config/core/layers.json` :

```json
{
    "layers": [{ "id": "itineraires", "configFile": "layers/itineraires/itineraires_config.json" }]
}
```

Chaque couche a son fichier de configuration :

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "itineraires",
    "label": "Itinéraires touristiques",
    "geometry": "polyline",
    "data": { "directory": "data", "file": "itineraires.geojson" },
    "styles": { "directory": "styles", "default": "default.json" }
}
```

Le schéma `profiles/schemas/layer-config.schema.json` est fermé : une clé inconnue est refusée. La liste des clés est
[`PROFILE_SCHEMA_REFERENCE.md`](../../reference/PROFILE_SCHEMA_REFERENCE.md), section `layer-config.schema.json`, générée
par `npm run gen:profile-schema`.

---

## 3. API publique de gestion des couches

La visibilité d'une couche passe par `GeoLeaf.Layers` :

```js
// Masquer une couche
GeoLeaf.Layers.setVisibility("itineraires", false, "user");

// Afficher une couche
GeoLeaf.Layers.setVisibility("itineraires", true, "user");

// Lister les couches chargées
const layers = GeoLeaf.GeoJSON.getAllLayers();
```

Le troisième argument nomme qui décide : `user`, `theme`, `zoom` ou `system`.

`GeoLeaf.Legend.setLayerVisibility()` ne montre ou ne masque que le bloc de la couche dans la légende : la
carte ne change pas.

Voir la [documentation `GeoLeaf.Legend`](../../../packages/core/docs/legend/GeoLeaf_Legend_README.md) pour l'API complète.

---

## 4. Intégration avec `geoleaf.config.json`

Les défauts de clustering **globaux** se déclarent dans le bloc `modules.cluster` :

```json
{
    "modules": {
        "cluster": {
            "enabled": true,
            "clustering": true,
            "clusterRadius": 80,
            "disableClusteringAtZoom": 14
        }
    }
}
```

> Ce sont des **défauts** : une couche les surcharge par son propre bloc `clustering`. Le dessin des
> clusters — couleurs, tailles, contour, nombre — se règle de même, sous la clé `style` de l'un ou
> de l'autre.
> Table complète et gatée : [`docs/specs/capacites/cluster.md`](../../specs/capacites/cluster.md) §Configuration.

---

## 5. Géométries supportées

| Type Geometry     | Rendu MapLibre         | Style Config | Clustering |
| ----------------- | ---------------------- | ------------ | ---------- |
| `Point`           | `circle` layer         | `style`      | ✅ Oui     |
| `LineString`      | `line` layer           | `style`      | ❌ Non     |
| `Polygon`         | `fill` + `line` layers | `style`      | ❌ Non     |
| `MultiPoint`      | `circle` layer         | `style`      | ✅ Oui     |
| `MultiLineString` | `line` layer           | `style`      | ❌ Non     |
| `MultiPolygon`    | `fill` + `line` layers | `style`      | ❌ Non     |

Il n'y a qu'un bloc de style, quelle que soit la géométrie.

---

## 6. Tuiles vectorielles MVT

La capacité `vector-tiles` (`capabilities/vector-tiles/`) ajoute les couches MVT par l'API native de MapLibre :

```json
{
    "id": "admin-boundaries",
    "label": "Limites administratives",
    "geometryType": "polygon",
    "data": {
        "directory": "data",
        "file": "admin.geojson",
        "vectorTiles": {
            "enabled": true,
            "tilesUrl": "https://tiles.example.com/admin/{z}/{x}/{y}.pbf",
            "layerName": "admin",
            "minZoom": 0,
            "maxNativeZoom": 12,
            "maxZoom": 18,
            "interactive": true
        }
    },
    "styles": {
        "directory": "styles",
        "default": "default.json"
    }
}
```

Aucune dépendance tierce requise — MapLibre GL JS supporte nativement le format MVT.

`data.file` est le repli GeoJSON, chargé quand la source de tuiles est refusée : `tilesUrl` doit être une adresse absolue.

---

## 7. Format GeoJSON recommandé

```json
{
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "properties": {
                "id": "poi-001",
                "name": "Parc National",
                "description": "Vue panoramique.",
                "category": "nature"
            },
            "geometry": {
                "type": "Point",
                "coordinates": [-60.68, -32.95]
            }
        }
    ]
}
```

Les popups sont générées automatiquement depuis `properties.name`, `properties.label` ou `properties.title`.

---

## 8. Événements

Les événements sont émis sur `document` :

```js
document.addEventListener("geoleaf:layer:toggle", (event) => {
    console.log(`Couche ${event.detail.layerId} : ${event.detail.visible ? "visible" : "masquée"}`);
});

document.addEventListener("geoleaf:layer:added", (event) => {
    console.log("Couche ajoutée", event.detail);
});
```

La liste complète est dans [`EVENTS_API.md`](../../../packages/core/docs/EVENTS_API.md).

---

## 9. Limites et performances

- Recommandation : 3–5 couches max pour performances optimales
- Au chargement, un message d'information au-delà de 20 couches, un avertissement au-delà de 50
- Pas de limite technique de features, mais surveiller les performances si > 5 000 features/couche
- Utiliser le clustering MapLibre natif pour les couches POI denses
- Le Web Worker (`geojson-worker.ts`) récupère et parse le GeoJSON hors du thread principal, puis le
  rend par tranches ; il ne calcule ni emprise ni filtre. Son URL se règle par
  `GeoLeaf.GeoJSON.setWorkerUrl()` (3.7.0)

---

## 10. Séquence d'initialisation

1. `GeoLeaf.loadConfig({ url, profileId })` charge la config et le profil.
2. Le registre des couches (`config/core/layers.json`) et la configuration de chaque couche sont lus.
3. Les couches sont ajoutées comme sources MapLibre (`map.addSource`) et layers (`map.addLayer`).
4. Les couches sont synchronisées avec la légende.
5. **Aucun appel `GeoLeaf.GeoJSON.*` n'est nécessaire depuis l'application.**

Pour les exemples de configuration de profil avancés, voir
[`GEOJSON_LAYERS_GUIDE.md`](../../../packages/core/docs/geojson/GEOJSON_LAYERS_GUIDE.md) et
[`PROFILE_JSON_REFERENCE.md`](../../../packages/core/docs/PROFILE_JSON_REFERENCE.md).
