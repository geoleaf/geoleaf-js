# LICENSE-DATA — profil interne « Banc d'essai »

> Licences et attributions des jeux de données du profil `profiles/_banc/`. Chaque fichier sous
> `layers/*/data/` est un **instantané** daté du 22/12/2026 (section 21 : 27/12/2026), préparé par le serveur MCP de GeoLeaf
> (`prepare_data`) sauf mention contraire. Se lisent en direct : le fond de carte, les séismes, la pluie, les crues, la température de la mer, les tuiles de
> démonstration de MapLibre et le relief de l'Annapurna.
>
> Emprise : le monde sans l'Antarctique. Les codes de pays sont ceux de l'ISO 3166 à trois lettres ;
> le Kosovo porte `XKX`, le code de la Banque mondiale.

---

## 1. Natural Earth — contours des pays (1:50 000 000)

| Champ           | Valeur                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson` |
| **Licence**     | Domaine public                                                                                                   |
| **Fichier**     | `layers/pays/data/pays-monde.geojson`                                                                            |
| **Attribution** | Made with Natural Earth                                                                                          |

Transformation : l'Antarctique écarté (`filter` inversé), propriétés `code` (`ISO_A3_EH`), `nom`
(`NAME_FR`) et `continent` gardées ; contours simplifiés par Visvalingam sur arcs partagés à 5 km
(230 pays, 1,08 Mo ; à 8 km, quatorze petits pays disparaissaient). Kosovo recodé `XKX` et continents
traduits **à la main** : le MCP n'a pas d'étape de recodage de valeurs. Somaliland, Chypre du Nord et
le Siachen gardent le code `-99` de la source et ne joignent aucune ligne.

## 2. Table des pays — fusionnée hors du MCP

`layers/pays/data/pays-monde.csv` réunit, par code de pays, les colonnes des sections 3 à 5. Chaque
table est préparée à part par le MCP ; la fusion par code se fait **hors du MCP**, une jointure ne
lisant qu'une table. Seuls les codes à trois lettres sont gardés (les agrégats `OWID_*`, `AFE`…
sont écartés), le code `OWID_KOS` devenant `XKX`. Licence de l'ensemble : CC BY 4.0.
Valeurs arrondies à deux décimales le 22/12/2026, pour la fiche et le tableau des pays.

## 3. Our World in Data — CO₂, température, espérance de vie

| Champ           | Valeur                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://ourworldindata.org/grapher/co-emissions-per-capita.csv`, `…/annual-temperature-anomalies.csv`, `…/life-expectancy.csv`                                   |
| **Licence**     | CC BY 4.0                                                                                                                                                         |
| **Colonnes**    | `co2_2024` ; `temp_2025` ; `esperance_2023`                                                                                                                       |
| **Attribution** | Our World in Data — Global Carbon Budget (CO₂) ; Copernicus C3S, ERA5 (anomalie de température à la moyenne de 1991-2020) ; Nations unies, WPP (espérance de vie) |

Étapes : `filter` sur les années repères, `keep`, `pivot` sur l'année. Le CO₂ s'arrête à 2024 : la
valeur de 2025 publiée est une projection.

## 4. Ember — électricité renouvelable

| Champ           | Valeur                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv` |
| **Licence**     | CC BY 4.0                                                                                                 |
| **Colonnes**    | `ren_2024`                                                                                                |
| **Attribution** | Ember — Yearly Electricity Data                                                                           |

Filtres : filière `Renewables`, aires de type « pays ou économie », année 2024 (2025 ne couvre
encore que 95 pays) ; `pivot` sur l'année. Instantané : le fichier ne sert pas d'en-tête CORS.

## 5. Banque mondiale — accès à l'électricité

| Champ           | Valeur                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------- |
| **Source**      | `https://api.worldbank.org/v2/country/all/indicator/EG.ELC.ACCS.ZS?format=json&mrv=1&per_page=400` |
| **Licence**     | CC BY 4.0                                                                                          |
| **Colonnes**    | `acces_elec`, `acces_elec_annee` (2024 pour presque tous les pays)                                 |
| **Attribution** | Banque mondiale — World Development Indicators                                                     |

## 6. USGS — séismes de magnitude 4,5 et plus

| Champ           | Valeur                                                                       |
| --------------- | ---------------------------------------------------------------------------- |
| **Source**      | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson` |
| **Licence**     | Domaine public                                                               |
| **Fichier**     | `layers/seismes/data/seismes-snapshot.geojson` (repli)                       |
| **Attribution** | USGS Earthquake Hazards Program                                              |

Lu **en direct** (relevé toutes les 60 s, mise à jour par identifiant) ; l'instantané de 102 séismes
ne sert que si le flux ne répond pas.

## 7. NASA FIRMS — feux actifs

| Champ           | Valeur                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_Global_24h.csv` |
| **Licence**     | Domaine public (données de la NASA, sans restriction d'usage)                                           |
| **Fichier**     | `layers/feux_actifs/data/feux-actifs.geojson`                                                           |
| **Attribution** | NASA FIRMS — NOAA-21 VIIRS                                                                              |

Instantané du 21/12/2026 : le CSV ne sert pas d'en-tête CORS. Détections de confiance haute seulement
(3 116 sur 46 513) ; heure et passage (« Détection de jour », « Détection de nuit ») remis en forme,
puissance radiative retypée, **à la main**.

## 8. NOAA NCEI — cyclones (IBTrACS)

| Champ           | Valeur                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | `https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.last3years.list.v04r01.csv` |
| **Licence**     | Domaine public                                                                                                                                         |
| **Fichiers**    | `layers/cyclones/data/cyclones.geojson`, `layers/cyclones/data/cyclones-categories.csv`                                                                |
| **Attribution** | NOAA NCEI — IBTrACS v04r01                                                                                                                             |

Saisons 2024 à 2026 : `skipRows` sur la ligne d'unités, `points`, `track` par identifiant ordonné par
date (322 trajectoires), `simplify` à 3 km. La plus haute catégorie atteinte ne sort pas de `track`,
qui garde les colonnes du premier point : une table des catégories 1 à 5 atteintes par cyclone
(`pivot`), jointe aux trajectoires, la porte.

## 9. WRI — centrales électriques de 500 MW et plus

| Champ           | Valeur                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://wri-dataportal-prod.s3.amazonaws.com/manual/global_power_plant_database_v_1_3.zip`, entrée `global_power_plant_database.csv` |
| **Licence**     | CC BY 4.0                                                                                                                             |
| **Fichier**     | `layers/centrales/data/centrales.geojson`                                                                                             |
| **Attribution** | World Resources Institute — Global Power Plant Database                                                                               |

3 234 centrales. Filières traduites et nombres retypés **à la main** (`points` laisse les cellules en
texte). Préparées en FlatGeobuf, livrées en GeoJSON : une couche FlatGeobuf visible dans un thème
perdait sa légende et son restyle. Base figée en 2021, ce que dit la description du thème. Le nom
français du pays (`pays_fr`) est ajouté à côté de celui de la source : voir la section 20.

## 10. UNESCO — World Heritage List

| Champ           | Valeur                                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/exports/geojson?select=id_no,name_fr,date_inscribed,danger,category,states_names,transboundary,area_hectares,geo_point_2d` |
| **Licence**     | CC BY-SA 4.0                                                                                                                                                                                 |
| **Fichier**     | `layers/unesco/data/unesco-biens.geojson`                                                                                                                                                    |
| **Attribution** | UNESCO World Heritage Centre                                                                                                                                                                 |

Lien `https://whc.unesco.org/fr/list/<id>` ajouté à chaque bien le 22/12/2026 (non vérifié par requête : le site refuse les robots).
`select` réduit l'export à 624 Ko (24,6 Mo entier). 1 271 biens sur 1 273 (deux sans géométrie),
en MultiPoint : un point par composante. Catégories, péril et liste des États recodés **à la main**.
Les noms français des États (`etats_fr`) sont ajoutés à côté de ceux de la source : voir la section 20.
Les images de l'UNESCO, sous leur propre droit, ne sont pas reprises. ⚠️ CC BY-SA : un dérivé de ce
fichier se partage sous la même licence.

## 11. OurAirports — grands aéroports

| Champ           | Valeur                                                           |
| --------------- | ---------------------------------------------------------------- |
| **Source**      | `https://davidmegginson.github.io/ourairports-data/airports.csv` |
| **Licence**     | Domaine public                                                   |
| **Fichier**     | `layers/aeroports/data/aeroports-monde.geojson`                  |
| **Attribution** | OurAirports                                                      |

Type `large_airport` à vols réguliers : 1 149 aéroports, étiquetés par leur code IATA.

## 12. Espérance de vie en classes calculées — reprise de `statistiques`

| Champ           | Valeur                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------- |
| **Sources**     | Natural Earth `ne_110m_admin_0_countries` ; Our World in Data, `life-expectancy.csv`            |
| **Licences**    | Domaine public ; CC BY 4.0                                                                      |
| **Fichiers**    | `layers/pays_esperance_vie/data/pays_esperance_vie.geojson`, `…/data/esperance_vie.csv`         |
| **Attribution** | Made with Natural Earth ; Our World in Data — Life expectancy at birth, CC BY 4.0 (obligatoire) |

Couche reprise telle quelle du profil `statistiques` supprimé : contours au 1:110 000 000 (clé
`ADM0_A3`, le seul code sans sentinelle `-99` à cette échelle), table **longue** des années 2000 et
suivantes, dont la couche lit 2023 par `join.where` et retire le préfixe `OWID_` par `join.keys`.

## 13. OpenStreetMap — sentiers célèbres

| Champ           | Valeur                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://api.openstreetmap.org/api/0.6/relation/<id>/full.json`, relations 104369, 17548991, 17130941, 2376237 |
| **Licence**     | ODbL 1.0                                                                                                       |
| **Fichier**     | `layers/sentiers/data/sentiers.geojson`                                                                        |
| **Attribution** | © les contributeurs d'OpenStreetMap (obligatoire)                                                              |

Quatre relations de randonnée lues le 22/12/2026 : Tongariro Alpine Crossing, trek du camp de base de
l'Annapurna, Kumano Kodō (Akagi-goe), chemin du Salkantay. Tronçons mis bout à bout (aucun écart),
simplifiés à 8 m, longueur recalculée ; nom français, pays et description ajoutés **à la main**.
⚠️ ODbL : un dérivé de ce fichier se partage sous la même licence.

## 14. Natural Earth — capitales et grandes villes

| Champ           | Valeur                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_populated_places_simple.geojson` |
| **Licence**     | Domaine public                                                                                                          |
| **Fichier**     | `layers/villes/data/villes.json`                                                                                        |
| **Attribution** | Made with Natural Earth                                                                                                 |

243 villes, remises en table plate (une ligne par ville, latitude et longitude en colonnes) : la couche
les lit par la correspondance de champs `config/core/mapping.json`. Noms en anglais, tels que la source
les donne, avec le nom français du pays (`pays_fr`, section 20) ; population de l'agglomération (`pop_max`).

## 15. Peter Bird, Hugo Ahlenius — limites des plaques tectoniques

| Champ           | Valeur                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------- |
| **Source**      | `https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json` |
| **Licence**     | Open Data Commons Attribution License (ODC-By) 1.0                                              |
| **Fichier**     | `layers/plaques/data/plaques.fgb`                                                               |
| **Attribution** | Peter Bird (PB2002, 2003), Hugo Ahlenius — Nordpil (obligatoire)                                |

241 limites du modèle PB2002 (Bird, _An updated digital model of plate boundaries_, 2003), converties
en FlatGeobuf sans index spatial par la bibliothèque `flatgeobuf` ; colonnes renommées en français.

## 16. NASA GIBS — température de surface de la mer et vues du carnet

| Champ           | Valeur                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**      | `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/` — `GHRSST_L4_MUR_Sea_Surface_Temperature`, `BlueMarble_ShadedRelief_Bathymetry` ; légende `https://gibs.earthdata.nasa.gov/legends/GHRSST_Sea_Surface_Temperature_H.png` |
| **Licence**     | Domaine public (données de la NASA, sans restriction d'usage)                                                                                                                                                                  |
| **Fichier**     | aucun : tuiles lues en direct (`layers/temperature_mer/`, images du carnet)                                                                                                                                                    |
| **Attribution** | NASA EOSDIS GIBS — JPL MUR, GHRSST                                                                                                                                                                                             |

En-tête `Access-Control-Allow-Origin: *` mesuré le 22/12/2026 sur les tuiles et la légende. La date
`default` rend l'analyse la plus récente (le 21/12/2026 ce jour-là). L'image VIIRS du jour a été
écartée : la journée en cours n'y couvre qu'une partie du globe, le reste en noir.

## 17. MapLibre — tuiles vectorielles de démonstration

| Champ           | Valeur                                                                        |
| --------------- | ----------------------------------------------------------------------------- |
| **Source**      | `https://demotiles.maplibre.org/tiles/{z}/{x}/{y}.pbf`, couche `geolines`     |
| **Licence**     | Domaine public (Natural Earth) ; dépôt `maplibre/demotiles` sous BSD-3-Clause |
| **Fichier**     | aucun : tuiles lues en direct (`layers/geolignes/`)                           |
| **Attribution** | Natural Earth, tuiles de démonstration MapLibre                               |

En-tête `Access-Control-Allow-Origin: *` mesuré le 22/12/2026. Zooms 0 à 6.

## 18. Terrain Tiles — relief de l'Annapurna (GeoTIFF en ligne)

| Champ           | Valeur                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://s3.amazonaws.com/elevation-tiles-prod/geotiff/8/187/106.tif`                                      |
| **Licence**     | Données ouvertes ; sources et crédits : `https://github.com/tilezen/joerd/blob/master/docs/attribution.md` |
| **Fichier**     | aucun : image lue en direct par requêtes partielles (`layers/relief_annapurna/`)                           |
| **Attribution** | Terrain Tiles (Mapzen, Tilezen) et leurs sources (obligatoire)                                             |

Lecture depuis un navigateur mesurée le 22/12/2026 (512 × 512, EPSG:3857, une bande). Même jeu que le
relief du fond de carte. Une image Sentinel-2 en UTM a été écartée : le greffon ne reprojette pas.

## 19. Jeux de démonstration rédigés pour le profil

| Champ        | Valeur                                                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| **Source**   | rédigés pour le profil, les 22 et 30/12/2026                                                                            |
| **Licence**  | celle du dépôt (MIT)                                                                                                    |
| **Fichiers** | `layers/carnet/data/carnet.geojson`, `layers/zones_etude/data/zones-etude.geojson`, `layers/traces/data/traces.geojson` |

Huit lieux d'un carnet de voyage, trois rectangles et deux lignes : ils servent à montrer l'édition, et ne sont pas
une source. Les statuts et les notes du carnet sont fictifs. Les liens mènent à Wikipédia ; les images
sont des tuiles NASA Blue Marble (section 16).

## 20. Natural Earth — noms français des pays

Les noms français des couches `unesco`, `villes` et `centrales` viennent du champ `NAME_FR` du fichier
de la section 1 (domaine public), rapproché des noms anglais de la source (`NAME_EN`, `NAME`,
`NAME_LONG`, `ADMIN`…). Les noms anglais restent dans la donnée : la recherche trouve les deux. Douze
graphies que Natural Earth n'a pas (« Bolivia (Plurinational State of) », « Viet Nam », « Congo
(Kinshasa) »…) sont rapprochées du même pays **à la main**. Deux entrées de la liste de l'UNESCO sans
équivalent dans Natural Earth sont traduites **à la main** : « Holy See » et « Jerusalem (Site proposed
by Jordan) ».

## 21. FAO et Our World in Data — part de forêt, 1990 à 2025

| Champ           | Valeur                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://ourworldindata.org/grapher/forest-area-as-share-of-land-area.csv`, extraction du 27/12/2026 ; contours de la section 12 |
| **Licence**     | CC BY 4.0 ; contours : domaine public                                                                                            |
| **Fichier**     | `layers/pays_foret/data/pays_foret.geojson`                                                                                      |
| **Attribution** | FAO, Global Forest Resources Assessment, traitement Our World in Data (obligatoire) ; Natural Earth                              |

Préparé **hors du MCP** : la part de forêt en 1990 et en 2025, et une colonne par année (`e1990` à
`e2025`), l'écart avec 1990 en points, arrondis au dixième. À partir de 1990, une seule définition vaut pour tous
les pays : un terrain de plus d'un demi-hectare, couvert à plus de 10 % par des arbres de cinq mètres ;
les plantations y sont comptées. Les années antérieures, de sources diverses, sont écartées. Neuf
territoires n'ont aucune valeur et le Soudan du Sud n'en a pas en 1990 : la carte les laisse sans couleur.

## 22. NASA GIBS — pluie observée et eau inhabituelle

| Champ           | Valeur                                                                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi` (`IMERG_Precipitation_Rate`), `…/wmts/epsg3857/best/VIIRS_Combined_Flood_3-Day/…` |
| **Licence**     | Domaine public                                                                                                                                |
| **Couches**     | `crues_pluie`, `crues_eau`, `pluie_observee`                                                                                                  |
| **Attribution** | NASA EOSDIS GIBS — GPM IMERG ; NASA LANCE, EOSDIS GIBS — VIIRS                                                                                |

Lues en direct, une image par jour. La pluie est un débit moyen du jour, en millimètres par heure ; elle paraît le
lendemain. L'eau inhabituelle se déduit de trois jours d'images : le rouge est de l'eau hors de son lit habituel, le gris
une zone sans donnée, souvent des nuages.

## 23. Environnement et Changement climatique Canada — pluie prévue

| Champ           | Valeur                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------ |
| **Source**      | `https://geo.weather.gc.ca/geomet` (`GDPS_15km_Precip-Accum6h`)                                  |
| **Licence**     | [ECCC Data Servers End-use Licence 2.1](https://eccc-msc.github.io/open-data/licence/readme_en/) |
| **Couche**      | `pluie_prevue`                                                                                   |
| **Attribution** | Environnement et Changement climatique Canada — SMDP, GeoMet                                     |

Lue en direct : le modèle mondial, cumul des six heures précédentes. La politique d'usage du service interdit la copie en
masse des tuiles : cette couche ne se prépare pas pour le hors ligne.

## 24. Séries annuelles — température, CO₂, électricité renouvelable, espérance de vie

| Champ           | Valeur                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**      | `https://ourworldindata.org/grapher/annual-temperature-anomalies.csv`, `…/co-emissions-per-capita.csv`, `…/life-expectancy.csv` ; Ember, le fichier de la section 4 ; extraction du 30/12/2026                                                             |
| **Licence**     | CC BY 4.0                                                                                                                                                                                                                                                  |
| **Fichiers**    | `layers/pays_temperature/data/pays_temperature.csv` (1950 à 2025), `layers/pays_co2/data/pays_co2.csv` (1950 à 2024), `layers/pays_renouvelables/data/pays_renouvelables.csv` (2000 à 2024), `layers/pays_esperance/data/pays_esperance.csv` (1950 à 2023) |
| **Attribution** | Copernicus C3S, ERA5 ; Global Carbon Budget ; Nations unies, WPP — traitement Our World in Data ; Ember, Yearly Electricity Data                                                                                                                           |

Préparé **hors du MCP** : une colonne par année, arrondie à deux décimales, `OWID_KOS` devenant `XKX`. Les
contours sont ceux de la section 1, lus dans le dossier de la couche `pays` : un seul fichier pour toutes les
cartes. Le CO₂ s'arrête à 2024, la valeur de 2025 étant une projection. Les couches `unesco_inscription` et
`cyclones_saisons` lisent de même les fichiers des sections 10 et 8.

## Fond de carte

Esri, OpenTopoMap (CC-BY-SA, données OpenStreetMap et SRTM) et IGN — Géoportail, lus en direct, chacun sous son attribution affichée.

## Récapitulatif

| Jeu                    | Licence        | Usage commercial |            Attribution             |
| ---------------------- | -------------- | :--------------: | :--------------------------------: |
| Natural Earth          | Domaine public |        ✅        |            Recommandée             |
| Our World in Data      | CC BY 4.0      |        ✅        |            Obligatoire             |
| Ember                  | CC BY 4.0      |        ✅        |            Obligatoire             |
| Banque mondiale        | CC BY 4.0      |        ✅        |            Obligatoire             |
| USGS, NASA FIRMS, NOAA | Domaine public |        ✅        |            Recommandée             |
| WRI                    | CC BY 4.0      |        ✅        |            Obligatoire             |
| UNESCO                 | CC BY-SA 4.0   |        ✅        | Obligatoire, partage à l'identique |
| OurAirports            | Domaine public |        ✅        |            Recommandée             |
| OpenStreetMap          | ODbL 1.0       |        ✅        | Obligatoire, partage à l'identique |
| Bird, Ahlenius         | ODC-By 1.0     |        ✅        |            Obligatoire             |
| NASA GIBS              | Domaine public |        ✅        |            Recommandée             |
| ECCC GeoMet            | ECCC 2.1       |        ✅        |            Obligatoire             |
| Terrain Tiles          | Ouverte        |        ✅        |            Obligatoire             |
