# LICENSE-DATA — profil de démonstration « Statistiques publiques »

> Licences et attributions des jeux de données du profil `profiles/statistiques/`. Chaque fichier
> est un **instantané** daté : le profil ne lit aucune donnée en direct, pour que la vitrine ne
> dépende ni de la disponibilité d'un tiers ni de ses en-têtes CORS. Seule exception, une image :
> l'estompage du relief (section 6) est demandé en direct au service WMS de la Géoplateforme, et la
> carte reste lisible s'il ne répond pas.

Le profil montre la jointure attributaire : une table sans géométrie, jointe à des contours par un
code de territoire, puis classée. Chaque couche porte un couple « contours × table » ; la troisième relit les contours de la deuxième.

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

## 5. Insee — population des départements

| Champ           | Valeur                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | Insee, populations légales en vigueur (population municipale des communes), servies par l'API Découpage administratif `geo.api.gouv.fr` |
| **Licence**     | Licence Ouverte 2.0 (Etalab)                                                                                                            |
| **Fichier**     | `layers/departements_population/data/population_departements.csv`                                                                       |
| **Clé**         | `code` (code de département, `2A` et `2B` compris)                                                                                      |
| **Attribution** | Source : Insee, populations légales (obligatoire)                                                                                       |

Transformation : la population municipale des communes, sommée par département et limitée aux 101
départements des contours (les collectivités d'outre-mer servies par l'API sont écartées). La
couche `departements_population` lit les contours de la section 3 là où ils sont, sans copie.

## 6. Esri — estompage du relief

| Champ           | Valeur                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| **Source**      | Esri, ArcGIS Online, service de tuiles `Elevation/World_Hillshade` (`server.arcgisonline.com`)                  |
| **Conditions**  | Conditions d'utilisation d'Esri, comme les fonds `Canvas/World_Light_Gray_Base` et `World_Street_Map` du profil |
| **Fichier**     | aucun : tuiles demandées en direct par la couche `relief_estompage`                                             |
| **Attribution** | le texte de copyright du service (`copyrightText`), recopié tel quel, porté par la couche                       |

Le service sert un ombrage **opaque, en gris sur blanc** : c'est ce que la couche fusionne en
`multiply` avec les communes, le blanc les laissant intactes. L'estompage de la Géoplateforme, retenu
d'abord, est servi en noir sur un canal alpha, et une fusion n'y change rien. La légende
(`layers/relief_estompage/legend.svg`) est dessinée pour ce profil.

--------------- | --------------------------------------------------------------------------------------- |
| **Source** | IGN, Géoplateforme, service WMS raster, couche `ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW` |
| **Licence** | Licence Ouverte 2.0 (Etalab) |
| **Fichier** | aucun : image demandée en direct par la couche `relief_estompage` |
| **Attribution** | IGN — Géoplateforme (obligatoire), portée par la couche |

La légende (`layers/relief_estompage/legend.svg`) est dessinée pour ce profil : le service ne sert
pas `GetLegendGraphic`.

---

## Instantanés du 08/12/2026 et du 11/12/2026 (population)

| Fichier                         | Commande                                                                                                                                                                                                           | sha256                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `pays_esperance_vie.geojson`    | `curl -s 'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_110m_admin_0_countries.geojson'`, puis transformation                                                                         | `98d1edf60969fbf6497b48bad7a64338cfa475108b3c2ff3646e1c9a039ac77c` |
| `esperance_vie.csv`             | `curl -s 'https://ourworldindata.org/grapher/life-expectancy.csv?v=1&csvType=full&useColumnShortNames=true'`, puis années ≥ 2000                                                                                   | `e8940cc6203737987b7b4ea9490ab604c57567b8bbae1830e6ed4cdf8d6cd23e` |
| `departements_pauvrete.geojson` | `curl -s 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG-CARTO-PE.LATEST:departement&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326'`, puis transformation | `0f56f74750460888e3142ae94c6b840dc12d7937902e912840eaec96a2939799` |
| `filosofi_departements.csv`     | `curl -s 'https://api.insee.fr/melodi/data/DS_FILOSOFI_CC/to-csv?GEO=DEP' \| sed '1s/^\xEF\xBB\xBF//'`                                                                                                             | `bc223062e365f462ae1329b4ef30ade1f9281f3b23f1e853372bcc9130890a52` |
| `population_departements.csv`   | `curl -s 'https://geo.api.gouv.fr/communes?fields=code,population,codeDepartement'`, puis somme par département                                                                                                    | `651511268a315f89242e4e1759df66c720da27c42ab06d31c7160ed74bb8f0a0` |

Vérifier : `sha256sum layers/*/data/*` depuis ce dossier.

---

## Synthèse

| Jeu               | Licence        | Usage commercial |  Attribution   |
| ----------------- | -------------- | :--------------: | :------------: |
| Natural Earth     | Domaine public |        ✅        | ⚠️ Recommandée |
| Our World in Data | CC BY 4.0      |        ✅        |       ✅       |
| IGN Admin Express | LO 2.0         |        ✅        |       ✅       |
| Insee Filosofi    | LO 2.0         |        ✅        |       ✅       |
| Insee populations | LO 2.0         |        ✅        |       ✅       |
| IGN estompage     | LO 2.0         |        ✅        |       ✅       |

Les contours sont simplifiés : ce ne sont pas des références géographiques faisant foi. Qui
redistribue ces jeux respecte chacune des licences.
