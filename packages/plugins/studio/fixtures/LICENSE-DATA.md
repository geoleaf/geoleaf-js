# LICENSE-DATA — test fixtures of the studio

The files under `qml-oracle/` and `round-trip/templates/layers/pays/styles/` are QGIS styles
(`.qml`) and their GeoLeaf conversions (`.json`), copied from a demonstration profile of this
repository. They hold no geometry. They do hold field names, category values and legend labels
read from the datasets below, hence this notice. The GeoJSON files of `round-trip/` are made
up for the tests and derive from no dataset.

These fixtures are not part of the published package.

| Fixture folders                                              | Dataset                               | License                                         | Attribution                                                                                                                                                                 |
| ------------------------------------------------------------ | ------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sites_de_conservation_wdpa`, `zones_de_conservation_wdpa`   | World Database on Protected Areas     | Non-commercial use, with attribution            | UNEP-WCMC and IUCN (year), Protected Planet: The World Database on Protected Areas (WDPA). Cambridge, UK: UNEP-WCMC and IUCN. Available at: www.protectedplanet.net         |
| `aires_protegees_nationales_sib`                             | SIB / APN — Argentina                 | Open data, free use with attribution            | Sistema de Información de Biodiversidad – Administración de Parques Nacionales                                                                                              |
| `eco_regions`                                                | Ecoregiones de Argentina              | Public domain / academic use                    | Ecoregiones de Argentina — compilación basada en Burkart et al.                                                                                                             |
| `pluviometrie_aout`                                          | WorldClim 2                           | CC BY 4.0                                       | Fick, S.E. and R.J. Hijmans, 2017. WorldClim 2: new 1km spatial resolution climate surfaces for global land areas. International Journal of Climatology 37 (12): 4302-4315. |
| `departements`, `provinces`                                  | IGN — República Argentina             | Open data (Decreto 117/2016), with attribution  | Instituto Geográfico Nacional de la República Argentina                                                                                                                     |
| `pays`                                                       | Natural Earth                         | Public domain                                   | Made with Natural Earth. Free vector and raster map data @ naturalearthdata.com                                                                                             |
| `cultures`, `hebergements`, `reseau_ferroviaire`, `routes_principales` | OpenStreetMap                | ODbL 1.0                                        | © OpenStreetMap contributors                                                                                                                                                |
| `villes_principales`                                         | Compilation: OSM, IGN Argentina, GeoNames | ODbL (OSM), open data (IGN), CC BY 4.0 (GeoNames) | See the sources above                                                                                                                                                     |

WDPA data is restricted to non-commercial use: do not reuse the two WDPA styles outside tests and
demonstration.
