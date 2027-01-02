# LICENSE-DATA — profil de démonstration « Guyane »

> Licences et attributions des jeux de données du profil `profiles/guyane/`. Chaque fichier sous
> `layers/*/data/` est un **instantané** daté du 22/12/2026, préparé par le serveur MCP de GeoLeaf
> (`prepare_data`) sauf mention contraire. Se lisent en direct : le fond de carte, les relevés
> hydrométriques (§ 11) et les tuiles de bâtiments (§ 13).
>
> L'emprise de toutes les requêtes WFS est `BBOX(geometrie,-54.7,2.0,-51.4,5.9,'EPSG:4326')`.

---

## 1. IGN et Insee — contours des communes (Admin Express, par geo.api.gouv.fr)

| Champ           | Valeur                                                                              |
| --------------- | ----------------------------------------------------------------------------------- |
| **Source**      | `https://geo.api.gouv.fr/departements/973/communes?format=geojson&geometry=contour` |
| **Licence**     | Licence Ouverte 2.0                                                                 |
| **Fichier**     | `layers/communes/data/communes-973.geojson`                                         |
| **Attribution** | IGN, Insee — geo.api.gouv.fr                                                        |

Transformation : propriétés `nom`, `code` ; contours simplifiés par Visvalingam sur arcs partagés,
à 100 m. GeoJSON et non FlatGeobuf : la couche porte une jointure, qu'une couche FlatGeobuf refuse.

## 2. IGN — routes, fleuves et aérodromes (BD TOPO®)

| Champ           | Valeur                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | WFS de la Géoplateforme : `BDTOPO_V3:troncon_de_route` (`importance IN ('1','2')`), `BDTOPO_V3:cours_d_eau` (`importance = '1'`), `BDTOPO_V3:aerodrome` (aérodromes en service) |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                                             |
| **Fichiers**    | `layers/routes/data/routes12-973.fgb` ; `layers/fleuves/data/fleuves-973.fgb` ; `layers/aerodromes/data/aerodromes-973.fgb`                                                     |
| **Attribution** | IGN — BD TOPO                                                                                                                                                                   |

Transformation : routes simplifiées à 30 m, fleuves à 50 m ; aérodromes non simplifiés.

## 3. Accès des communes — dérivé par GeoLeaf

La colonne `acces` de `layers/communes/data/communes-973.csv` **n'est pas une donnée publiée** :
elle est calculée **hors du MCP** (aucune étape de croisement spatial n'y existe), à partir de la
BD TOPO (tronçons de route d'importance 1 à 3, aérodromes en service) et de la position des mairies
(`https://geo.api.gouv.fr/departements/973/communes?fields=mairie`). Méthode :

- « Route » : le réseau routier principal — la plus grande composante connexe, celle de Cayenne —
  passe à 2 km au plus de la mairie ;
- sinon « Avion » : un aérodrome en service est à 5 km au plus de la mairie ;
- sinon « Fleuve ou piste ».

Les seuils sont des choix de la démonstration, non une classification officielle. Licence de
l'ensemble : Licence Ouverte 2.0, attribution « GeoLeaf, d'après IGN BD TOPO et geo.api.gouv.fr ».

## 4. Insee — populations historiques (API Melodi)

| Champ           | Valeur                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------- |
| **Source**      | `https://api.insee.fr/melodi/data/DS_POPULATIONS_HISTORIQUES`, les 22 communes (`GEO=COM-…`) |
| **Licence**     | Licence Ouverte 2.0                                                                          |
| **Fichier**     | `layers/communes/data/communes-973.csv` (colonnes `pop_*`)                                   |
| **Attribution** | Insee (Melodi)                                                                               |

Transformation : millésimes 1968, 1975, 1982, 1990, 1999, 2010 et 2025 ; code commune extrait de
`COM-…` ; table pivotée, une colonne par année. La couche animée `communes_population` lit la même table et les mêmes contours.

## 5. EDF SEI — registre des installations de production (Guyane)

| Champ           | Valeur                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://opendata.edf.fr/data-fair/api/v1/datasets/d6847omb-anx8t6zb-sbqg37/lines?format=csv`                              |
| **Licence**     | Licence Ouverte 2.0                                                                                                        |
| **Fichier**     | `layers/communes/data/communes-973.csv` (colonnes `puissance_kw`, `installations`, `renouvelable_kw`, `part_renouvelable`) |
| **Attribution** | EDF SEI                                                                                                                    |

Transformation : installations en service, sommées par commune ; renouvelable = solaire,
hydraulique et bioénergies ; part calculée à la fusion des tables.

## 6. Agence ORE — consommation d'électricité par commune

| Champ           | Valeur                                                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://opendata.agenceore.fr/data-fair/api/v1/datasets/consommation-annuelle-d-electricite-et-gaz-par-commune/lines?qs=code_departement:973&format=csv` |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                       |
| **Fichier**     | `layers/communes/data/communes-973.csv` (colonnes `conso_menage_mwh`, `logements`)                                                                        |
| **Attribution** | Agence ORE                                                                                                                                                |

Transformation : année 2024, catégorie résidentielle.

Les quatre tables des sections 3 à 6 sont **fusionnées hors du MCP** en une seule
(`communes-973.csv`) : une seconde jointure sur une couche remplace la première.

## 7. IGN — espaces protégés (BD TOPO®, d'après le MNHN)

| Champ           | Valeur                                                  |
| --------------- | ------------------------------------------------------- |
| **Source**      | WFS de la Géoplateforme, `BDTOPO_V3:parc_ou_reserve`    |
| **Licence**     | Licence Ouverte 2.0                                     |
| **Fichier**     | `layers/espaces_proteges/data/espaces-proteges-973.fgb` |
| **Attribution** | IGN — BD TOPO, d'après MNHN (INPN)                      |

Transformation : propriétés `toponyme`, `nature`, `nature_detaillee` ; simplifiés à 30 m, aucun
espace perdu.

## 8. GBIF — observations de tortues marines

| Champ           | Valeur                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | `https://api.gbif.org/v1/occurrence/search?country=GF&hasCoordinate=true&taxonKey=9789983&taxonKey=2442153&taxonKey=2442225&license=CC0_1_0&license=CC_BY_4_0&limit=300` |
| **Licence**     | CC0 1.0 et CC BY 4.0, selon le jeu de données (les observations sous CC BY-NC sont écartées à la source)                                                                 |
| **Fichier**     | `layers/tortues/data/tortues-973.geojson`                                                                                                                                |
| **Attribution** | GBIF.org — occurrences sous CC0 et CC BY 4.0                                                                                                                             |

Transformation : 240 observations (tortue luth, olivâtre et verte) ; propriétés `species`, `year`,
`basisOfRecord` (`HUMAN_OBSERVATION`, écrit « Observation humaine »), `jeu_gbif` (le `datasetKey` de
GBIF, renommé), `license`. Chaque entité garde
l'identifiant de son jeu de données, qui nomme son producteur sur
`https://www.gbif.org/dataset/<jeu_gbif>`. Neuf occurrences des inventaires TAXREF (jeux
`6ed43f52…`, `91aa3d5b…`, `f553f8f9…`) sont écartées : elles signalent une présence à l'échelle du
territoire et GBIF les place au centre de la Guyane, à Saül, loin de toute plage.

## 9. IGN — sentiers de randonnée et sites à visiter (BD TOPO®)

| Champ           | Valeur                                                                                                                |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Source**      | WFS de la Géoplateforme : `BDTOPO_V3:itineraire_autre` (itinéraires nommés), `BDTOPO_V3:zone_d_activite_ou_d_interet` |
| **Licence**     | Licence Ouverte 2.0                                                                                                   |
| **Fichiers**    | `layers/sentiers/data/sentiers-973.geojson` ; `layers/sites/data/sites-973.geojson`                                   |
| **Attribution** | IGN — BD TOPO                                                                                                         |

Transformation : sentiers simplifiés à 10 m ; un tracé dont les morceaux se suivent bout à bout est écrit d'un seul tenant (28 sur 38), sans changer un seul sommet ;
ceux qui descendaient de plus de 30 m sont retournés pour partir du bas ; `longueur_km` et `montee_m` calculées sur le tracé
simplifié et les tuiles Terrain Tiles (AWS Open Data), montée arrondie à 10 m ; un tracé à embranchements (6 sur 38)
n'en a pas : elle dépend du chemin choisi. Sites : zones nommées de nature musée, écomusée,
monument, vestige archéologique, parc zoologique, maison du parc, sentier de découverte, point de
vue, parc de loisirs, baignade, camping, office de tourisme, et le Centre spatial ; ramenées à un
point, barycentre de leurs polygones, **calculé hors du MCP** ; catégorie ajoutée pour la légende.

## 10. CACL — réseau Agglobus (GTFS)

| Champ           | Valeur                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://www.data.gouv.fr/api/1/datasets/r/d358344a-ed1e-4d74-b092-9cbc517b10a8`                                           |
| **Licence**     | Licence Ouverte 2.0                                                                                                        |
| **Fichiers**    | `layers/bus_lignes/data/agglobus-lignes.geojson`, `agglobus-shapes.csv` ; `layers/bus_arrets/data/agglobus-arrets.geojson` |
| **Attribution** | CACL — réseau Agglobus (GTFS), via transport.data.gouv.fr                                                                  |

Transformation : arrêts tirés de `stops.txt` ; tracés de `shapes.txt`, un par identifiant de tracé ;
la table tracé → ligne (`agglobus-shapes.csv`) est construite **hors du MCP** depuis `routes.txt`
et `trips.txt`.

## 11. Hub'Eau — hauteurs d'eau des fleuves, en direct

| Champ           | Valeur                                                                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr` (relevés, lus **en direct** chaque minute) ; `…/hydrometrie/referentiel/stations?code_departement=973` |
| **Licence**     | Licence Ouverte 2.0                                                                                                                                                     |
| **Fichier**     | `layers/hydrometrie/data/stations-hydro-973.geojson` (instantané de repli)                                                                                              |
| **Attribution** | Hub'Eau — hydrométrie temps réel (Vigicrues, DGTM Guyane)                                                                                                               |

Transformation : les 22 stations en service du département, **préparées hors du MCP** : propriétés
`code_station`, `nom`, `commune`, et le dernier relevé de hauteur (`resultat_obs`, en millimètres,
`date_obs` en heure universelle) connu le 22/12/2026. En ligne, les 18 relevés les plus récents de
l'emprise sont fusionnés sur les stations par `code_station`. Le service répond avec
`Access-Control-Allow-Origin: *` (mesuré le 22/12/2026). Les relevés sont des mesures brutes, non
validées par le producteur.

## 12. GBIF — faune emblématique

| Champ           | Valeur                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | `https://api.gbif.org/v1/occurrence/search?country=GF&hasCoordinate=true&hasGeospatialIssue=false&taxonKey=<clé>&license=CC0_1_0&license=CC_BY_4_0&limit=50` |
| **Licence**     | CC BY 4.0 (toutes les occurrences retenues ; les observations sous CC BY-NC sont écartées à la source)                                                       |
| **Fichier**     | `layers/faune_gbif/data/faune-gbif-973.json`                                                                                                                 |
| **Attribution** | GBIF.org — occurrences sous CC BY 4.0                                                                                                                        |

Transformation, **hors du MCP** : une requête par espèce, 50 occurrences au plus — jaguar
(`5219426`), coq-de-roche orange (`5230373`), caïman noir (`2441409`), ara rouge (`5959227`), tapir
du Brésil (`2440898`), loutre géante (`2433681`), harpie féroce (`2480516`) ; 306 occurrences. Le
fichier garde la **forme de l'API** (enveloppe `results`), que le bloc `gbif` de
`config/core/mapping.json` normalise à la lecture. Champs gardés : `key`, `jeu_gbif` (le `datasetKey` de GBIF, renommé), `license`,
la classification, `basisOfRecord`, `year`, `eventDate` (le jour), `iucnRedListCategory`, la
position arrondie à quatre décimales ; `vernacularName` (le nom français) est **ajouté**. Les noms
d'observateurs ne sont pas repris. Les occurrences des inventaires TAXREF, placées au centre du
territoire, sont écartées. Chaque occurrence garde son `jeu_gbif`, qui nomme son producteur sur
`https://www.gbif.org/dataset/<jeu_gbif>` ; les onze jeux : `4fa7b334…` (eBird), `09ba0f35…`
(GEPOG, Faune Guyane), `e5e93769…` (enquête chasse, ONCFS), `e869945c…` (suivi jaguar et puma),
`50c9509d…` (iNaturalist, occurrences sous CC BY seulement), `5d1e5f0d…`, `d4f0993a…` et `5e018b4b…`
(CardObs), `6aae6e06…` (grands félins), `f946666e…` (ZNIEFF), `89f4279a…` (Parc amazonien, Saül).

## 13. IGN — bâtiments en tuiles vectorielles (BD TOPO®)

| Champ           | Valeur                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------ |
| **Source**      | `https://data.geopf.fr/tms/1.0.0/BDTOPO/{z}/{x}/{y}.pbf`, couche `batiment`, **en direct** |
| **Licence**     | Licence Ouverte 2.0                                                                        |
| **Fichier**     | aucun : la couche `bati_vt` lit les tuiles de la Géoplateforme                             |
| **Attribution** | IGN — BD TOPO® (tuiles vectorielles de la Géoplateforme)                                   |

Aucune transformation. La couche `batiment` existe à partir du zoom 15 ; le service répond avec
`Access-Control-Allow-Origin: *` (mesuré le 22/12/2026) et sa grille est celle de MapLibre (`xyz`).

## 14. Comptes dérivés à l'affichage

`nb_sites`, sur les communes, n'est pas une donnée publiée : la jointure spatiale le calcule dans
le navigateur, en comptant les points de `sites-973.geojson` dans chaque contour.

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
