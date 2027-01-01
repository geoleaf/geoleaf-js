# LICENSE-DATA — profil de démonstration « La Réunion — une île verticale »

> Licences et attributions des jeux de données du profil `profiles/reunion/`. Chaque fichier sous
> `layers/*/data/` est un **instantané** daté du 22/12/2026, préparé par le serveur MCP de GeoLeaf
> (`prepare_data`) sauf mention contraire. Lisent en direct : les contours des communes du thème
> Éclairage (service WFS de la Géoplateforme), le fond de carte, et les quatre sources des sections 13
> à 16 (séismes, tuiles vectorielles, image GeoTIFF, carte des pentes).

---

## 1. IGN — contours des communes (Admin Express, par geo.api.gouv.fr)

| Champ           | Valeur                                                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://geo.api.gouv.fr/departements/974/communes?fields=nom,code,population&format=geojson&geometry=contour`                                                 |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                            |
| **Fichiers**    | `layers/communes/data/communes-974.fgb` ; `layers/{energie_consommation,energie_installations,risques_arretes,societe_pauvrete}/data/communes-energie.geojson` |
| **Attribution** | IGN — Admin Express, via geo.api.gouv.fr                                                                                                                       |

Transformation : propriétés `nom`, `code` (et `population` pour la première) ; contours simplifiés
par Visvalingam sur arcs partagés, à 20 m (FlatGeobuf) et à 60 m (GeoJSON des couches jointes).

## 2. IGN — espaces protégés (BD TOPO®, `parc_ou_reserve`)

| Champ           | Valeur                                                                 |
| --------------- | ---------------------------------------------------------------------- |
| **Source**      | WFS de la Géoplateforme, `BDTOPO_V3:parc_ou_reserve`, emprise de l'île |
| **Licence**     | Licence Ouverte 2.0                                                    |
| **Fichiers**    | `layers/{parc_coeur,parc_adhesion,reserves,bien_unesco}/data/*`        |
| **Attribution** | IGN — BD TOPO®                                                         |

Transformation : filtre par nature, propriétés `nature`, `nature_detaillee`, `toponyme`, simplifié à 20 m.
Les quatre couches se lisent en FlatGeobuf.

## 3. IGN — itinéraires de randonnée et hébergements (BD TOPO®)

| Champ           | Valeur                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| **Source**      | WFS de la Géoplateforme, `BDTOPO_V3:itineraire_autre` (randonnée pédestre) et `zone_d_activite_ou_d_interet` |
| **Licence**     | Licence Ouverte 2.0                                                                                          |
| **Fichiers**    | `layers/randonnees/data/randonnees.geojson` ; `layers/hebergements/data/hebergements.geojson`                |
| **Attribution** | IGN — BD TOPO®                                                                                               |

Transformation : itinéraires simplifiés à 10 m ; les tracés d'un seul tenant qui descendaient
de plus de 30 m, dont « Sommet du Piton des Neiges », retournés pour partir du bas ; `longueur_km` et `montee_m` calculées
sur le tracé simplifié et les tuiles Terrain Tiles (AWS Open Data), montée arrondie à 10 m. Un tracé à embranchements (28 sur 136)
n'a pas de montée : elle dépend du chemin choisi. Hébergements (gîtes d'étape, refuges, abris, campings,
aires de bivouac) ramenés à un point, barycentre de leur anneau extérieur, **calculé hors du MCP** ;
catégorie et sous-catégorie ajoutées pour la taxonomie du profil.

## 4. Agence ORE — consommation d'électricité par commune

| Champ           | Valeur                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://opendata.agenceore.fr/data-fair/api/v1/datasets/consommation-annuelle-d-electricite-et-gaz-par-commune/lines` |
| **Licence**     | Licence Ouverte 2.0                                                                                                    |
| **Fichier**     | `layers/energie_consommation/data/conso-menages-2024.csv`                                                              |
| **Attribution** | Agence ORE                                                                                                             |

Transformation : année 2024, catégorie résidentielle ; consommation moyenne, totale, nombre de sites.

## 5. EDF SEI — registre des installations de production

| Champ           | Valeur                                                                             |
| --------------- | ---------------------------------------------------------------------------------- |
| **Source**      | `https://opendata.edf.fr/data-fair/api/v1/datasets/2ne0caym1gcwtbpsdtb3u511/lines` |
| **Licence**     | Licence Ouverte 2.0                                                                |
| **Fichier**     | `layers/energie_installations/data/installations.csv`                              |
| **Attribution** | EDF SEI — registre des installations                                               |

Transformation : installations en service, puissance maximale installée et nombre sommés par commune.

## 6. NOAA NCEI — trajectoires des cyclones (IBTrACS v04r01)

| Champ           | Valeur                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | `https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.last3years.list.v04r01.csv` |
| **Licence**     | Domaine public (données du gouvernement des États-Unis)                                                                                                |
| **Fichier**     | `layers/cyclones/data/cyclones.geojson`                                                                                                                |
| **Attribution** | NOAA NCEI — IBTrACS v04r01 (citation recommandée : Knapp et al., 2010)                                                                                 |

Transformation : bassin SI, points entre 50 et 60° E, 26 et 16° S, reliés par tempête dans l'ordre du temps.
`ISO_TIME`, en temps universel à la source, est écrit à la forme ISO 8601 (`2023-02-20T03:00:00Z`).

## 7. Géorisques — arrêtés de catastrophe naturelle (GASPAR)

| Champ           | Valeur                                                                        |
| --------------- | ----------------------------------------------------------------------------- |
| **Source**      | `https://georisques.gouv.fr/api/v1/gaspar/catnat`, deux appels de 12 communes |
| **Licence**     | Licence Ouverte 2.0                                                           |
| **Fichier**     | `layers/risques_arretes/data/catnat.csv`                                      |
| **Attribution** | Géorisques — base GASPAR                                                      |

Transformation **hors du MCP** : arrêtés comptés par commune et par famille de péril.

## 8. Météo-France — données climatologiques quotidiennes

| Champ           | Valeur                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT/Q_974_latest-2025-2026_RR-T-Vent.csv.gz` |
| **Licence**     | Licence Ouverte 2.0                                                                                              |
| **Fichiers**    | `layers/pluie_2025/data/stations.geojson`, `layers/pluie_2025/data/pluie-2025.csv`                               |
| **Attribution** | Météo-France                                                                                                     |

Transformation : cumul des pluies de 2025 par station ; seules les stations mesurées au moins 350 jours.

## 9. Insee — Filosofi 2023 (API Melodi)

| Champ           | Valeur                                                                           |
| --------------- | -------------------------------------------------------------------------------- |
| **Source**      | `https://api.insee.fr/melodi/data/DS_FILOSOFI_CC`, mesures `PR_MD60` et `MED_SL` |
| **Licence**     | Licence Ouverte 2.0                                                              |
| **Fichier**     | `layers/societe_pauvrete/data/filosofi-2023.csv`                                 |
| **Attribution** | Insee — Filosofi 2023                                                            |

## 10. Région Réunion et CINOR — réseaux de transport (GTFS)

| Champ           | Valeur                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | Car Jaune `https://pysae.com/api/v2/groups/car-jaune/gtfs/pub` ; téléphérique Papang, ressource de transport.data.gouv.fr |
| **Licence**     | Licence Ouverte 2.0                                                                                                       |
| **Fichiers**    | `layers/car_jaune_{lignes,arrets}/data/*.geojson` ; `layers/papang_{ligne,stations}/data/*.geojson`                       |
| **Attribution** | Région Réunion — Car Jaune ; CINOR — Citalis, via transport.data.gouv.fr                                                  |

Transformation : tracés (`shapes.txt`) simplifiés à 10 m ; la ligne du téléphérique relie ses cinq stations.
Chaque tracé de Car Jaune garde son `shape_id` et porte `nom` (`route_short_name` de `routes.txt` et
`trip_headsign` de `trips.txt`, relus dans le même fichier GTFS le 24/12/2026) et `ligne`
(`route_long_name`) ; chacun des 40 tracés ne sert qu'une ligne et une direction.

## 11. Éclairage public — données synthétiques

Les couches `candelabres`, `armoires`, `reseau_cables` et `secteurs_eclairage` sont **synthétiques** :
inventées pour la démonstration, elles ne décrivent aucun réseau réel. Les photos viennent de Pexels.

Le fichier `layers/hebergements_communes/data/communes.geojson` est une copie des contours de la
section 1 ; son champ `nb_hebergements` est compté dans le navigateur à partir de la section 3.

## 12. GBIF — observations du papangue (eBird)

| Champ           | Valeur                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | `https://api.gbif.org/v1/occurrence/search?country=RE&hasCoordinate=true&hasGeospatialIssue=false&taxonKey=5229177&license=CC0_1_0&license=CC_BY_4_0&limit=300&year=2015,2026` |
| **Licence**     | CC BY 4.0                                                                                                                                                                      |
| **Fichier**     | `layers/observations_papangue/data/observations-papangue.json`                                                                                                                 |
| **Attribution** | EOD – eBird Observation Dataset (Cornell Lab of Ornithology), https://doi.org/10.15468/aomfnb, via GBIF.org, consulté le 22/12/2026                                            |

Transformation **hors du MCP** : deux cents occurrences de _Circus maillardi_, toutes du jeu eBird ;
les occurrences à coordonnées floutées et celles de jeux sous licence non commerciale sont écartées.
Seuls restent l'espèce, la date, la position, le jeu et la licence : ni observateur, ni lieu-dit.

## 13. USGS — séismes (lu en direct)

| Champ           | Valeur                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=-21.1&longitude=55.5&maxradiuskm=2500&minmagnitude=4` |
| **Licence**     | Domaine public (travail du gouvernement fédéral des États-Unis)                                                                 |
| **Fichier**     | `layers/seismes_ocean_indien/data/seismes-snapshot.geojson` (instantané de démarrage et de repli)                               |
| **Attribution** | USGS Earthquake Hazards Program                                                                                                 |

Le service répond avec `Access-Control-Allow-Origin: *` (vérifié le 22/12/2026) ; la couche
l'interroge toutes les cinq minutes. L'instantané garde sept propriétés par séisme.

## 14. IGN — intercommunalités en tuiles vectorielles (lu en direct)

| Champ           | Valeur                                                                  |
| --------------- | ----------------------------------------------------------------------- |
| **Source**      | `https://data.geopf.fr/tms/1.0.0/BDTOPO/{z}/{x}/{y}.pbf`, couche `epci` |
| **Licence**     | Licence Ouverte 2.0                                                     |
| **Fichier**     | aucun : les tuiles sont lues sur la Géoplateforme                       |
| **Attribution** | IGN — BD TOPO®                                                          |

`Access-Control-Allow-Origin: *` vérifié le 22/12/2026. Le service répond 404 pour une tuile vide.

## 15. Terrain Tiles — altitude en GeoTIFF (lu en direct)

| Champ           | Valeur                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://s3.amazonaws.com/elevation-tiles-prod/geotiff/8/167/143.tif`                                    |
| **Licence**     | Données ouvertes de sources multiples (SRTM, GMTED, ETOPO1 — domaine public), attribution demandée       |
| **Fichier**     | aucun : l'image est lue sur le registre de données ouvertes d'AWS                                        |
| **Attribution** | Terrain Tiles (Mapzen, Tilezen Joerd) — https://github.com/tilezen/joerd/blob/master/docs/attribution.md |

`Access-Control-Allow-Origin: *` vérifié le 22/12/2026. Le même jeu sert déjà le relief du fond de carte.

## 16. IGN — carte des pentes (lu en direct)

| Champ           | Valeur                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------- |
| **Source**      | WMTS de la Géoplateforme, couche `GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN`, matrice `PM` |
| **Licence**     | Licence Ouverte 2.0                                                                      |
| **Fichier**     | aucun                                                                                    |
| **Attribution** | IGN — carte des pentes                                                                   |

## Services appelés à la demande

Aucune donnée n'en est embarquée ; chacun n'est appelé que sur un geste du visiteur.

- **Itinéraire, guidage et isochrones** : moteur Valhalla public de FOSSGIS (`valhalla1.openstreetmap.de`,
  déclarée par ce profil ; [conditions](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)), données © OpenStreetMap contributors, ODbL.
- **Profil altimétrique** : tuiles d'altitude du fond actif (Terrain Tiles, AWS Open Data) et, en repli,
  Mapterhorn — adresses par défaut du greffon.
- **Recherche d'adresse** : Nominatim (OpenStreetMap), ODbL.

## Fond de carte

Esri, OpenTopoMap (CC-BY-SA, données OpenStreetMap et SRTM) et IGN — Géoportail, lus en direct, chacun sous son attribution affichée. Le relief des fonds 3D
vient de Terrain Tiles (AWS Open Data).
