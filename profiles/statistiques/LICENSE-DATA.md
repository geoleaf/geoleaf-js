# LICENSE-DATA — profil de démonstration « Statistiques publiques »

> Licences et attributions des jeux de données du profil `profiles/statistiques/`. Chaque fichier
> est un **instantané** daté : le profil ne lit aucune source en direct, pour que la vitrine ne
> dépende ni de la disponibilité d'un tiers ni de ses en-têtes CORS.

Le profil montre la jointure attributaire : une table sans géométrie, jointe à des contours par un
code de territoire, puis classée. Les deux couches portent chacune un couple « contours × table ».

---

## 1. Natural Earth — contours des pays

| Champ           | Valeur                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------- |
| **Source**      | [Natural Earth](https://www.naturalearthdata.com/), `ne_110m_admin_0_countries`               |
| **Licence**     | Domaine public                                                                                |
| **Fichier**     | `layers/pays_esperance_vie/data/pays_esperance_vie.geojson`                                   |
| **Clé**         | `ADM0_A3` — le seul code de pays sans sentinelle `-99` à cette échelle                        |
| **Attribution** | Made with Natural Earth. Free vector and raster map data @ naturalearthdata.com (recommandée) |

Transformation : seules les propriétés `ADM0_A3` et `NAME_FR` sont gardées, coordonnées arrondies à
quatre décimales.

## 2. Our World in Data — espérance de vie

| Champ           | Valeur                                                                       |
| --------------- | ---------------------------------------------------------------------------- |
| **Source**      | [Our World in Data](https://ourworldindata.org/grapher/life-expectancy), CSV |
| **Licence**     | CC BY 4.0                                                                    |
| **Fichier**     | `layers/pays_esperance_vie/data/esperance_vie.csv`                           |
| **Clé**         | `code` (ISO 3166 alpha-3, plus des codes `OWID_*` pour les agrégats)         |
| **Attribution** | Our World in Data — Life expectancy at birth, CC BY 4.0 (obligatoire)        |

Transformation : lignes des années 2000 et suivantes seulement. La table reste **longue** (une ligne
par pays et par année) : la couche en sélectionne une année par `join.where`.

## 3. IGN — contours des départements

| Champ           | Valeur                                                                                |
| --------------- | ------------------------------------------------------------------------------------- |
| **Source**      | IGN, Admin Express COG-CARTO petite échelle (`ADMINEXPRESS-COG-CARTO-PE.LATEST`), WFS |
| **Licence**     | Licence Ouverte 2.0 (Etalab)                                                          |
| **Fichier**     | `layers/departements_pauvrete/data/departements_pauvrete.geojson`                     |
| **Clé**         | `code_insee`                                                                          |
| **Attribution** | © IGN — Admin Express (obligatoire)                                                   |

Transformation : seules les propriétés `code_insee` et `nom_officiel` sont gardées, coordonnées
arrondies à quatre décimales.

## 4. Insee — taux de pauvreté

| Champ           | Valeur                                                                                |
| --------------- | ------------------------------------------------------------------------------------- |
| **Source**      | Insee, Melodi, jeu `DS_FILOSOFI_CC` (Filosofi 2023), export CSV au niveau département |
| **Licence**     | Licence Ouverte 2.0 (Etalab)                                                          |
| **Fichier**     | `layers/departements_pauvrete/data/filosofi_departements.csv`                         |
| **Clé**         | `GEO` (code de département, `2A` et `2B` compris)                                     |
| **Attribution** | Source : Insee, Filosofi 2023 (obligatoire)                                           |

Le fichier est l'export tel que servi (séparateur `;`), toutes mesures comprises, au BOM près, retiré
(le dépôt n'admet aucun fichier UTF-8 avec BOM ; le lecteur CSV l'accepte quand une source le sert) : la couche
sélectionne le taux de pauvreté (`FILOSOFI_MEASURE = PR_MD60`) par `join.where`. La source couvre la
France métropolitaine et La Réunion : les quatre autres départements d'outre-mer des contours
(Guadeloupe, Martinique, Guyane, Mayotte) restent sans valeur, et le rapport de jointure le dit
(`partial`).

---

## Instantané du 08/12/2026

| Fichier                         | Commande                                                                                                                                                                                                           | sha256                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `pays_esperance_vie.geojson`    | `curl -s 'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_110m_admin_0_countries.geojson'`, puis transformation                                                                         | `98d1edf60969fbf6497b48bad7a64338cfa475108b3c2ff3646e1c9a039ac77c` |
| `esperance_vie.csv`             | `curl -s 'https://ourworldindata.org/grapher/life-expectancy.csv?v=1&csvType=full&useColumnShortNames=true'`, puis années ≥ 2000                                                                                   | `e8940cc6203737987b7b4ea9490ab604c57567b8bbae1830e6ed4cdf8d6cd23e` |
| `departements_pauvrete.geojson` | `curl -s 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG-CARTO-PE.LATEST:departement&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326'`, puis transformation | `0f56f74750460888e3142ae94c6b840dc12d7937902e912840eaec96a2939799` |
| `filosofi_departements.csv`     | `curl -s 'https://api.insee.fr/melodi/data/DS_FILOSOFI_CC/to-csv?GEO=DEP' \| sed '1s/^\xEF\xBB\xBF//'`                                                                                                             | `bc223062e365f462ae1329b4ef30ade1f9281f3b23f1e853372bcc9130890a52` |

Vérifier : `sha256sum layers/*/data/*` depuis ce dossier.

---

## Synthèse

| Jeu               | Licence        | Usage commercial |  Attribution   |
| ----------------- | -------------- | :--------------: | :------------: |
| Natural Earth     | Domaine public |        ✅        | ⚠️ Recommandée |
| Our World in Data | CC BY 4.0      |        ✅        |       ✅       |
| IGN Admin Express | LO 2.0         |        ✅        |       ✅       |
| Insee Filosofi    | LO 2.0         |        ✅        |       ✅       |

Les contours sont simplifiés : ce ne sont pas des références géographiques faisant foi. Qui
redistribue ces jeux respecte chacune des licences.
