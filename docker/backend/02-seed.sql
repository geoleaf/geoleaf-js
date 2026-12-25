-- GeoLeaf — dev proof backend seed
--
-- Derived from `profiles/monde/layers/carnet/data/carnet.geojson`, the file the layer
-- already ships, row for row and in the file's order. Inventing rows here would let the
-- pull prove itself against data no other part of the project has ever rendered.
--
-- `local_id` is left NULL: these rows were created server-side and have never had a
-- client identity. That is precisely the state `serverId != null, localId == null`
-- that the bounded pull must be able to store, and it is not the same shape as a row created
-- offline -- which arrives with a local_id and no id.

BEGIN;

TRUNCATE api.carnet RESTART IDENTITY;

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Chutes d''Iguazú', 'nature', 'cascade', 'Visité', 5, 'Les chutes à la frontière de l''Argentine et du Brésil, vues depuis la passerelle de la Garganta del Diablo.', 'Près de 275 sauts sur 2,7 km de front, au milieu de la forêt atlantique. Les deux rives sont des parcs nationaux inscrits au patrimoine mondial.', '["Passerelles", "Train du parc", "Centre d''accueil"]'::jsonb, '["nature", "eau", "frontiere"]'::jsonb, '[{"periode": "Tous les jours", "horaire": "08h00–18h00"}]'::jsonb, 'https://fr.wikipedia.org/wiki/Chutes_d%27Iguazú', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/36/22.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/9/5.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/36/22.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/146/89.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [-54.4367, -25.6953]}')
);

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Mont Fuji', 'nature', 'volcan', 'À visiter', 4, 'Le plus haut sommet du Japon, un stratovolcan de 3 776 m.', 'L''ascension se fait en été par quatre sentiers balisés. Le site est inscrit au patrimoine mondial comme lieu sacré et source d''inspiration artistique.', '["Refuges de montagne", "Sentiers balisés"]'::jsonb, '["nature", "volcan", "montagne"]'::jsonb, '[{"periode": "Juillet à septembre", "horaire": "Sentiers ouverts"}, {"periode": "Reste de l''année", "horaire": "Fermé"}]'::jsonb, 'https://fr.wikipedia.org/wiki/Mont_Fuji', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/25/56.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/6/14.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/25/56.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/101/226.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [138.7274, 35.3606]}')
);

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Vieille ville de Zanzibar', 'culture', 'ville', 'À visiter', 4, 'La ville de pierre de Zanzibar, port marchand swahili de l''océan Indien.', 'Ruelles, portes sculptées et maisons de corail : un ensemble urbain inscrit au patrimoine mondial en 2000.', '["Marché de Darajani", "Front de mer"]'::jsonb, '["culture", "histoire", "ocean"]'::jsonb, '[{"periode": "Tous les jours", "horaire": "Accès libre"}]'::jsonb, 'https://fr.wikipedia.org/wiki/Stone_Town', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/33/38.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/8/9.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/33/38.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/132/155.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [39.1893, -6.1622]}')
);

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Uluru', 'nature', 'desert', 'Visité', 5, 'L''inselberg de grès du centre de l''Australie, lieu sacré des Anangu.', 'Le parc national d''Uluru-Kata Tjuta est un bien mixte du patrimoine mondial. L''ascension du rocher est fermée depuis 2019.', '["Centre culturel", "Sentier de la base"]'::jsonb, '["nature", "desert", "culture"]'::jsonb, '[{"periode": "Tous les jours", "horaire": "05h00–21h00"}]'::jsonb, 'https://fr.wikipedia.org/wiki/Uluru', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/36/55.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/9/13.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/36/55.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/146/221.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [131.0369, -25.3444]}')
);

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Pétra', 'culture', 'site', 'À visiter', 5, 'La cité nabatéenne taillée dans le grès, au sud de la Jordanie.', 'On y entre par le Sîq, un défilé de 1,2 km qui débouche sur le Khazneh. Inscrite au patrimoine mondial en 1985.', '["Centre des visiteurs", "Guides"]'::jsonb, '["culture", "histoire", "desert"]'::jsonb, '[{"periode": "Été", "horaire": "06h00–18h00"}, {"periode": "Hiver", "horaire": "06h00–16h00"}]'::jsonb, 'https://fr.wikipedia.org/wiki/Pétra', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/26/38.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/6/9.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/26/38.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/105/153.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [35.4444, 30.3285]}')
);

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Fjord de Geiranger', 'nature', 'fjord', 'À visiter', 4, 'Un bras du Storfjord, dans l''ouest de la Norvège, long de 15 km.', 'Parois de 1 400 m et cascades des Sept Sœurs : avec le Nærøyfjord, il forme le bien « Fjords de l''Ouest de la Norvège ».', '["Belvédères", "Bac"]'::jsonb, '["nature", "eau", "montagne"]'::jsonb, '[{"periode": "Mai à octobre", "horaire": "Route ouverte"}]'::jsonb, 'https://fr.wikipedia.org/wiki/Geirangerfjord', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/17/33.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/4/8.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/17/33.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/71/133.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [7.0937, 62.1049]}')
);

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Tombouctou', 'culture', 'ville', 'En projet', 3, 'La ville des trois grandes mosquées, aux portes du Sahara.', 'Centre intellectuel de l''Afrique de l''Ouest aux XVe et XVIe siècles, inscrite au patrimoine mondial en 1988 et sur la liste en péril.', '["Mosquée Djingareyber"]'::jsonb, '["culture", "histoire", "desert"]'::jsonb, '[]'::jsonb, 'https://fr.wikipedia.org/wiki/Tombouctou', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/28/31.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/7/7.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/28/31.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/115/125.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [-3.0074, 16.7735]}')
);

INSERT INTO api.carnet (titre, "categoryId", "subCategoryId", statut, note, description, description_longue, services, mots_cles, horaires, site_web, vue_satellite, galerie, geom) VALUES (
    'Yellowstone', 'nature', 'volcan', 'Visité', 5, 'Le premier parc national du monde, sur un point chaud volcanique.', 'Geysers, sources chaudes et grande faune sur près de 9 000 km². Inscrit au patrimoine mondial en 1978.', '["Centres d''accueil", "Campings", "Sentiers"]'::jsonb, '["nature", "volcan", "faune"]'::jsonb, '[{"periode": "Mai à octobre", "horaire": "Routes ouvertes"}, {"periode": "Hiver", "horaire": "Accès restreint"}]'::jsonb, 'https://fr.wikipedia.org/wiki/Parc_national_de_Yellowstone', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/23/12.jpeg', '["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/4/5/3.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/6/23/12.jpeg", "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/8/92/49.jpeg"]'::jsonb,
    ST_GeomFromGeoJSON('{"type": "Point", "coordinates": [-110.5885, 44.428]}')
);

COMMIT;

-- ── Pagination fixture ───────────────────────────────────────────────────────
--
-- 🛑 These 25 rows are NOT filler. The rows above fit in a single page, and a pull
-- that never turns a page cannot prove the `next`-link mechanism that contract point 6
-- names. With pygeoapi's default `limit: 10`, the 33 rows force FOUR pages — so the walk
-- is exercised, and an implementation that stops after page one fails instead of
-- reporting success.
--
-- ⚠️ They line up from the FIRST row of the file, a thousandth of a degree apart: an extent
-- drawn around that row keeps some of them and leaves the rest of the table out, which is
-- what the extent tests of `e2e/30-sync-cycle` need to discriminate.

BEGIN;

INSERT INTO api.carnet (titre, geom)
SELECT
    'Sonde pagination ' || g,
    ST_SetSRID(ST_MakePoint(-54.4367 + g * 0.001, -25.6953 + g * 0.001), 4326)
FROM generate_series(1, 25) g;

COMMIT;
