# LICENSE-DATA — profil de démonstration « Europe »

> Licences et attributions des jeux de données du profil `profiles/europe/`. Chaque fichier sous
> `layers/*/data/` est un **instantané** daté du 22/12/2026, préparé par le serveur MCP de GeoLeaf
> (`prepare_data`) sauf mention contraire. Se lisent en direct : le fond de carte, les séismes (section 11) et les
> tuiles routières (section 13).
>
> Emprise : 41 pays — les 27 de l'Union européenne, l'Islande, la Norvège, la Suisse, le
> Liechtenstein, le Royaume-Uni, les candidats des Balkans occidentaux (Monténégro, Macédoine du
> Nord, Albanie, Serbie, Bosnie-Herzégovine, Kosovo), la Turquie, la Moldavie et l'Ukraine. Les
> codes sont ceux d'Eurostat (`EL` pour la Grèce, `UK` pour le Royaume-Uni).

---

## 1. Natural Earth — contours des pays (1:50 000 000)

| Champ           | Valeur                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson` |
| **Licence**     | Domaine public                                                                                                   |
| **Fichier**     | `layers/pays/data/pays.geojson`                                                                                  |
| **Attribution** | Made with Natural Earth                                                                                          |

Transformation : filtre sur `ISO_A2_EH` (les 41 codes), propriétés renommées `geo` et `nom`, contours
simplifiés par Visvalingam sur arcs partagés à 1 500 m (14 368 → 12 913 sommets). `GR` et `GB` recodés
**à la main** en `EL` et `UK`, les codes d'Eurostat : le MCP n'a pas d'étape de recodage de valeurs.

## 2. Table des pays — fusionnée hors du MCP

`layers/pays/data/pays-eu.csv` réunit, par code de pays, les colonnes des sections 3 à 6. Chaque
table est préparée à part par le MCP ; la fusion par `geo` se fait **hors du MCP**, une jointure ne
lisant qu'une table. Seuls les codes à deux lettres sont gardés (les agrégats `EU27_2020`, `EA20`…
sont écartés). Licence de l'ensemble : CC BY 4.0.

## 3. Eurostat — énergie

| Champ           | Valeur                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Source**      | API JSON-stat `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/` — `nrg_ind_ren` et `nrg_ti_eh` |
| **Licence**     | CC BY 4.0                                                                                                           |
| **Colonnes**    | `ren_2024` ; `import_2024`                                                                                          |
| **Attribution** | Eurostat                                                                                                            |

`nrg_ind_ren?nrg_bal=REN&unit=PC&sinceTimePeriod=2005` : part des renouvelables dans la consommation
finale brute d'énergie. `nrg_ti_eh?siec=E7000&unit=GWH&partner=TOTAL` : électricité importée, tous
partenaires. Étapes : `keep` (`geo`, `time`, `value`), `pivot` par année ; les parts `ren_*` sont
arrondies à une décimale. Le Royaume-Uni, la Suisse et l'Ukraine n'ont pas de part des renouvelables :
sans donnée.

## 4. Eurostat — degrés-jours de chauffage et de climatisation

| Champ           | Valeur                                             |
| --------------- | -------------------------------------------------- |
| **Source**      | `nrg_chdd_a`, `indic_nrg=HDD` puis `indic_nrg=CDD` |
| **Licence**     | CC BY 4.0                                          |
| **Colonnes**    | `hdd_2024`                                         |
| **Attribution** | Eurostat                                           |

Mêmes étapes (`keep`, `pivot`). 31 pays publiés.

## 5. Eurostat — économie et société

| Champ           | Valeur                                         |
| --------------- | ---------------------------------------------- |
| **Source**      | `nama_10_pc`, `une_rt_a`, `demo_mlexpec`       |
| **Licence**     | CC BY 4.0                                      |
| **Colonnes**    | `pib_2024` ; `chomage_2025` ; `esperance_2024` |
| **Attribution** | Eurostat                                       |

`nama_10_pc?na_item=B1GQ&unit=PC_EU27_2020_HAB_MPPS_CP` : PIB par habitant en standard de pouvoir
d'achat, indice UE = 100. `une_rt_a?age=Y15-74&sex=T&unit=PC_ACT` : taux de chômage, publié pour
presque tous les pays à partir de 2009 seulement. `demo_mlexpec?sex=T&age=Y_LT1&unit=YR` : espérance
de vie à la naissance. Mêmes étapes.

## 6. Eurostat — nuitées touristiques

| Champ           | Valeur                                                   |
| --------------- | -------------------------------------------------------- |
| **Source**      | `tour_occ_ninat?c_resid=TOTAL&unit=NR&nace_r2=I551-I553` |
| **Licence**     | CC BY 4.0                                                |
| **Colonnes**    | aucune ici : voir la section 15                          |
| **Attribution** | Eurostat                                                 |

Nuitées dans les hôtels, campings et autres hébergements de courte durée. Mêmes étapes.

## 7. Eurostat et OurAirports — aéroports et passagers (2024)

| Champ           | Valeur                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | `avia_paoa?freq=A&unit=PAS&tra_meas=PAS_CRD&schedule=TOTAL&tra_cov=TOTAL&time=2024` ; `https://davidmegginson.github.io/ourairports-data/airports.csv` |
| **Licence**     | CC BY 4.0 (Eurostat) ; domaine public (OurAirports)                                                                                                    |
| **Fichiers**    | `layers/aeroports/data/aeroports.geojson`, `layers/aeroports/data/passagers-2024.csv`                                                                  |
| **Attribution** | Eurostat (avia_paoa) · OurAirports                                                                                                                     |

Passagers transportés : code OACI tiré de `rep_airp` (`FR_LFPG` → `LFPG`, étape `extract` après `_`).
Les 180 aéroports d'un million de passagers et plus sont filtrés dans OurAirports par leur code
(`ident`), posés en points, et joints par code (180 sur 180). Eurostat ne publie plus le trafic des
aéroports britanniques depuis le Brexit : le Royaume-Uni n'a aucun aéroport sur la carte.

## 8. WRI — centrales électriques (Global Power Plant Database 1.3)

| Champ           | Valeur                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://wri-dataportal-prod.s3.amazonaws.com/manual/global_power_plant_database_v_1_3.zip`, entrée `global_power_plant_database.csv` |
| **Licence**     | CC BY 4.0                                                                                                                             |
| **Fichier**     | `layers/centrales/data/centrales.geojson`                                                                                             |
| **Attribution** | World Resources Institute — Global Power Plant Database                                                                               |

Filtres : pays des 41 (codes ISO à trois lettres), puissance d'au moins 50 MW (1 914 centrales sur
10 358 en Europe) ; `points` sur latitude et longitude. Filières traduites et nombres retypés **à la
main** (aucune étape de recodage ; `points` laisse les cellules en texte). Base figée en 2021 : ni les
fermetures ni les mises en service depuis n'y sont, et la description du thème le dit.

## 9. Copernicus EMS — EFFIS, surfaces brûlées de la saison 2026

| Champ           | Valeur                                                                                                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | WFS `https://maps.effis.emergency.copernicus.eu/effis`, couche `ms:modis.ba.poly.season`, sortie GeoJSON, filtre `AREA_HA ≥ 2000` (Filter Encoding 2.0) ; extraction du 22/12/2026 |
| **Licence**     | CC BY 4.0                                                                                                                                                                          |
| **Fichier**     | `layers/feux/data/feux-2026.geojson`                                                                                                                                               |
| **Attribution** | Copernicus EMS — EFFIS, surfaces brûlées                                                                                                                                           |

Instantané et non lecture en direct : la saison entière pèse 143 Mo (20 281 feux), et même filtrée
côté serveur à 1 000 ha elle en pèse 42, que le MCP renonce à lire. Au seuil de 2 000 ha : 130 feux,
35 Mo bruts. Étapes : `keep`, `rename` (`date`, `pays`, `province`, `surface_ha`,
`part_natura2000`), `simplify` à 150 m (521 Ko). Date ramenée au jour, nombres arrondis et retypés,
province « N.A. » retirée, **à la main**.

## 10. Natural Earth — capitales, fleuves et lacs

| Champ           | Valeur                                                                                                                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/` : `ne_110m_populated_places_simple.geojson`, `ne_50m_rivers_lake_centerlines.geojson`, `ne_50m_lakes.geojson` |
| **Licence**     | Domaine public                                                                                                                                                                                 |
| **Fichiers**    | `layers/capitales/data/capitales.geojson`, `layers/fleuves/data/fleuves.geojson`, `layers/lacs/data/lacs.fgb`                                                                                  |
| **Attribution** | Made with Natural Earth                                                                                                                                                                        |

Préparés **hors du MCP**, par un script. Capitales : les 41 lieux de classe « Admin-0 capital » des
41 pays (Amsterdam pour les Pays-Bas), nom en français, pays repris de la couche des pays,
`population` = `pop_max` de Natural Earth (agglomération, ordre de grandeur), champ `note` vide,
ouvert à la saisie. Fleuves : les 49 tronçons de classe « River » nommés, entièrement dans l'emprise
(12° O – 45° E, 35° N – 71° N) ; noms laissés tels que Natural Earth les donne, un même fleuve peut
porter plusieurs tronçons. Lacs : les 48 lacs nommés de la même emprise, nom français de Natural Earth,
écrits en FlatGeobuf par la bibliothèque `flatgeobuf` (sans index spatial). Coordonnées arrondies à
quatre décimales.

La couche `capitales` est la couche éditable du profil. Elle ne déclare aucune cible d'écriture : ce
qu'un visiteur y ajoute reste dans son navigateur.

## 11. USGS — séismes de magnitude 4 et plus (en direct)

| Champ           | Valeur                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minlatitude=34&maxlatitude=71&minlongitude=-25&maxlongitude=45&minmagnitude=4` (30 derniers jours) |
| **Licence**     | Domaine public (œuvre du gouvernement fédéral des États-Unis)                                                                                                       |
| **Fichier**     | `layers/seismes/data/seismes-snapshot.geojson` — instantané du 22/12/2026, source de démarrage et repli                                                             |
| **Attribution** | USGS Earthquake Hazards Program                                                                                                                                     |

Seule couche de données **lue en direct** : l'adresse ci-dessus est relue toutes les deux minutes
après le démarrage. CORS vérifié le 22/12/2026 (`Access-Control-Allow-Origin: *`). L'instantané garde
`mag`, `place`, `time`, `url`, `magType`, `title`, `type` et la profondeur (`depth`, km).

## 12. GBIF — observations de lynx boréal

| Champ           | Valeur                                                                                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://api.gbif.org/v1/occurrence/search?taxonKey=2435240&country=<code>&hasCoordinate=true&hasGeospatialIssue=false&license=CC0_1_0&license=CC_BY_4_0&year=2020,2026&limit=25`, 16 pays interrogés |
| **Licence**     | CC BY 4.0 ou CC0 1.0, **par enregistrement** (champ `license` de chaque point)                                                                                                                        |
| **Fichier**     | `layers/lynx/data/lynx-gbif.json` — extraction du 22/12/2026, à la forme de la réponse de l'API (`results[]`), lue par `mapping` et `itemsPath`                                                       |
| **Attribution** | GBIF.org (22 décembre 2026), occurrences de _Lynx lynx_, et les jeux de données ci-dessous                                                                                                            |

178 enregistrements. Les enregistrements sous licence non commerciale sont écartés par le filtre
`license`, et le jeu « iNaturalist Research-grade Observations » est retiré en entier. **Aucun champ
personnel n'est gardé** : ni observateur (`recordedBy`), ni identificateur, ni détenteur de droits, ni
média. Coordonnées arrondies à trois décimales. Le nom français « Lynx boréal » est ajouté à la main ; le pays (`country`) et le type
d'enregistrement (`basisOfRecord`) sont traduits en français.

| Jeu de données                                                                                                                | Clé GBIF                               | Licence   | Enregistrements |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --------- | --------------- |
| Swiss National Mammal Databank: Larger Carnivores Monitoring Program (KORA)                                                   | `e232367a-6346-4069-9830-f1bcbd67631a` | CC BY 4.0 | 26              |
| NABU/naturgucker                                                                                                              | `6ac3f774-d9fb-4796-b3e9-92bf6c81c084` | CC BY 4.0 | 26              |
| Rovbase - offentlig data                                                                                                      | `3b45d150-bb41-488d-a438-9e7ffb3c6101` | CC BY 4.0 | 26              |
| Skandobs                                                                                                                      | `9ea87732-b88e-488d-a02b-3dc6e9b885e0` | CC BY 4.0 | 24              |
| Swiss National Fauna Databank                                                                                                 | `0a0b594e-0c5e-4766-a5d7-66043160de5f` | CC BY 4.0 | 17              |
| Biodiversitätsdatenbank Nationalpark Kalkalpen                                                                                | `644536b8-e3a1-46bd-95cc-ebfb8e7d2c53` | CC BY 4.0 | 14              |
| Notebook, general observations                                                                                                | `df12ca07-f133-4550-ab3b-fde13f0e76ba` | CC BY 4.0 | 13              |
| Mammal records for Europe via the iMammalia app                                                                               | `3ccfe992-043a-4fff-951d-1e6e158854da` | CC BY 4.0 | 9               |
| Swiss National Mammal Databank                                                                                                | `aa5a1c3c-2fd1-40eb-9845-95b96dfb5bd2` | CC BY 4.0 | 7               |
| PlutoF platform reference-based occurrences                                                                                   | `ca9b1ee0-1302-43a7-b75c-fa46e1f7ab7c` | CC BY 4.0 | 5               |
| ONF - Observations et inventaires MOA ONF-ONF - Observations opportunistes et inventaires                                     | `017f23ba-bf04-4eb7-a076-04ab2e5de250` | CC BY 4.0 | 3               |
| Winter Bird Census                                                                                                            | `a4d53b24-d61b-4ee5-addd-8b42d54a913f` | CC BY 4.0 | 2               |
| MammalWeb non-UK records                                                                                                      | `6d1f9651-75a6-4217-9d04-1543e19ece6e` | CC BY 4.0 | 2               |
| Prieskum veľkých šeliem, Chopok juh, lyžiarske stredisko                                                                      | `34ae36cb-a3f9-4946-826c-3ca882e80985` | CC BY 4.0 | 2               |
| ZOBODAT (Zoological Botanical Database)                                                                                       | `857bce66-f762-11e1-a439-00145eb45e9a` | CC0 1.0   | 1               |
| Global Roadkill Data: a dataset on terrestrial vertebrate mortality caused by collision with vehicles (Opportunistic Records) | `65908f95-5ab6-48d9-bf6d-6da274ed730e` | CC BY 4.0 | 1               |

## 13. OpenStreetMap — autoroutes et voies rapides (tuiles vectorielles)

| Champ           | Valeur                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------- |
| **Source**      | `https://tiles.versatiles.org/tiles/osm/{z}/{x}/{y}`, couche `streets` du schéma Shortbread |
| **Licence**     | ODbL (données OpenStreetMap)                                                                |
| **Fichier**     | aucun — tuiles lues en direct                                                               |
| **Attribution** | © OpenStreetMap contributors · tuiles VersaTiles                                            |

Lues en direct par le moteur de carte. CORS vérifié le 22/12/2026 (`Access-Control-Allow-Origin: *`).

## 14. Copernicus EMS — EFFIS, incendies de 500 ha et plus de 2016 à 2025

| Champ           | Valeur                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | WFS `https://maps.effis.emergency.copernicus.eu/effis`, couches `ms:modis.ba.poly.2016` à `ms:modis.ba.poly.2025`, sortie GeoJSON ; extraction du 27/12/2026 |
| **Licence**     | CC BY 4.0                                                                                                                                                    |
| **Fichier**     | `layers/feux_historique/data/feux-2016-2025.geojson`                                                                                                         |
| **Attribution** | Copernicus EMS — EFFIS, surfaces brûlées                                                                                                                     |

Préparé **hors du MCP** : chaque périmètre de 500 ha et plus devient un point, au centre de sa plus grande
partie, avec le jour de début, le pays, la province et la surface ; 3 467 incendies. Le seuil n'est pas un
détail : la source relevait 1 331 feux en 2016 et 23 188 en 2025, parce qu'elle voit des feux de plus en
plus petits. Au-dessus de 500 ha, les années se comparent
mieux (251 et 550), mais la carte montre des incendies : elle ne mesure pas une tendance.

## 15. Eurostat — séries annuelles des cartes animées

| Champ           | Valeur                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | les jeux des sections 3 à 6, avec les mêmes filtres ; extraction du 30/12/2026                                                                                                                                              |
| **Licence**     | CC BY 4.0                                                                                                                                                                                                                   |
| **Fichiers**    | `layers/pays_<série>/data/pays_<série>.csv` : `renouvelables` (2005 à 2024), `chauffage` et `climatisation` (2000 à 2025), `pib` (2000 à 2024), `chomage` (2009 à 2025), `esperance` (2005 à 2024), `nuitees` (2005 à 2025) |
| **Attribution** | Eurostat                                                                                                                                                                                                                    |

Préparé **hors du MCP** : une colonne par année, arrondie à une décimale. Les contours sont ceux de la section 1,
lus dans le dossier de la couche `pays`. Un pays sans valeur pour une année reste gris cette année-là.

## Services appelés à la demande

Aucune donnée n'en est embarquée ; chacun n'est appelé que sur un geste du visiteur.

- **Itinéraire, guidage et isochrones** : moteur Valhalla public de FOSSGIS
  (`valhalla1.openstreetmap.de`, déclarée par ce profil ; [conditions](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)), données © OpenStreetMap
  contributors, ODbL.
- **Profil altimétrique** : tuiles d'altitude du fond actif (Terrain Tiles, AWS Open Data) et, en
  repli, Mapterhorn — adresses par défaut du greffon.
- **Recherche d'adresse** : Nominatim (OpenStreetMap), ODbL.

## Fond de carte

Esri, OpenTopoMap (CC-BY-SA, données OpenStreetMap et SRTM) et IGN — Géoportail, lus en direct, chacun sous son attribution affichée.
