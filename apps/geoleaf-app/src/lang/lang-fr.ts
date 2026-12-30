/*!
 * GeoLeaf application — FR dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The page's own words, written once per language. The build writes them, with the names of the
 * buttons of the plugins loaded on demand, in the language files `init.js` declares.
 */
const langAppFr = {
    "app.skip_to_map": "Aller à la carte",
};

/** Every key of the page: a language that forgets one does not compile. */
export type AppLangDict = Record<keyof typeof langAppFr, string>;

export default langAppFr;
