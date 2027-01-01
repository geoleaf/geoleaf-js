# LICENSE-DATA — profil de démonstration « Métropole »

> Licences et attributions des jeux de données du profil `profiles/metropole/`. Chaque fichier sous
> `layers/*/data/` est un **instantané** daté des 21 et 22/12/2026, préparé par le serveur MCP de
> GeoLeaf (`prepare_data`) sauf mention contraire. Se lisent en direct : le fond de carte et le
> raster des argiles (section 10), les photographies aériennes (section 17).
>
> Emprise : France métropolitaine, Corse comprise ; les DROM et les collectivités d'outre-mer sont
> écartés (codes `97…` et `98…`).

---

## 1. IGN — contours des départements et des régions (ADMIN EXPRESS)

| Champ           | Valeur                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | WFS de la Géoplateforme `https://data.geopf.fr/wfs/ows`, couches `ADMINEXPRESS-COG-CARTO.LATEST:departement` et `ADMINEXPRESS-COG-CARTO.LATEST:region` |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                    |
| **Fichiers**    | `layers/departements/data/departements.geojson` ; `layers/regions/data/regions.geojson`                                                                |
| **Attribution** | IGN — ADMIN EXPRESS                                                                                                                                    |

Transformation : propriétés `code`, `nom` (et `region` pour les départements) ; filtre sur les treize
régions métropolitaines (`11`, `24`, `27`, `28`, `32`, `44`, `52`, `53`, `75`, `76`, `84`, `93`, `94`) ;
contours simplifiés par Visvalingam sur arcs partagés, à 800 m. GeoJSON et non FlatGeobuf : les deux
couches portent une jointure, qu'une couche FlatGeobuf refuse.

## 2. Table des départements — fusionnée hors du MCP

`layers/departements/data/departements.csv` réunit, par code de département, les colonnes des
sections 3 à 9 et 13. Chaque section est préparée à part ; la fusion par `code` se fait **hors du
MCP**, une jointure ne lisant qu'une table (le second `add_join` remplace le premier). Licence de
l'ensemble : Licence Ouverte 2.0, sauf les colonnes `air_*`, sous ODbL (section 9).

## 3. Agence ORE — consommation d'électricité par département (2024)

| Champ           | Valeur                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://opendata.agenceore.fr/data-fair/api/v1/datasets/consommation-annuelle-d-electricite-et-gaz-par-departement/lines` |
| **Licence**     | Licence Ouverte 2.0                                                                                                        |
| **Colonnes**    | `conso_mwh`, `conso_res_mwh`, `conso_kwh_hab`, `conso_res_kwh_hab`                                                         |
| **Attribution** | Agence ORE                                                                                                                 |

Trois appels en CSV, `size=10000`, `select=code_departement,conso_totale_mwh`, filtre
`qs=annee:2024 AND filiere:Electricité AND …` : `code_grand_secteur:RESIDENTIEL`,
`code_grand_secteur:TERTIAIRE`, `NOT code_grand_secteur:TERTIAIRE`. L'en-tête des CSV de Data Fair
porte les libellés (« Code Département »), renommés d'abord. Consommation totale = tertiaire +
non tertiaire ; par habitant = MWh × 1 000 ÷ population (section 4).

## 4. Insee — population des départements (par geo.api.gouv.fr)

| Champ           | Valeur                                                                           |
| --------------- | -------------------------------------------------------------------------------- |
| **Source**      | `https://geo.api.gouv.fr/communes?fields=population,codeDepartement&format=json` |
| **Licence**     | Licence Ouverte 2.0                                                              |
| **Colonne**     | `population`                                                                     |
| **Attribution** | Insee — geo.api.gouv.fr                                                          |

Transformation : population municipale des communes sommée par département (`aggregate`).

## 5. Bornes de recharge — fichier consolidé IRVE (data.gouv.fr)

| Champ           | Valeur                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://www.data.gouv.fr/api/1/datasets/r/eb76d20a-8501-400e-b336-d85724de5435` (consolidation du 21/12/2026, schéma statique 2.3.1) |
| **Licence**     | Licence Ouverte 2.0                                                                                                                   |
| **Fichier**     | `layers/bornes/data/irve-stations.fgb` ; colonnes `stations`, `points_de_charge`, `points_rapides`, `pdc_10000_hab` de la table       |
| **Attribution** | data.gouv.fr — fichier consolidé des bornes de recharge (IRVE)                                                                        |

Réduit **hors du MCP** (CSV de 120 Mo, au-delà du plafond de 50 Mo de `prepare_data`) : un point de
charge compté une fois (`id_pdc_itinerance`), seulement si sa position est vérifiée
(`consolidated_is_lon_lat_correct`) et dans l'emprise ; points de charge regroupés par station.
Restent 24 282 stations : `station` (identifiant), `points_de_charge`, `puissance_max_kw`, `rapide`
(au moins un point de 50 kW ou plus), `departement`. **Aucun nom d'aménageur, d'opérateur ni
d'enseigne, aucun contact** : l'enseigne portait parfois un nom de personne. FlatGeobuf écrit par la
bibliothèque `flatgeobuf` du dépôt.

## 6. RTE — production et consommation régionales (éCO2mix, ODRÉ)

| Champ           | Valeur                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-regional-tr/records`, `where=date_heure=date'2026-12-21T12:00:00Z'` |
| **Licence**     | Licence Ouverte 2.0                                                                                                                          |
| **Fichier**     | `layers/regions/data/production-regions.csv`                                                                                                 |
| **Attribution** | RTE — éCO2mix (ODRÉ), 21/12/2026 à 13 h                                                                                                      |

Un **instantané** du 21/12/2026 à 13 h, heure de Paris (aucune adresse fixe ne décrit « aujourd'hui »).
Douze régions : la Corse n'est pas dans le jeu. Production = somme des filières ; `couverture_pct` =
production ÷ consommation ; `part_<filière>` et `part_renouvelable` (éolien, solaire, hydraulique,
bioénergies) en pourcentage de la production.

## 7. SNCF — gares de voyageurs, fréquentation 2025, réseau ferré

| Champ           | Valeur                                                                                                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/<jeu>/exports/…` : `gares-de-voyageurs` (GeoJSON), `frequentation-gares` (CSV), `formes-des-lignes-du-rfn` (GeoJSON) |
| **Licence**     | **ODbL**                                                                                                                                                                                 |
| **Fichiers**    | `layers/gares/data/gares.geojson`, `layers/gares/data/gares-frequentation.csv` ; `layers/reseau_ferre/data/reseau-ferre.geojson`                                                         |
| **Attribution** | SNCF — gares de voyageurs · SNCF — fréquentation en gare 2025 · SNCF Réseau — formes des lignes du RFN                                                                                   |

Gares : `nom`, `codes_uic`, `codeinsee`, `segment_drg` (une gare à plusieurs codes porte chaque
catégorie une fois : `B;A;A` devient « A et B ») ; fréquentation : `total_voyageurs_2025`
renommée `voyageurs_2025`, jointe par `codes_uic` (2 780 gares sur 2 792). Réseau : 1 638 tronçons,
`code_ligne` et `statut`, simplifiés à 250 m. Les données dérivées restent sous ODbL.

## 8. Insee — part modale des trajets domicile-travail (Melodi, recensement 2023)

| Champ           | Valeur                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| **Source**      | `https://api.insee.fr/melodi/data/DS_RP_NAVETTES_PRINC?GEO=DEP&TIME_PERIOD=2023&WORK_AREA=_T&maxResult=2000` |
| **Licence**     | Licence Ouverte 2.0                                                                                          |
| **Colonnes**    | `part_voiture`, `part_transports_commun`, `part_velo`, `part_marche`                                         |
| **Attribution** | Insee (Melodi), recensement 2023                                                                             |

Transformation : code de département extrait de `DEP-…` ; table pivotée par mode (`TRANS` 5 voiture,
6 transports en commun, 3 vélo, 2 marche) ; parts en pourcentage du total des actifs occupés.

## 9. Géorisques et Atmo France — arrêtés de catastrophe naturelle, indice de qualité de l'air

| Champ           | Valeur                                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Sources**     | `https://files.georisques.fr/GASPAR/gaspar.zip` (table `catnat_*`) ; WFS `https://data.atmo-france.org/geoserver/ind/ows`, couche `ind:ind_atmo_2021`, `date_ech='2026-12-22' AND type_zone='commune'` |
| **Licences**    | Gaspar : Licence Ouverte 2.0 ; indice ATMO : **ODbL**                                                                                                                                                  |
| **Colonnes**    | `arretes_catnat`, `arretes_inondation`, `arretes_secheresse`, `arretes_mouvement` ; `air_indice_moyen`, `air_qualite`                                                                                  |
| **Attribution** | Géorisques — Gaspar · Atmo France, indice du 22/12/2026                                                                                                                                                |

Calculé **hors du MCP** (fichier national lu en 26 s, au-delà du délai du MCP) : un arrêté compté
une fois par commune et par risque (`id_gaspar`, commune, `num_risque_jo`), sommé par département ;
familles lues au début du libellé (« Inondations… », « Sécheresse… », « Mouvement… »). Indice ATMO
du 22/12/2026 : moyenne des codes 1 à 6 des communes du département (0 et 7, sans indice, écartés)
et qualité la plus fréquente.

## 10. Géorisques — retrait-gonflement des argiles (raster, en direct)

| Champ           | Valeur                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------- |
| **Source**      | WMS `https://www.georisques.gouv.fr/services`, couche `ALEARG`, légende par `GetLegendGraphic` |
| **Licence**     | Licence Ouverte 2.0                                                                            |
| **Attribution** | Géorisques (BRGM) — retrait-gonflement des argiles                                             |

Lu en direct par la carte ; aucun fichier dans le profil.

## 11. CSTB — Base de données nationale des bâtiments (BDNB 2026-02)

| Champ           | Valeur                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://open-data.s3.fr-par.scw.cloud/bdnb_millesime_2026-02-b/millesime_2026-02-b_dep69/open_data_millesime_2026-02-b_dep69_gpkg.zip` (GeoPackage du Rhône) |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                           |
| **Fichier**     | `layers/bati/data/bati-lyon.geojson`                                                                                                                          |
| **Attribution** | CSTB — Base de données nationale des bâtiments (BDNB) 2026-02                                                                                                 |

Lu **hors du MCP** (aucun lecteur de GeoPackage ; l'API ouverte rend dix lignes par appel) : table
`batiment_groupe_compile`, communes `69381` et `69382` (Lyon 1er et 2e), groupes de bâtiments ayant
une hauteur (`bdtopo_bat_hauteur_mean`) ; géométrie `geom_groupe` reprojetée de Lambert-93 en WGS 84,
coordonnées à 5 décimales. Propriétés : `hauteur`, `annee` (`ffo_bat_annee_construction`), `periode`
(dérivée de l'année), `usage` (`usage_principal_bdnb_open`), `dpe`
(`dpe_mix_arrete_classe_bilan_dpe`, étiquettes A à G seulement). 3 498 bâtiments, DPE connu pour 80 %.
Choix de la ville par la mesure : Grenoble donnait 10 288 bâtiments, DPE connu pour 50 %.

## 12. Insee et DGFiP — revenus, pauvreté et prix de l'immobilier

| Champ           | Valeur                                                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sources**     | `https://api.insee.fr/melodi/data/DS_FILOSOFI_CC?GEO=DEP&FILOSOFI_MEASURE=PR_MD60&FILOSOFI_MEASURE=MED_SL&maxResult=1000` ; `https://data-pipeline-open.s3.sbg.io.cloud.ovh.net/dvf/stats_whole_period.csv` |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                                                                         |
| **Colonnes**    | `revenu_median`, `taux_pauvrete` ; `prix_m2_appartement`, `prix_m2_maison`                                                                                                                                  |
| **Attribution** | Insee — Filosofi 2023 · DGFiP — DVF (statistiques Etalab)                                                                                                                                                   |

Filosofi : code extrait de `DEP-…`, table pivotée par mesure (niveau de vie médian, taux de pauvreté
au seuil de 60 %). DVF : lignes `echelle_geo = departement`, colonnes `med_prix_m2_whole_appartement`
et `med_prix_m2_whole_maison`, lues **hors du MCP** (le plafond de lignes s'applique avant le
filtre). La Moselle, le Bas-Rhin et le Haut-Rhin n'ont pas de DVF (livre foncier) : sans donnée.

## 13. DATAtourisme — hébergements touristiques

| Champ           | Valeur                                                                                                                                                                                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | Jeu `https://www.data.gouv.fr/api/1/datasets/5b598be088ee387c0c353714/`, les treize CSV régionaux métropolitains `datatourisme-reg-<région>.csv`, extraction du 22/12/2026                                                                                                                                                                             |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                                                                                                                                                                                                                    |
| **Fichiers**    | `layers/hotels/data/hotels.geojson`, `layers/campings/data/campings.geojson`, `layers/chambres_hotes/data/chambres_hotes.geojson`, `layers/hebergements_collectifs/data/hebergements_collectifs.geojson` ; colonnes `hebergements`, `hotels`, `campings`, `chambres_hotes`, `hebergements_collectifs`, `meubles`, `hebergements_10000_hab` de la table |
| **Attribution** | DATAtourisme (ADN Tourisme), extraction du 22/12/2026                                                                                                                                                                                                                                                                                                  |

Réduit **hors du MCP** (790 Mo de CSV, aucun croisement spatial au MCP) : lignes de la catégorie
`Accommodation`, une fois par `URI_ID_du_POI` (120 635 hébergements) ; type lu à la catégorie la plus
précise (hôtel, camping, hébergement collectif, chambre d'hôtes, meublé) ; département trouvé par point
dans polygone sur les contours de la section 1 (791 points hors des contours simplifiés, écartés).
Points arrondis à 4 décimales ; propriétés `type` (sauf chambres d'hôtes), `commune`, `classement`
(classement officiel, épis ou clés). **Aucun nom d'établissement, aucun contact** : une chambre d'hôtes
porte souvent le nom de son hôte. Les 79 528 meublés ne sont que comptés. La couverture des flux est
inégale selon les régions, et la carte le dit.

## 14. Hub'Eau — stations hydrométriques et hauteurs d'eau (référentiel embarqué, mesures en direct)

| Champ           | Valeur                                                                                                                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/referentiel/stations` (stations en service) ; `https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr` (hauteurs `H`, lues en direct) |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                                                           |
| **Fichiers**    | `layers/stations_hydro/data/stations-hydrometriques.json` ; `layers/niveaux_eau/data/niveaux-eau-snapshot.geojson`                                                                            |
| **Attribution** | Hub'Eau — hydrométrie (Schapi, OFB), extraction du 22/12/2026                                                                                                                                 |

Référentiel : réponse JSON de l'API gardée à sa forme (enveloppe `data`, champs plats), réduite aux
stations de l'emprise métropolitaine et aux colonnes `code_station`, `libelle_station`,
`libelle_cours_eau`, `libelle_commune`, `code_departement`, `date_ouverture_station`, coordonnées
arrondies à 5 décimales ; la couche la lit par le bloc `hubeau-stations` de `config/core/mapping.json`.
Hauteurs : la couche `niveaux_eau` démarre sur un instantané du 22/12/2026 à 15 h UTC (dernière mesure
de chaque station parmi les 1 500 observations les plus récentes) puis relit l'API toutes les cinq
minutes depuis le navigateur. L'API répond avec `Access-Control-Allow-Origin: *` (vérifié le
22/12/2026). La hauteur est en millimètres, à l'échelle propre à chaque station : elle ne se compare
pas d'une station à l'autre.

## 15. IGN — limites des communes en tuiles vectorielles (en direct)

| Champ           | Valeur                                                                            |
| --------------- | --------------------------------------------------------------------------------- |
| **Source**      | `https://data.geopf.fr/tms/1.0.0/ADMIN_EXPRESS/{z}/{x}/{y}.pbf`, couche `commune` |
| **Licence**     | Licence Ouverte 2.0                                                               |
| **Fichiers**    | aucun : les tuiles sont lues en direct, à partir du zoom 9                        |
| **Attribution** | IGN — ADMIN EXPRESS                                                               |

La Géoplateforme répond avec `Access-Control-Allow-Origin: *` (vérifié le 22/12/2026).

## 16. Icônes des hébergements

`icons/sprite_metropole.svg` : sept pictogrammes dessinés pour ce profil, sans source tierce.

## 17. IGN — photographies aériennes de 1950 à 2023 (en direct)

| Champ           | Valeur                                                                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | WMTS `https://data.geopf.fr/wmts`, couches `ORTHOIMAGERY.ORTHOPHOTOS` des périodes 1950-1965, 1965-1980, 1980-1995, puis 2000-2005 à 2021-2023 |
| **Licence**     | Licence Ouverte 2.0                                                                                                                            |
| **Attribution** | IGN — photographies aériennes, Remonter le temps                                                                                               |

Lu en direct par la carte ; aucun fichier dans le profil. La période 1980-1995 ne couvre que quelques
régions : sondées le 27/12/2026, Nantes et Rennes y sont, Paris, Lyon, Marseille ou Toulouse non.

## 18. IGN — sentiers de randonnée de la Chaîne des Puys (BD TOPO®)

| Champ           | Valeur                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------- |
| **Source**      | WFS de la Géoplateforme (`data.geopf.fr/wfs`) : `BDTOPO_V3:itineraire_autre`, lu le 01/01/2027 |
| **Licence**     | Licence Ouverte 2.0                                                                            |
| **Fichiers**    | `layers/sentiers/data/sentiers-auvergne.geojson`                                               |
| **Attribution** | IGN — BD TOPO                                                                                  |

Gardés : les itinéraires pédestres nommés, d'un seul tenant, de 3 à 25 km, autour de la Chaîne des Puys (62).
Tracés simplifiés à 8 m ; `longueur_km` calculée sur le tracé d'origine, en plan ; les tracés qui descendaient
de plus de 30 m retournés pour partir du bas ; `montee_m` calculée sur les tuiles Terrain Tiles (AWS Open Data), arrondie à 10 m.

## Services appelés à la demande

Aucune donnée n'en est embarquée ; chacun n'est appelé que sur un geste du visiteur.

- **Itinéraire, guidage et isochrones** : moteur Valhalla public de FOSSGIS (`valhalla1.openstreetmap.de`,
  déclarée par ce profil ; [conditions](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)), données © OpenStreetMap contributors, ODbL.
- **Profil altimétrique** : tuiles d'altitude du fond actif (Terrain Tiles, AWS Open Data) et, en repli,
  Mapterhorn — adresses par défaut du greffon.
- **Recherche d'adresse** : Nominatim (OpenStreetMap), ODbL.

## Fond de carte

Esri, OpenTopoMap (CC-BY-SA, données OpenStreetMap et SRTM) et IGN — Géoportail (Licence Ouverte 2.0), lus en direct, chacun sous son attribution affichée. Le relief des fonds 3D
vient de Terrain Tiles (AWS Open Data).
