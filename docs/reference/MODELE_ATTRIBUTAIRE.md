# Modèle attributaire des profils — vue dérivée

> 🛑 **GÉNÉRÉ — ne pas éditer à la main.** Régénérer par `npm run gen:attributes-report`.
> Gaté par `gen:attributes-report:check` dans `npm run ci:local` : une édition manuelle,
> ou un profil modifié sans régénération, fait rougir la CI.

C'est la **lisibilité en tableau plat** que la décision **Q1** a refusé de satisfaire par un
fichier de configuration global — un `attributes.json` par profil aurait pu pointer une couche
supprimée, et la garde d'écriture **A14** y serait redevenue un script maison au lieu d'une règle
de schéma pure. Le besoin de LECTURE est réel ; il se sert par une vue dérivée, qui ne peut pas
diverger de sa source.

## Comment lire ce tableau

- **`T P S`** — les trois surfaces de lecture, par l'initiale de leur clé : **t**ooltip
  (l'infobulle), **p**opup (la bulle), **s**idepanel (le panneau latéral). Un `·`
  signifie que le champ n'y apparaît pas.
- **★** marque le champ désigné par `attributes.titleField` de sa couche.
- **`primitive`** dit ce que la valeur **EST** dans le GeoJSON ; **`widget`** dit comment on la
  montre. Le couple est contraint par une liste blanche que `validate:profiles` oppose au build.
- ⚠️ Une colonne **`uses`** a figuré ici du 02/08 au 06/08/2026 — bloc de liaisons vers les
  sous-systèmes secondaires, **retiré** parce qu'il ajoutait une 4ᵉ liste de noms de champs sans en
  remplacer aucune (décision **A3‴**).

## Décompte

| Mesure | Valeur |
| --- | --- |
| Couches portant un bloc `attributes` | 112 |
| Champs déclarés | 510 |
| Couches **non migrées** (bloc legacy restant) | 0 |
| Couches sans aucune déclaration de lecture | 30 |

✅ **Aucune couche ne reste sur le bloc legacy.** Le compteur de migration est à zéro.

⚠️ Les couches sans aucune déclaration n'ont **rien à migrer** : elles n'entrent jamais dans le
chemin de rendu, et le retrait du mode `"all"` ne les touche donc pas.

## Le tableau

| Profil | Couche | Champ | Libellé | primitive | widget | I B P | mode | présentation | edit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| _banc | aeroports | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | aeroports | `properties.ville` | Ville | `string` | `text` | `· P S` | rendered | — | — |
| _banc | aeroports | `properties.pays` | Pays (code ISO) | `string` | `text` | `· P S` | rendered | — | — |
| _banc | aeroports | `properties.iata` | Code IATA | `string` | `text` | `· P S` | rendered | — | — |
| _banc | aeroports | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| _banc | carnet | `properties.titre ★` | Titre | `string` | `text` | `T P S` | rendered | title | requis |
| _banc | carnet | `properties.vue_satellite` | Vue satellite | `string` | `image` | `· · S` | rendered | hero | — |
| _banc | carnet | `properties.categoryId` | Catégorie | `string` | `badge` | `· P S` | rendered | category | oui |
| _banc | carnet | `properties.subCategoryId` | Type de lieu | `string` | `badge` | `· P S` | rendered | subcategory | oui |
| _banc | carnet | `properties.statut` | Statut | `string` | `badge` | `· P S` | rendered | — | oui |
| _banc | carnet | `properties.note` | Note personnelle | `number` | `rating` | `· P S` | rendered | — | — |
| _banc | carnet | `properties.description` | Résumé | `string` | `longtext` | `· P S` | rendered | — | oui |
| _banc | carnet | `properties.description_longue` | Description | `string` | `longtext` | `· · S` | rendered | accordéon+ | oui |
| _banc | carnet | `properties.services` | Sur place | `string[]` | `list` | `· · S` | rendered | accordéon | oui |
| _banc | carnet | `properties.horaires` | Périodes d'ouverture | `object[]` | `table` | `· · S` | rendered | accordéon | oui |
| _banc | carnet | `properties.galerie` | Vues satellite à trois échelles | `string[]` | `gallery` | `· · S` | rendered | accordéon | — |
| _banc | carnet | `properties.photo` | Ma photo | `string` | `image` | `· · S` | rendered | — | oui |
| _banc | carnet | `properties.photos` | Mes photos | `string[]` | `gallery` | `· · S` | rendered | accordéon | oui |
| _banc | carnet | `properties.mots_cles` | Mots-clés | `string[]` | `tags` | `· · S` | rendered | — | oui |
| _banc | carnet | `properties.site_web` | En savoir plus | `string` | `url` | `· · S` | rendered | — | oui |
| _banc | carnet | `properties.titre ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| _banc | centrales | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | centrales | `properties.pays_fr` | Pays | `string` | `text` | `· P S` | rendered | — | — |
| _banc | centrales | `properties.filiere` | Filière | `string` | `text` | `· P S` | rendered | — | — |
| _banc | centrales | `properties.puissance_mw` | Puissance (MW) | `number` | `number` | `· P S` | rendered | — | — |
| _banc | centrales | `properties.mise_en_service` | Mise en service | `string` | `text` | `· P S` | rendered | — | — |
| _banc | cyclones | `properties.NAME ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | cyclones | `properties.SEASON` | Saison | `string` | `text` | `· P S` | rendered | — | — |
| _banc | cyclones_saisons | `properties.NAME ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | cyclones_saisons | `properties.SEASON` | Saison | `string` | `text` | `· P S` | rendered | — | — |
| _banc | feux_actifs | `properties.periode ★` | Détection | `string` | `text` | `T P S` | rendered | title | — |
| _banc | feux_actifs | `properties.acq_date` | Date de détection | `string` | `date` | `· P S` | rendered | — | — |
| _banc | feux_actifs | `properties.heure_utc` | Heure (UTC) | `string` | `text` | `· P S` | rendered | — | — |
| _banc | feux_actifs | `properties.frp` | Puissance radiative (MW) | `number` | `number` | `· P S` | rendered | — | — |
| _banc | geolignes | `properties.name ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | pays | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| _banc | pays | `properties.continent` | Continent | `string` | `text` | `· P S` | rendered | — | — |
| _banc | pays | `properties.co2_2024` | CO₂ par habitant en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays | `properties.temp_2025` | Écart de température en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays | `properties.ren_2024` | Électricité renouvelable en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays | `properties.acces_elec` | Accès à l'électricité | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays | `properties.esperance_2023` | Espérance de vie en 2023 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays | `properties.nb_aeroports` | Grands aéroports | `number` | `number` | `· · S` | rendered | — | — |
| _banc | pays | `properties.nb_centrales` | Centrales de 500 MW et plus | `number` | `number` | `· · S` | rendered | — | — |
| _banc | pays | `properties.puissance_centrales_mw` | Puissance de ces centrales | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_co2 | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| _banc | pays_co2 | `properties.co2` | CO₂ par habitant, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| _banc | pays_co2 | `properties.co2_1950` | CO₂ par habitant en 1950 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_co2 | `properties.co2_2024` | CO₂ par habitant en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_esperance | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| _banc | pays_esperance | `properties.esperance` | Espérance de vie, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| _banc | pays_esperance | `properties.esperance_1950` | Espérance de vie en 1950 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_esperance | `properties.esperance_2023` | Espérance de vie en 2023 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_esperance_vie | `properties.NAME_FR ★` | Pays | `string` | `text` | `T P S` | rendered | — | — |
| _banc | pays_esperance_vie | `properties.esperance_vie` | Espérance de vie (ans) | `number` | `number` | `T P S` | rendered | — | — |
| _banc | pays_foret | `properties.NAME_FR ★` | Pays | `string` | `text` | `T P S` | rendered | — | — |
| _banc | pays_foret | `properties.evolution` | Évolution depuis 1990, à la date montrée (points) | `number` | `number` | `T P S` | rendered | — | — |
| _banc | pays_foret | `properties.foret_1990` | Part de forêt en 1990 (% des terres) | `number` | `number` | `· P S` | rendered | — | — |
| _banc | pays_foret | `properties.foret_2025` | Part de forêt en 2025 (% des terres) | `number` | `number` | `· P S` | rendered | — | — |
| _banc | pays_renouvelables | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| _banc | pays_renouvelables | `properties.ren` | Part des renouvelables, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| _banc | pays_renouvelables | `properties.ren_2000` | Part des renouvelables en 2000 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_renouvelables | `properties.ren_2024` | Part des renouvelables en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_temperature | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| _banc | pays_temperature | `properties.temp` | Écart de température, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| _banc | pays_temperature | `properties.temp_1950` | Écart de température en 1950 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | pays_temperature | `properties.temp_2025` | Écart de température en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| _banc | plaques | `properties.nom ★` | Limite | `string` | `text` | `T P S` | rendered | title | — |
| _banc | plaques | `properties.plaque_a` | Plaque A | `string` | `text` | `· P S` | rendered | — | — |
| _banc | plaques | `properties.plaque_b` | Plaque B | `string` | `text` | `· P S` | rendered | — | — |
| _banc | plaques | `properties.source` | Source | `string` | `text` | `· · S` | rendered | — | — |
| _banc | seismes | `properties.place ★` | Lieu | `string` | `text` | `T P S` | rendered | title | — |
| _banc | seismes | `properties.mag` | Magnitude | `number` | `number` | `· P S` | rendered | — | — |
| _banc | seismes | `properties.time` | Date | `string` | `date` | `· P S` | rendered | — | — |
| _banc | sentiers | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | sentiers | `properties.pays` | Pays | `string` | `text` | `· P S` | rendered | — | — |
| _banc | sentiers | `properties.distance_km` | Longueur | `number` | `metric` | `· P S` | rendered | — | — |
| _banc | sentiers | `properties.description` | Description | `string` | `longtext` | `· · S` | rendered | — | — |
| _banc | sentiers | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| _banc | sentiers | `properties.nom ★` | Profil | `string` | `action` | `· P S` | rendered | — | — |
| _banc | sentiers | `properties.nom ★` | Suivre le tracé | `string` | `action` | `· · S` | rendered | — | — |
| _banc | sentiers | `properties.nom ★` | GPX | `string` | `action` | `· · S` | rendered | — | — |
| _banc | traces | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | requis |
| _banc | traces | `properties.categorie` | Milieu | `string` | `badge` | `· P S` | rendered | — | oui |
| _banc | traces | `properties.description` | Description | `string` | `longtext` | `· · S` | rendered | — | oui |
| _banc | unesco | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | unesco | `properties.etats_fr` | États | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco | `properties.categorie` | Catégorie | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco | `properties.inscription` | Inscrit en | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco | `properties.en_peril` | En péril | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco | `properties.surface_ha` | Surface (ha) | `number` | `number` | `· · S` | rendered | — | — |
| _banc | unesco | `properties.lien` | Fiche sur le site de l'UNESCO | `string` | `link` | `· · S` | rendered | — | — |
| _banc | unesco | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| _banc | unesco_inscription | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| _banc | unesco_inscription | `properties.etats_fr` | États | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco_inscription | `properties.categorie` | Catégorie | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco_inscription | `properties.inscription` | Inscrit en | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco_inscription | `properties.en_peril` | En péril | `string` | `text` | `· P S` | rendered | — | — |
| _banc | unesco_inscription | `properties.surface_ha` | Surface (ha) | `number` | `number` | `· · S` | rendered | — | — |
| _banc | unesco_inscription | `properties.lien` | Fiche sur le site de l'UNESCO | `string` | `link` | `· · S` | rendered | — | — |
| _banc | unesco_inscription | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| _banc | villes | `properties.nom ★` | Ville | `string` | `text` | `T P S` | rendered | title | — |
| _banc | villes | `properties.categoryId` | Statut | `string` | `badge` | `· P S` | rendered | category | — |
| _banc | villes | `properties.pays` | Pays | `string` | `text` | `· P S` | rendered | — | — |
| _banc | villes | `properties.population` | Population de l'agglomération | `number` | `number` | `· P S` | rendered | — | — |
| _banc | villes | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| _banc | zones_etude | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | requis |
| _banc | zones_etude | `properties.categorie` | Milieu | `string` | `badge` | `· P S` | rendered | — | oui |
| _banc | zones_etude | `properties.description` | Description | `string` | `longtext` | `· · S` | rendered | — | oui |
| _reference | reference-points | `name ★` | Nom | `string` | `text` | `T P S` | rendered | — | requis |
| _reference | reference-points | `categoryId` | Catégorie | `string` | `text` | `· P S` | rendered | — | — |
| europe | aeroports | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | aeroports | `properties.ville` | Ville | `string` | `text` | `· P S` | rendered | — | — |
| europe | aeroports | `properties.ident` | Code OACI | `string` | `text` | `· P S` | rendered | — | — |
| europe | aeroports | `properties.passagers_2024` | Passagers en 2024 | `number` | `number` | `· P S` | rendered | — | — |
| europe | aeroports | `properties.nom ★` | Itinéraire | `string` | `action` | `· P S` | rendered | — | — |
| europe | axes_routiers | `properties.kind ★` | Type | `string` | `text` | `T · ·` | rendered | title | — |
| europe | capitales | `properties.nom ★` | Capitale | `string` | `text` | `T P S` | rendered | title | requis |
| europe | capitales | `properties.pays` | Pays | `string` | `text` | `· P S` | rendered | — | oui |
| europe | capitales | `properties.population` | Population de l'agglomération | `number` | `number` | `· P S` | rendered | — | oui |
| europe | capitales | `properties.note` | Note | `string` | `longtext` | `· · S` | rendered | — | oui |
| europe | capitales | `properties.nom ★` | Itinéraire | `string` | `action` | `· P S` | rendered | — | — |
| europe | centrales | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | centrales | `properties.filiere` | Filière | `string` | `text` | `· P S` | rendered | — | — |
| europe | centrales | `properties.puissance_mw` | Puissance (MW) | `number` | `number` | `· P S` | rendered | — | — |
| europe | centrales | `properties.mise_en_service` | Mise en service | `string` | `text` | `· P S` | rendered | — | — |
| europe | centrales | `properties.nom ★` | Itinéraire | `string` | `action` | `· P S` | rendered | — | — |
| europe | feux | `properties.province ★` | province | `string` | `text` | `T P S` | rendered | title | — |
| europe | feux | `properties.date` | Début du feu | `string` | `date` | `· P S` | rendered | — | — |
| europe | feux | `properties.pays` | Pays (code) | `string` | `text` | `· P S` | rendered | — | — |
| europe | feux | `properties.surface_ha` | Surface brûlée (ha) | `number` | `number` | `· P S` | rendered | — | — |
| europe | feux | `properties.part_natura2000` | Part en site Natura 2000 (%) | `number` | `number` | `· P S` | rendered | — | — |
| europe | feux_historique | `properties.pays ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| europe | feux_historique | `properties.province` | Province ou région | `string` | `text` | `· P S` | rendered | — | — |
| europe | feux_historique | `properties.date` | Début du feu | `string` | `date` | `T P S` | rendered | — | — |
| europe | feux_historique | `properties.surface_ha` | Surface brûlée (ha) | `number` | `number` | `T P S` | rendered | — | — |
| europe | fleuves | `properties.nom ★` | Fleuve | `string` | `text` | `T P S` | rendered | title | — |
| europe | fleuves | `properties.rang` | Rang Natural Earth (0 : les plus grands) | `number` | `number` | `· · S` | rendered | — | — |
| europe | fleuves | `properties.nom ★` | Profil altimétrique | `string` | `action` | `· P S` | rendered | — | — |
| europe | lacs | `properties.nom ★` | Lac | `string` | `text` | `T P S` | rendered | title | — |
| europe | lynx | `properties.vernacularName ★` | Espèce | `string` | `text` | `T P S` | rendered | title | — |
| europe | lynx | `properties.scientificName` | Nom scientifique | `string` | `text` | `· P S` | rendered | — | — |
| europe | lynx | `properties.country` | Pays | `string` | `text` | `· P S` | rendered | — | — |
| europe | lynx | `properties.stateProvince` | Région | `string` | `text` | `· · S` | rendered | — | — |
| europe | lynx | `properties.eventDate` | Date | `string` | `date` | `· P S` | rendered | — | — |
| europe | lynx | `properties.basisOfRecord` | Type d'enregistrement | `string` | `text` | `· · S` | rendered | — | — |
| europe | lynx | `properties.datasetName` | Jeu de données | `string` | `text` | `· · S` | rendered | — | — |
| europe | lynx | `properties.license` | Licence | `string` | `text` | `· · S` | rendered | — | — |
| europe | pays | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays | `properties.pib_2024` | PIB par habitant en 2024 (indice, UE = 100) | `number` | `number` | `· P S` | rendered | — | — |
| europe | pays | `properties.chomage_2025` | Chômage en 2025 (%) | `number` | `number` | `· P S` | rendered | — | — |
| europe | pays | `properties.esperance_2024` | Espérance de vie à la naissance en 2024 (ans) | `number` | `number` | `· P S` | rendered | — | — |
| europe | pays | `properties.ren_2024` | Renouvelables en 2024 (%) | `number` | `number` | `· P S` | rendered | — | — |
| europe | pays | `properties.import_2024` | Électricité importée en 2024 (GWh) | `number` | `number` | `· · S` | rendered | — | — |
| europe | pays | `properties.nb_centrales` | Centrales de 50 MW et plus | `number` | `number` | `· · S` | rendered | — | — |
| europe | pays | `properties.puissance_installee_mw` | Puissance de ces centrales (MW) | `number` | `number` | `· · S` | rendered | — | — |
| europe | pays_chauffage | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays_chauffage | `properties.hdd` | Degrés-jours de chauffage, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| europe | pays_chauffage | `properties.hdd_2000` | Degrés-jours de chauffage en 2000 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_chauffage | `properties.hdd_2025` | Degrés-jours de chauffage en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_chomage | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays_chomage | `properties.chomage` | Taux de chômage, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| europe | pays_chomage | `properties.chomage_2009` | Taux de chômage en 2009 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_chomage | `properties.chomage_2025` | Taux de chômage en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_climatisation | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays_climatisation | `properties.cdd` | Degrés-jours de climatisation, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| europe | pays_climatisation | `properties.cdd_2000` | Degrés-jours de climatisation en 2000 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_climatisation | `properties.cdd_2025` | Degrés-jours de climatisation en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_esperance | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays_esperance | `properties.esperance` | Espérance de vie, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| europe | pays_esperance | `properties.esperance_2005` | Espérance de vie en 2005 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_esperance | `properties.esperance_2024` | Espérance de vie en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_nuitees | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays_nuitees | `properties.nuitees` | Nuitées, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| europe | pays_nuitees | `properties.nuitees_2005` | Nuitées en 2005 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_nuitees | `properties.nuitees_2025` | Nuitées en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_pib | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays_pib | `properties.pib` | PIB par habitant, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| europe | pays_pib | `properties.pib_2000` | PIB par habitant en 2000 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_pib | `properties.pib_2024` | PIB par habitant en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_renouvelables | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| europe | pays_renouvelables | `properties.ren` | Part des renouvelables, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| europe | pays_renouvelables | `properties.ren_2005` | Part des renouvelables en 2005 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | pays_renouvelables | `properties.ren_2024` | Part des renouvelables en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| europe | seismes | `properties.place ★` | Lieu | `string` | `text` | `T P S` | rendered | title | — |
| europe | seismes | `properties.mag` | Magnitude | `number` | `number` | `· P S` | rendered | — | — |
| europe | seismes | `properties.time` | Date | `string` | `date` | `· P S` | rendered | — | — |
| europe | seismes | `properties.magType` | Type de magnitude | `string` | `text` | `· P S` | rendered | — | — |
| europe | seismes | `properties.url` | Fiche USGS | `string` | `url` | `· · S` | rendered | — | — |
| europe | seismes | `properties.place ★` | Itinéraire | `string` | `action` | `· P S` | rendered | — | — |
| guyane | aerodromes | `properties.toponyme ★` | Aérodrome | `string` | `text` | `T P S` | rendered | title | — |
| guyane | aerodromes | `properties.categorie` | Catégorie | `string` | `text` | `· P S` | rendered | — | — |
| guyane | aerodromes | `properties.usage` | Usage | `string` | `text` | `· P S` | rendered | — | — |
| guyane | aerodromes | `properties.code_icao` | Code OACI | `string` | `text` | `· P S` | rendered | — | — |
| guyane | bati_vt | `properties.usage_1 ★` | Usage | `string` | `text` | `T P S` | rendered | title | — |
| guyane | bati_vt | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| guyane | bati_vt | `properties.hauteur` | Hauteur | `number` | `metric` | `· P S` | rendered | — | — |
| guyane | bati_vt | `properties.nombre_d_etages` | Nombre d'étages | `number` | `number` | `· · S` | rendered | — | — |
| guyane | bati_vt | `properties.materiaux_des_murs` | Matériaux des murs | `string` | `text` | `· · S` | rendered | — | — |
| guyane | bus_arrets | `properties.stop_name ★` | Arrêt | `string` | `text` | `T P S` | rendered | title | — |
| guyane | bus_lignes | `properties.trajet ★` | Trajet | `string` | `text` | `T P S` | rendered | title | — |
| guyane | bus_lignes | `properties.ligne` | Ligne | `string` | `text` | `· P S` | rendered | — | — |
| guyane | communes | `properties.nom ★` | Commune | `string` | `text` | `T P S` | rendered | title | — |
| guyane | communes | `properties.acces` | Accès depuis Cayenne | `string` | `text` | `· P S` | rendered | — | — |
| guyane | communes | `properties.pop_2025` | Population (2025) | `number` | `number` | `· P S` | rendered | — | — |
| guyane | communes | `properties.pop_1968` | Population (1968) | `number` | `number` | `· P S` | rendered | — | — |
| guyane | communes | `properties.puissance_kw` | Puissance de production installée | `number` | `metric` | `· P S` | rendered | — | — |
| guyane | communes | `properties.renouvelable_kw` | Puissance renouvelable installée | `number` | `metric` | `· P S` | rendered | — | — |
| guyane | communes | `properties.part_renouvelable` | dont renouvelable | `number` | `metric` | `· · S` | rendered | — | — |
| guyane | communes | `properties.conso_menage_mwh` | Consommation moyenne d'un logement | `number` | `metric` | `· · S` | rendered | — | — |
| guyane | communes | `properties.nb_sites` | Sites à visiter (jointure spatiale) | `number` | `number` | `· · S` | rendered | — | — |
| guyane | communes | `properties.code` | Code Insee | `string` | `text` | `· · S` | rendered | — | — |
| guyane | communes_population | `properties.nom ★` | Commune | `string` | `text` | `T P S` | rendered | title | — |
| guyane | communes_population | `properties.pop` | Population, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| guyane | communes_population | `properties.pop_1968` | Population en 1968 | `number` | `metric` | `· · S` | rendered | — | — |
| guyane | communes_population | `properties.pop_2025` | Population en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| guyane | espaces_proteges | `properties.toponyme ★` | Espace | `string` | `text` | `T P S` | rendered | title | — |
| guyane | espaces_proteges | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| guyane | espaces_proteges | `properties.nature_detaillee` | Précision | `string` | `text` | `· P S` | rendered | — | — |
| guyane | faune_gbif | `properties.vernacularName ★` | Espèce | `string` | `text` | `T P S` | rendered | title | — |
| guyane | faune_gbif | `properties.scientificName` | Nom scientifique | `string` | `text` | `· P S` | rendered | — | — |
| guyane | faune_gbif | `properties.class` | Classe | `string` | `text` | `· · S` | rendered | — | — |
| guyane | faune_gbif | `properties.family` | Famille | `string` | `text` | `· · S` | rendered | — | — |
| guyane | faune_gbif | `properties.year` | Année | `string` | `text` | `· P S` | rendered | — | — |
| guyane | faune_gbif | `properties.eventDate` | Date de l'observation | `string` | `date` | `· · S` | rendered | — | — |
| guyane | faune_gbif | `properties.iucnRedListCategory` | Liste rouge UICN | `string` | `text` | `· · S` | rendered | — | — |
| guyane | faune_gbif | `properties.jeu_gbif` | Jeu de données GBIF | `string` | `text` | `· · S` | rendered | — | — |
| guyane | fleuves | `properties.toponyme ★` | Fleuve | `string` | `text` | `T P S` | rendered | title | — |
| guyane | hydrometrie | `properties.nom ★` | Station | `string` | `text` | `T P S` | rendered | title | — |
| guyane | hydrometrie | `properties.resultat_obs` | Hauteur d'eau | `number` | `metric` | `T P S` | rendered | — | — |
| guyane | hydrometrie | `properties.date_obs` | Relevé du | `string` | `date` | `· P S` | rendered | — | — |
| guyane | hydrometrie | `properties.libelle_statut` | Statut de la mesure | `string` | `text` | `· · S` | rendered | — | — |
| guyane | hydrometrie | `properties.code_station` | Code de la station | `string` | `text` | `· · S` | rendered | — | — |
| guyane | routes | `properties.cpx_numero ★` | Route | `string` | `text` | `T P S` | rendered | title | — |
| guyane | routes | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| guyane | routes | `properties.importance` | Importance (1 = la plus haute) | `string` | `text` | `· P S` | rendered | — | — |
| guyane | sentiers | `properties.toponyme ★` | Sentier | `string` | `text` | `T P S` | rendered | title | — |
| guyane | sentiers | `properties.longueur_km` | Longueur | `number` | `metric` | `· P S` | rendered | — | — |
| guyane | sentiers | `properties.montee_m` | Montée | `number` | `metric` | `· P S` | rendered | — | — |
| guyane | sentiers | `properties.toponyme ★` | Go | `string` | `action` | `· P S` | rendered | — | — |
| guyane | sentiers | `properties.toponyme ★` | Profile | `string` | `action` | `· P S` | rendered | — | — |
| guyane | sentiers | `properties.toponyme ★` | Follow the trail | `string` | `action` | `· · S` | rendered | — | — |
| guyane | sentiers | `properties.toponyme ★` | GPX | `string` | `action` | `· · S` | rendered | — | — |
| guyane | sites | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | requis |
| guyane | sites | `properties.categorie` | Catégorie | `string` | `text` | `· P S` | rendered | — | oui |
| guyane | sites | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | oui |
| guyane | sites | `properties.nom ★` | Itinéraire | `string` | `action` | `· P S` | rendered | — | — |
| guyane | tortues | `properties.species ★` | Espèce | `string` | `text` | `T P S` | rendered | title | — |
| guyane | tortues | `properties.year` | Année | `string` | `text` | `· P S` | rendered | — | — |
| guyane | tortues | `properties.basisOfRecord` | Nature de l'observation | `string` | `text` | `· P S` | rendered | — | — |
| metropole | bati | `properties.usage ★` | Usage principal | `string` | `text` | `T P S` | rendered | title | — |
| metropole | bati | `properties.dpe` | Étiquette énergétique (DPE) | `string` | `text` | `· P S` | rendered | — | — |
| metropole | bati | `properties.annee` | Année de construction | `string` | `text` | `· P S` | rendered | — | — |
| metropole | bati | `properties.hauteur` | Hauteur moyenne (m) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | bornes | `properties.station ★` | station | `string` | `text` | `T P S` | rendered | title | — |
| metropole | bornes | `properties.points_de_charge` | Points de charge | `number` | `number` | `· P S` | rendered | — | — |
| metropole | bornes | `properties.puissance_max_kw` | Puissance la plus forte (kW) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | bornes | `properties.departement` | Département | `string` | `text` | `· P S` | rendered | — | — |
| metropole | campings | `properties.type ★` | Type | `string` | `text` | `T P S` | rendered | title | requis |
| metropole | campings | `properties.commune` | Commune | `string` | `text` | `· P S` | rendered | — | requis |
| metropole | campings | `properties.classement` | Classement | `string` | `text` | `· P S` | rendered | — | oui |
| metropole | campings | `properties.commune` | Go | `string` | `action` | `· P S` | rendered | — | — |
| metropole | chambres_hotes | `properties.commune ★` | commune | `string` | `text` | `T P S` | rendered | title | — |
| metropole | chambres_hotes | `properties.classement` | Classement | `string` | `text` | `· P S` | rendered | — | — |
| metropole | communes | `properties.nom_officiel ★` | Commune | `string` | `text` | `T P S` | rendered | title | — |
| metropole | communes | `properties.code_insee` | Code Insee | `string` | `text` | `· P S` | rendered | — | — |
| metropole | communes | `properties.code_postal` | Code postal | `string` | `text` | `· P S` | rendered | — | — |
| metropole | communes | `properties.population` | Population | `number` | `number` | `· P S` | rendered | — | — |
| metropole | communes | `properties.code_insee_du_departement` | Département | `string` | `text` | `· · S` | rendered | — | — |
| metropole | departements | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| metropole | departements | `properties.conso_kwh_hab` | Électricité consommée par habitant (kWh, 2024) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | departements | `properties.points_de_charge` | Points de recharge publics | `number` | `number` | `· P S` | rendered | — | — |
| metropole | departements | `properties.part_voiture` | Trajets domicile-travail en voiture (%) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | departements | `properties.part_transports_commun` | … en transports en commun (%) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | departements | `properties.arretes_catnat` | Arrêtés de catastrophe naturelle depuis 1982 | `number` | `number` | `· · S` | rendered | — | — |
| metropole | departements | `properties.air_qualite` | Air, le 22/12/2026 | `string` | `text` | `· · S` | rendered | — | — |
| metropole | departements | `properties.revenu_median` | Niveau de vie médian (euros, 2023) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | departements | `properties.taux_pauvrete` | Taux de pauvreté (%, 2023) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | departements | `properties.prix_m2_maison` | Prix médian d'une maison (euros/m²) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | departements | `properties.prix_m2_appartement` | Prix médian d'un appartement (euros/m²) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | departements | `properties.population` | Population | `number` | `number` | `· · S` | rendered | — | — |
| metropole | departements | `properties.code` | Département | `string` | `text` | `· · S` | rendered | — | — |
| metropole | departements | `properties.nb_campings` | Campings et aires comptés sur la carte (jointure spatiale) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | gares | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| metropole | gares | `properties.voyageurs_2025` | Voyageurs en 2025 | `number` | `number` | `· P S` | rendered | — | — |
| metropole | gares | `properties.segment_drg` | Catégorie de gare (A, B, C) | `string` | `text` | `· P S` | rendered | — | — |
| metropole | gares | `properties.nom ★` | Go | `string` | `action` | `· P S` | rendered | — | — |
| metropole | hebergements_collectifs | `properties.type ★` | type | `string` | `text` | `T P S` | rendered | title | — |
| metropole | hebergements_collectifs | `properties.commune` | Commune | `string` | `text` | `· P S` | rendered | — | — |
| metropole | hebergements_collectifs | `properties.classement` | Classement | `string` | `text` | `· P S` | rendered | — | — |
| metropole | hebergements_collectifs | `properties.commune` | Go | `string` | `action` | `· P S` | rendered | — | — |
| metropole | hotels | `properties.type ★` | type | `string` | `text` | `T P S` | rendered | title | — |
| metropole | hotels | `properties.commune` | Commune | `string` | `text` | `· P S` | rendered | — | — |
| metropole | hotels | `properties.classement` | Classement | `string` | `text` | `· P S` | rendered | — | — |
| metropole | hotels | `properties.commune` | Go | `string` | `action` | `· P S` | rendered | — | — |
| metropole | niveaux_eau | `properties.code_station ★` | Station | `string` | `text` | `T P S` | rendered | title | — |
| metropole | niveaux_eau | `properties.resultat_obs` | Hauteur d'eau (mm, à l'échelle de la station) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | niveaux_eau | `properties.date_obs` | Mesurée le | `string` | `date` | `· P S` | rendered | — | — |
| metropole | niveaux_eau | `properties.libelle_statut` | Statut de la mesure | `string` | `text` | `· · S` | rendered | — | — |
| metropole | regions | `properties.nom ★` | nom | `string` | `text` | `T P S` | rendered | title | — |
| metropole | regions | `properties.production_mw` | Production (MW, 21/12/2026 à 13 h) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | regions | `properties.consommation_mw` | Consommation (MW) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | regions | `properties.couverture_pct` | Production / consommation (%) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | regions | `properties.part_renouvelable` | Part renouvelable (%) | `number` | `number` | `· P S` | rendered | — | — |
| metropole | regions | `properties.part_nucleaire` | Nucléaire (%) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | regions | `properties.part_eolien` | Éolien (%) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | regions | `properties.part_solaire` | Solaire (%) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | regions | `properties.part_hydraulique` | Hydraulique (%) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | regions | `properties.part_thermique` | Thermique (%) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | regions | `properties.part_bioenergies` | Bioénergies (%) | `number` | `number` | `· · S` | rendered | — | — |
| metropole | reseau_ferre | `properties.statut ★` | statut | `string` | `text` | `T P S` | rendered | title | — |
| metropole | reseau_ferre | `properties.code_ligne` | Ligne | `string` | `text` | `· P S` | rendered | — | — |
| metropole | reseau_ferre | `properties.code_ligne` | Profile | `string` | `action` | `· P S` | rendered | — | — |
| metropole | sentiers | `properties.toponyme ★` | Sentier | `string` | `text` | `T P S` | rendered | title | — |
| metropole | sentiers | `properties.longueur_km` | Longueur | `number` | `metric` | `· P S` | rendered | — | — |
| metropole | sentiers | `properties.montee_m` | Montée | `number` | `metric` | `· P S` | rendered | — | — |
| metropole | sentiers | `properties.toponyme ★` | Go | `string` | `action` | `· P S` | rendered | — | — |
| metropole | sentiers | `properties.toponyme ★` | Profile | `string` | `action` | `· P S` | rendered | — | — |
| metropole | sentiers | `properties.toponyme ★` | Follow the trail | `string` | `action` | `· · S` | rendered | — | — |
| metropole | sentiers | `properties.toponyme ★` | GPX | `string` | `action` | `· · S` | rendered | — | — |
| metropole | stations_hydro | `properties.libelle_station ★` | Station | `string` | `text` | `T P S` | rendered | title | — |
| metropole | stations_hydro | `properties.cours_eau` | Cours d'eau | `string` | `text` | `· P S` | rendered | — | — |
| metropole | stations_hydro | `properties.commune` | Commune | `string` | `text` | `· P S` | rendered | — | — |
| metropole | stations_hydro | `properties.departement` | Département | `string` | `text` | `· P S` | rendered | — | — |
| metropole | stations_hydro | `properties.ouverture` | Ouverte le | `string` | `text` | `· · S` | rendered | — | — |
| metropole | stations_hydro | `properties.code_station` | Code de la station | `string` | `text` | `· · S` | rendered | — | — |
| monde | aeroports | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| monde | aeroports | `properties.ville` | Ville | `string` | `text` | `· P S` | rendered | — | — |
| monde | aeroports | `properties.pays` | Pays (code ISO) | `string` | `text` | `· P S` | rendered | — | — |
| monde | aeroports | `properties.iata` | Code IATA | `string` | `text` | `· P S` | rendered | — | — |
| monde | aeroports | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| monde | carnet | `properties.titre ★` | Titre | `string` | `text` | `T P S` | rendered | title | requis |
| monde | carnet | `properties.vue_satellite` | Vue satellite | `string` | `image` | `· · S` | rendered | hero | — |
| monde | carnet | `properties.categoryId` | Catégorie | `string` | `badge` | `· P S` | rendered | category | oui |
| monde | carnet | `properties.subCategoryId` | Type de lieu | `string` | `badge` | `· P S` | rendered | subcategory | oui |
| monde | carnet | `properties.statut` | Statut | `string` | `badge` | `· P S` | rendered | — | oui |
| monde | carnet | `properties.note` | Note personnelle | `number` | `rating` | `· P S` | rendered | — | — |
| monde | carnet | `properties.description` | Résumé | `string` | `longtext` | `· P S` | rendered | — | oui |
| monde | carnet | `properties.description_longue` | Description | `string` | `longtext` | `· · S` | rendered | accordéon+ | oui |
| monde | carnet | `properties.services` | Sur place | `string[]` | `list` | `· · S` | rendered | accordéon | oui |
| monde | carnet | `properties.horaires` | Périodes d'ouverture | `object[]` | `table` | `· · S` | rendered | accordéon | oui |
| monde | carnet | `properties.galerie` | Vues satellite à trois échelles | `string[]` | `gallery` | `· · S` | rendered | accordéon | — |
| monde | carnet | `properties.photo` | Ma photo | `string` | `image` | `· · S` | rendered | — | oui |
| monde | carnet | `properties.photos` | Mes photos | `string[]` | `gallery` | `· · S` | rendered | accordéon | oui |
| monde | carnet | `properties.mots_cles` | Mots-clés | `string[]` | `tags` | `· · S` | rendered | — | oui |
| monde | carnet | `properties.site_web` | En savoir plus | `string` | `url` | `· · S` | rendered | — | oui |
| monde | carnet | `properties.titre ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| monde | centrales | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| monde | centrales | `properties.pays_fr` | Pays | `string` | `text` | `· P S` | rendered | — | — |
| monde | centrales | `properties.filiere` | Filière | `string` | `text` | `· P S` | rendered | — | — |
| monde | centrales | `properties.puissance_mw` | Puissance (MW) | `number` | `number` | `· P S` | rendered | — | — |
| monde | centrales | `properties.mise_en_service` | Mise en service | `string` | `text` | `· P S` | rendered | — | — |
| monde | cyclones | `properties.NAME ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| monde | cyclones | `properties.SEASON` | Saison | `string` | `text` | `· P S` | rendered | — | — |
| monde | cyclones_saisons | `properties.NAME ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| monde | cyclones_saisons | `properties.SEASON` | Saison | `string` | `text` | `· P S` | rendered | — | — |
| monde | feux_actifs | `properties.periode ★` | Détection | `string` | `text` | `T P S` | rendered | title | — |
| monde | feux_actifs | `properties.acq_date` | Date de détection | `string` | `date` | `· P S` | rendered | — | — |
| monde | feux_actifs | `properties.heure_utc` | Heure (UTC) | `string` | `text` | `· P S` | rendered | — | — |
| monde | feux_actifs | `properties.frp` | Puissance radiative (MW) | `number` | `number` | `· P S` | rendered | — | — |
| monde | pays | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| monde | pays | `properties.continent` | Continent | `string` | `text` | `· P S` | rendered | — | — |
| monde | pays | `properties.co2_2024` | CO₂ par habitant en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays | `properties.temp_2025` | Écart de température en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays | `properties.ren_2024` | Électricité renouvelable en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays | `properties.acces_elec` | Accès à l'électricité | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays | `properties.esperance_2023` | Espérance de vie en 2023 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays | `properties.nb_aeroports` | Grands aéroports | `number` | `number` | `· · S` | rendered | — | — |
| monde | pays | `properties.nb_centrales` | Centrales de 500 MW et plus | `number` | `number` | `· · S` | rendered | — | — |
| monde | pays | `properties.puissance_centrales_mw` | Puissance de ces centrales | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_co2 | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| monde | pays_co2 | `properties.co2` | CO₂ par habitant, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| monde | pays_co2 | `properties.co2_1950` | CO₂ par habitant en 1950 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_co2 | `properties.co2_2024` | CO₂ par habitant en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_esperance | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| monde | pays_esperance | `properties.esperance` | Espérance de vie, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| monde | pays_esperance | `properties.esperance_1950` | Espérance de vie en 1950 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_esperance | `properties.esperance_2023` | Espérance de vie en 2023 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_esperance_vie | `properties.NAME_FR ★` | Pays | `string` | `text` | `T P S` | rendered | — | — |
| monde | pays_esperance_vie | `properties.esperance_vie` | Espérance de vie (ans) | `number` | `number` | `T P S` | rendered | — | — |
| monde | pays_foret | `properties.NAME_FR ★` | Pays | `string` | `text` | `T P S` | rendered | — | — |
| monde | pays_foret | `properties.evolution` | Évolution depuis 1990, à la date montrée (points) | `number` | `number` | `T P S` | rendered | — | — |
| monde | pays_foret | `properties.foret_1990` | Part de forêt en 1990 (% des terres) | `number` | `number` | `· P S` | rendered | — | — |
| monde | pays_foret | `properties.foret_2025` | Part de forêt en 2025 (% des terres) | `number` | `number` | `· P S` | rendered | — | — |
| monde | pays_renouvelables | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| monde | pays_renouvelables | `properties.ren` | Part des renouvelables, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| monde | pays_renouvelables | `properties.ren_2000` | Part des renouvelables en 2000 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_renouvelables | `properties.ren_2024` | Part des renouvelables en 2024 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_temperature | `properties.nom ★` | Pays | `string` | `text` | `T P S` | rendered | title | — |
| monde | pays_temperature | `properties.temp` | Écart de température, à la date montrée | `number` | `metric` | `T P S` | rendered | — | — |
| monde | pays_temperature | `properties.temp_1950` | Écart de température en 1950 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | pays_temperature | `properties.temp_2025` | Écart de température en 2025 | `number` | `metric` | `· · S` | rendered | — | — |
| monde | plaques | `properties.nom ★` | Limite | `string` | `text` | `T P S` | rendered | title | — |
| monde | plaques | `properties.plaque_a` | Plaque A | `string` | `text` | `· P S` | rendered | — | — |
| monde | plaques | `properties.plaque_b` | Plaque B | `string` | `text` | `· P S` | rendered | — | — |
| monde | plaques | `properties.source` | Source | `string` | `text` | `· · S` | rendered | — | — |
| monde | seismes | `properties.place ★` | Lieu | `string` | `text` | `T P S` | rendered | title | — |
| monde | seismes | `properties.mag` | Magnitude | `number` | `number` | `· P S` | rendered | — | — |
| monde | seismes | `properties.time` | Date | `string` | `date` | `· P S` | rendered | — | — |
| monde | traces | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | requis |
| monde | traces | `properties.categorie` | Milieu | `string` | `badge` | `· P S` | rendered | — | oui |
| monde | traces | `properties.description` | Description | `string` | `longtext` | `· · S` | rendered | — | oui |
| monde | unesco | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| monde | unesco | `properties.etats_fr` | États | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco | `properties.categorie` | Catégorie | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco | `properties.inscription` | Inscrit en | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco | `properties.en_peril` | En péril | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco | `properties.surface_ha` | Surface (ha) | `number` | `number` | `· · S` | rendered | — | — |
| monde | unesco | `properties.lien` | Fiche sur le site de l'UNESCO | `string` | `link` | `· · S` | rendered | — | — |
| monde | unesco | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| monde | unesco_inscription | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| monde | unesco_inscription | `properties.etats_fr` | États | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco_inscription | `properties.categorie` | Catégorie | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco_inscription | `properties.inscription` | Inscrit en | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco_inscription | `properties.en_peril` | En péril | `string` | `text` | `· P S` | rendered | — | — |
| monde | unesco_inscription | `properties.surface_ha` | Surface (ha) | `number` | `number` | `· · S` | rendered | — | — |
| monde | unesco_inscription | `properties.lien` | Fiche sur le site de l'UNESCO | `string` | `link` | `· · S` | rendered | — | — |
| monde | unesco_inscription | `properties.nom ★` | Y aller | `string` | `action` | `· P S` | rendered | — | — |
| monde | zones_etude | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | requis |
| monde | zones_etude | `properties.categorie` | Milieu | `string` | `badge` | `· P S` | rendered | — | oui |
| monde | zones_etude | `properties.description` | Description | `string` | `longtext` | `· · S` | rendered | — | oui |
| reunion | armoires | `properties.id ★` | Identifiant | `string` | `text` | `T P S` | rendered | title | — |
| reunion | armoires | `properties.secteur` | Secteur | `string` | `text` | `· P S` | rendered | — | — |
| reunion | armoires | `properties.puissance_kw` | Puissance totale (kW) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | bien_unesco | `properties.toponyme ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | bien_unesco | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| reunion | candelabres | `properties.id ★` | Identifiant | `string` | `text` | `T P S` | rendered | title | — |
| reunion | candelabres | `properties.secteur` | Secteur | `string` | `text` | `· P ·` | rendered | — | — |
| reunion | candelabres | `properties.altitude` | Altitude (m) | `number` | `number` | `· P ·` | rendered | — | — |
| reunion | candelabres | `properties.puissance_w` | Puissance (W) | `number` | `number` | `· P ·` | rendered | — | — |
| reunion | candelabres | `properties.statut` | Statut | `string` | `badge` | `· P S` | rendered | category | — |
| reunion | candelabres | `attributes.short_desc` | Description | `string` | `longtext` | `· P S` | rendered | accordéon+ | — |
| reunion | candelabres | `attributes.photo` | Photo | `string` | `image` | `· · S` | rendered | hero | — |
| reunion | candelabres | `attributes.informations` | Caractéristiques techniques | `string[]` | `list` | `· · S` | rendered | accordéon | — |
| reunion | candelabres | `attributes.highlights` | Observations | `string[]` | `list` | `· · S` | rendered | accordéon | — |
| reunion | candelabres | `attributes.link_official` | Documentation technique | `string` | `link` | `· · S` | rendered | — | — |
| reunion | candelabres | `attributes.tags` | Tags | `string[]` | `tags` | `· · S` | rendered | — | — |
| reunion | car_jaune_arrets | `properties.stop_name ★` | Arrêt | `string` | `text` | `T P S` | rendered | title | — |
| reunion | car_jaune_arrets | `properties.stop_id` | Identifiant | `string` | `text` | `· P S` | rendered | — | — |
| reunion | car_jaune_lignes | `properties.nom ★` | Ligne et direction | `string` | `text` | `T P S` | rendered | title | — |
| reunion | car_jaune_lignes | `properties.ligne` | Parcours | `string` | `text` | `· P S` | rendered | — | — |
| reunion | communes | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | communes | `properties.population` | Population | `number` | `number` | `· P S` | rendered | — | — |
| reunion | communes | `properties.code` | Code commune | `string` | `text` | `· P S` | rendered | — | — |
| reunion | communes_reunion | `properties.nom_officiel ★` | Nom | `string` | `text` | `T P S` | rendered | — | — |
| reunion | cyclones | `properties.NAME ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | cyclones | `properties.SEASON` | Saison | `string` | `text` | `· P S` | rendered | — | — |
| reunion | cyclones | `properties.ISO_TIME` | Entrée dans la zone | `string` | `date` | `· P S` | rendered | — | — |
| reunion | cyclones | `properties.REUNION_WIND` | Vent à l'entrée, CMRS de La Réunion (nœuds) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | energie_consommation | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | energie_consommation | `properties.conso_menage_mwh` | Consommation moyenne d'un logement (MWh) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | energie_consommation | `properties.conso_res_mwh` | Consommation résidentielle totale (MWh) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | energie_consommation | `properties.logements` | Logements desservis | `number` | `number` | `· P S` | rendered | — | — |
| reunion | energie_installations | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | energie_installations | `properties.puissance_kw` | Puissance installée (kW) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | energie_installations | `properties.installations` | Installations | `number` | `number` | `· P S` | rendered | — | — |
| reunion | hebergements | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | requis |
| reunion | hebergements | `properties.type` | Type | `string` | `text` | `· P S` | rendered | — | oui |
| reunion | hebergements_communes | `properties.nom ★` | Commune | `string` | `text` | `T P S` | rendered | title | — |
| reunion | hebergements_communes | `properties.nb_hebergements` | Gîtes, refuges et campings | `number` | `number` | `· P S` | rendered | — | — |
| reunion | hebergements_communes | `properties.code` | Code Insee | `string` | `text` | `· P S` | rendered | — | — |
| reunion | intercommunalites | `properties.nom_officiel ★` | Intercommunalité | `string` | `text` | `T P S` | rendered | title | — |
| reunion | intercommunalites | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| reunion | intercommunalites | `properties.code_siren` | Numéro SIREN | `string` | `text` | `· P S` | rendered | — | — |
| reunion | observations_papangue | `properties.species ★` | Espèce | `string` | `text` | `T P S` | rendered | title | — |
| reunion | observations_papangue | `properties.vernacularName` | Nom vernaculaire (anglais) | `string` | `text` | `· P S` | rendered | — | — |
| reunion | observations_papangue | `properties.family` | Famille | `string` | `text` | `· P S` | rendered | — | — |
| reunion | observations_papangue | `properties.eventDate` | Date d'observation | `string` | `date` | `· P S` | rendered | — | — |
| reunion | observations_papangue | `properties.iucnRedListCategory` | Catégorie de la Liste rouge UICN | `string` | `text` | `· P S` | rendered | — | — |
| reunion | observations_papangue | `properties.datasetName` | Jeu de données | `string` | `text` | `· · S` | rendered | — | — |
| reunion | observations_papangue | `properties.license` | Licence | `string` | `text` | `· · S` | rendered | — | — |
| reunion | papang_stations | `properties.stop_name ★` | Arrêt | `string` | `text` | `T P S` | rendered | title | — |
| reunion | papang_stations | `properties.stop_id` | Ordre sur la ligne | `string` | `text` | `· P S` | rendered | — | — |
| reunion | parc_adhesion | `properties.toponyme ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | parc_adhesion | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| reunion | parc_adhesion | `properties.nature_detaillee` | Précision | `string` | `text` | `· P S` | rendered | — | — |
| reunion | parc_coeur | `properties.toponyme ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | parc_coeur | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| reunion | parc_coeur | `properties.nature_detaillee` | Précision | `string` | `text` | `· P S` | rendered | — | — |
| reunion | pluie_2025 | `properties.NOM_USUEL ★` | Station | `string` | `text` | `T P S` | rendered | title | — |
| reunion | pluie_2025 | `properties.pluie_mm` | Cumul 2025 (mm) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | pluie_2025 | `properties.jours` | Jours mesurés | `number` | `number` | `· P S` | rendered | — | — |
| reunion | pluie_2025 | `properties.ALTI` | Altitude (m) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | randonnees | `properties.toponyme ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | randonnees | `properties.longueur_km` | Longueur | `number` | `metric` | `· P S` | rendered | — | — |
| reunion | randonnees | `properties.montee_m` | Montée | `number` | `metric` | `· P S` | rendered | — | — |
| reunion | randonnees | `properties.toponyme ★` | Go | `string` | `action` | `· P S` | rendered | — | — |
| reunion | randonnees | `properties.toponyme ★` | Profile | `string` | `action` | `· P S` | rendered | — | — |
| reunion | randonnees | `properties.toponyme ★` | Follow the trail | `string` | `action` | `· · S` | rendered | — | — |
| reunion | randonnees | `properties.toponyme ★` | GPX | `string` | `action` | `· · S` | rendered | — | — |
| reunion | reserves | `properties.toponyme ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | reserves | `properties.nature` | Nature | `string` | `text` | `· P S` | rendered | — | — |
| reunion | reserves | `properties.nature_detaillee` | Précision | `string` | `text` | `· P S` | rendered | — | — |
| reunion | risques_arretes | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | risques_arretes | `properties.arretes` | Arrêtés depuis 1982 | `number` | `number` | `· P S` | rendered | — | — |
| reunion | risques_arretes | `properties.inondations` | dont inondations et coulées de boue | `number` | `number` | `· P S` | rendered | — | — |
| reunion | risques_arretes | `properties.houle` | dont houle et raz de marée | `number` | `number` | `· P S` | rendered | — | — |
| reunion | risques_arretes | `properties.mouvements` | dont mouvements de terrain | `number` | `number` | `· P S` | rendered | — | — |
| reunion | risques_arretes | `properties.cyclones` | dont vents cycloniques | `number` | `number` | `· · S` | rendered | — | — |
| reunion | secteurs_eclairage | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | secteurs_eclairage | `properties.nb_candelabres` | Nb candélabres | `number` | `number` | `· P S` | rendered | — | — |
| reunion | secteurs_eclairage | `properties.puissance_kw` | Puissance totale (kW) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | seismes_ocean_indien | `properties.place ★` | Lieu | `string` | `text` | `T P S` | rendered | title | — |
| reunion | seismes_ocean_indien | `properties.mag` | Magnitude | `number` | `number` | `T P S` | rendered | — | — |
| reunion | seismes_ocean_indien | `properties.magType` | Type de magnitude | `string` | `text` | `· · S` | rendered | — | — |
| reunion | seismes_ocean_indien | `properties.time` | Date | `string` | `date` | `· P S` | rendered | — | — |
| reunion | seismes_ocean_indien | `properties.url` | Fiche de l'USGS | `string` | `url` | `· · S` | rendered | — | — |
| reunion | societe_pauvrete | `properties.nom ★` | Nom | `string` | `text` | `T P S` | rendered | title | — |
| reunion | societe_pauvrete | `properties.pauvrete_pct` | Taux de pauvreté au seuil de 60 % (%) | `number` | `number` | `· P S` | rendered | — | — |
| reunion | societe_pauvrete | `properties.revenu_median` | Niveau de vie médian (€ par an) | `number` | `number` | `· P S` | rendered | — | — |

---

_Généré par `scripts/gen-attributes-report.cjs`._
