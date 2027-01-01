# Profils GeoLeaf — contrat intégrateur

> Version : 1.1.0 · Mise à jour : 2026-12-22
> Un profil = un métier ou un client, avec ses données. Référence complète : `docs/reference/GEOLEAF-JS_GUIDE_CONFIGURATIONS_COMPLET.md`.

## Arborescence d'un profil (layout v2)

```
profiles/
├── geoleaf.config.json               ← config racine : profil actif, debug, branding, PWA
├── schemas/                          ← schémas JSON (validation : npm run validate:profiles)
└── {profile-id}/
    ├── profile.json                  ← identité (id, label, description, version) + map + manifeste Files
    ├── LICENSE-DATA.md               ← licences des données embarquées
    ├── config/
    │   ├── core/                     ← configuration du cœur
    │   │   ├── themes.json           ← presets de visibilité des couches, et vue cadrée par thème (`view`)
    │   │   ├── layers.json           ← registre des couches
    │   │   ├── basemaps.json         ← fonds de carte
    │   │   ├── ui.json               ← UI + searchConfig + layerManagerConfig + scaleConfig
    │   │   ├── features.json         ← mapOptions (clustering → modules.cluster)
    │   │   ├── menu.json             ← onglets, fonctions et réglages de l'interface
    │   │   └── mapping.json          ← correspondance des champs d'une source, au besoin
    │   └── plugins/                  ← un fichier par capacité ou plugin configuré
    │       ├── taxonomy.json         ← = bloc modules.taxonomy : catégories, sous-catégories, icônes
    │       ├── offline.json          ← = bloc modules.offline (hors ligne, moteur du core)
    │       ├── editor.json           ← = bloc modules.editor
    │       └── geocoding.json        ← = bloc modules.geocoding (@geoleaf-plugins/geocoding)
    ├── layers/{layer-id}/            ← par couche : {id}_config.json + styles/ + data/
    └── icons/                        ← sprites SVG du profil
```

Le fichier `profile.json` est le **seul nom imposé**. Tous les autres chemins sont déclarés
dans son manifeste `Files` (`themesFile`, `layersFile`, `basemapsFile`,
`uiFile`, `featuresFile`, `menuFile`, `mappingFile`, `modules.{moduleId}`), relatifs au dossier du profil.

Le nom d'un fichier plugin est l'**id de module** du Plugin Contract v1 (`offline`,
`geocoding`, `editor`, `print`, `measure`, `cog`…), pas le nom du package npm. Le core ne
valide pas le contenu de ces fichiers : chaque bloc appartient au plugin (INV-CONFIG).

## Chargement au runtime

1. `geoleaf.config.json` → `data.activeProfile` désigne le profil à charger.
2. `profile.json` est chargé.
3. **Déploiement** : si `profile.json` déclare `bundleFile`, le runtime charge
   `profile-bundle.json` en un seul fetch (sections core + features + modules + configs
   couches, fusionnées au build par `scripts/lib/bundle-profiles.cjs`).
4. **Sinon (cascade)** : les fichiers du manifeste `Files` sont chargés en parallèle,
   puis les configs de couches.

## ⚠️ Éditer un profil déployé (`deploy/`)

Dans `deploy/`, chaque profil contient un `profile-bundle.json` pré-généré **qui prime
sur les fichiers de section** : modifier `config/core/ui.json` à la main n'aura aucun
effet tant que le bundle est présent. Deux échappatoires :

- **supprimer `profile-bundle.json`** (et l'entrée `bundleFile` de `profile.json`) — le
  runtime bascule automatiquement sur la cascade de fichiers ; ou
- **activer `debug: true`** dans `geoleaf.config.json` — le bundle est ignoré et la
  cascade est chargée (édition à chaud sans rebuild).

Un profil créé à la main en multi-fichiers (sans bundle) fonctionne nativement — aucun
script de build n'est nécessaire côté intégrateur.

## Les cinq profils de démonstration

Le dépôt livre cinq profils, que le sélecteur montre dans cet ordre (`listOrder`). Ce sont des
vitrines du modèle de profil, pas la cible du produit : chacun croise des données publiques
ouvertes pour montrer ce qu'un profil sait déclarer.

| Profil      | Titre                          | Ce qu'il montre                                                                                                                                     |
| ----------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reunion`   | La Réunion — une île verticale | relief et espaces protégés, randonnée, électricité, risques et climat, société, transports, éclairage public                                        |
| `guyane`    | Guyane — l'Amazonie française  | territoire et accès, démographie de 1968 à 2025, animée, forêt et biodiversité, énergie, espace et tourisme                                         |
| `metropole` | La France en transitions       | énergie, mobilités, climat et risques, bâti, territoires, tourisme, sentiers de la chaîne des Puys ; Nantes en photos aériennes depuis 1950, animée |
| `europe`    | L'Europe des transitions       | énergie, climat, économie et société, transport et tourisme, pays par pays, animés année par année ; dix ans d'incendies au mois                    |
| `monde`     | La planète en direct           | séismes et feux en direct, climat, énergie, sites classés, population ; températures, CO₂, forêt et sites classés, animés année par année           |

`metropole` est le profil actif (`data.activeProfile`). Les règles que ces cinq profils tiennent, et
qu'un profil neuf gagne à tenir :

- **Un thème montre un croisement** : deux sources, une table jointe à des contours, ou une série
  dans le temps. Le thème par défaut reste léger.
- **Une série dans le temps est UNE carte, avec la frise** : une couche porte toutes ses dates (`time`),
  jamais un thème par année. Ses contours se lisent dans le dossier de la couche qui les porte déjà.
- **Poids** : un profil déployé pèse au plus 20 Mo. Une grosse couche passe en FlatGeobuf ou en
  tuiles vectorielles ; une table nationale est filtrée à la source.
- **Direct** : une couche en direct démarre sur un instantané embarqué et passe au direct après le
  démarrage. Aucune source tierce n'est dans le chemin de démarrage, et une adresse n'est déclarée
  que si elle répond avec CORS ouvert.
- **Licences** : chaque couche déclare `data.licence` et `data.attribution`, reprises par le crédit
  de la carte ; le `LICENSE-DATA.md` du profil les liste couche par couche, avec le millésime, la
  date d'extraction et les étapes de préparation de chaque instantané. Une donnée dérivée d'une
  source sous ODbL ou CC BY-SA est publiée sous la même licence.
- **Aucune donnée personnelle** n'entre dans un profil.
- **Masquer un profil** : `listed: false` dans son `profile.json` le garde déployé et démarrable,
  hors de la liste du sélecteur. Le profil actif doit rester listé. Aucun des profils livrés
  n'est masqué.
- **Garder un profil pour l'interne** : un dossier dont le nom commence par `_` n'entre dans aucune
  variante. `_reference` liste tous les paramètres ; `_banc` porte une couche de chaque sorte (lignes,
  tuiles vectorielles, GeoTIFF, correspondance de champs, saisie) pour les tests de bout en bout. Il est
  compilé dans `deploy/bench/`, à côté des variantes, et s'ouvre sur les serveurs de développement par
  l'adresse `/banc`.

Ce que ces profils n'embarquent pas, par choix : la production électrique en direct de la Réunion
et de la Guyane, le prix au m² à la Réunion, la perte de couvert forestier en Guyane (le fichier
source ne se lit pas par plages d'octets) et les hébergements de Guyane (source vide pour le
département).

## Validation

- **Au boot** : contrôle structurel léger embarqué (`id`, types critiques) — voir
  `docs/reference/GUIDE_VALIDATION_PROFILS.md`.
- **En dev / CI** : `npm run validate:profiles` (AJV, les schémas de `schemas/`).

## Règles

- `profiles/` est la **source unique** des profils — `deploy/` est généré, ne jamais
  l'éditer pour un changement durable.
- Les données volumineuses (GeoJSON, FlatGeobuf) restent dans
  `layers/{id}/data/` : elles sont chargées à la demande et ne doivent **jamais** entrer dans un
  fichier de configuration ni dans le bundle.
- `mapping.json` se déclare par `Files.mappingFile` et sert les couches dont la source nomme ses champs autrement.
