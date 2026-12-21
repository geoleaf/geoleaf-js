# Cartographic rules

What to draw a value with, so that the map does not lie. Read before calling `set_style`.

## Rates and counts

A **rate** is a value divided by a size: unemployment rate, density, share of a population, a
value per inhabitant. Two territories of very different sizes can be compared by their rates.

A **count** is a raw total: inhabitants, jobs, accidents, a sum of euros. A large territory has a
large count because it is large.

| The value is… | Draw it with…                                  | `set_style` mode |
| ------------- | ---------------------------------------------- | ---------------- |
| a rate        | colours by class over the areas (a choropleth) | `graduated`      |
| a count       | circles whose **area** is proportional to it   | `proportional`   |
| a category    | one colour per value                           | `categorized`    |
| nothing       | one colour                                     | `simple`         |

**Never colour areas by a count.** A choropleth of a count shows the size of the territories, not
the phenomenon: the largest areas look the most affected. Divide the count by the right size first
— `prepare_data` derives a ratio (`derive`, `kind: "ratio"`, `scale: 100` for a percentage) — or
draw the count with circles.

A rate and its count read well together: the rate in classes, the count in circles over it. Call
`set_style` with `graduated`, then with `proportional`, on the same layer: the two blocks combine.

## Circles

`proportional` draws **one circle per feature**, its area proportional to the value.

- A **point**'s circle stands on the point.
- A **polygon**'s circle stands on the point inside it that lies farthest from its edges — the
  middle of the shape, **not** where its people live. A territory that stretches from a coast to
  empty uplands gets its circle in the uplands. To anchor the circles elsewhere (a town hall, a
  main town), draw them on a point layer: `prepare_data` builds points from two coordinate columns.
- A **line** draws none.
- `maxRadius` is the radius of the largest value. When circles overlap where territories are
  small, lower it.
- `minRadius` is the radius under which no circle is drawn: 2 pixels unless you say otherwise, so
  that a small value stays visible when the largest is far above it (a few hundred against a
  median of 2). Give 0 for exact areas.
- On a layer of points, the circle **is** the point's symbol: the point draws nothing of its own
  under it. A point without a value keeps its symbol.

## Classes

`graduated` asks the map to compute the class bounds on the loaded values.

| Method     | Bounds                                   | When                                                |
| ---------- | ---------------------------------------- | --------------------------------------------------- |
| `quantile` | about the same number of areas per class | the default; ranks the areas, hides the gaps        |
| `jenks`    | natural breaks, groups of similar values | values that cluster; shows the gaps                 |
| `equal`    | intervals of the same width              | values spread evenly, or classes the reader expects |

- **Count**: 4 to 6 classes. Fewer hide the variation; beyond 7, no eye tells the colours apart.
- A territory without a value is drawn in the "no data" colour, never in the first class.

## Colours

- **Sequential** — one hue from light to dark, for a value that grows: light = low, dark = high.
  `colors` lists the stops lightest first, e.g. `["#fee5d9", "#fcae91", "#fb6a4a", "#cb181d"]`.
- **Diverging** — two hues meeting at a pale middle, for a value around a meaningful centre (a
  change around 0, a gap to an average): e.g. `["#2166ac", "#92c5de", "#f7f7f7", "#f4a582", "#b2182b"]`.
- **Categories** — distinct hues of similar lightness; the kit's palette does it.
- Do not use a rainbow for an ordered value: its colours have no order a reader can see.

## Legend

Give the legend a title with the unit: `Unemployment rate (%)`, `Population (inhabitants)`,
`Density (inhabitants/km²)`. A number without its unit cannot be read.

## Accessibility

Who publishes the map answers for its accessibility (RGAA, WCAG). GeoLeaf's interface states its
own; what the profile holds is written here, and only an audit can say a map conforms: never write
that it does.

- **Not by colour alone.** A category tells itself by its legend label too; for lines whose kind
  matters, vary the width or the dash as well as the hue.
- **Contrast.** Text on the map keeps a halo: `set_style` writes one by default, and warns under
  4.5:1 between text and halo. A feature's outline keeps 3:1 against the basemap under it.
- **Names in plain words**, in the map's language: layers, legend titles and field labels are read
  aloud as written — « lyr_03 » is announced « lyr_03 ».
- **A title for every feature.** The list of features reads its names from the title field
  `set_fields` sets: without one, it lists nothing a reader can tell apart.
- **A title for the map**, by `set_map`: it names the page and the printed sheet.
- **The PDF is an image.** The export button makes a picture of the map, which no screen reader
  reads (RGAA 13.3): the list of features and their cards carry the information. Do not present
  the PDF as the accessible version.

## Credit

Every layer carries its licence and its credit (`add_layer` asks for both). The export lists them
in its README; show them with the map.
