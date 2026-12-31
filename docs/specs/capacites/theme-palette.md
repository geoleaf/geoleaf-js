---
type: spec-capacite
title: theme-palette — la couleur d'accent de l'interface
capability_id: theme-palette
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# theme-palette — la couleur d'accent de l'interface

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/theme-palette/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (44440c43d).** Ardoise par défaut, orange devient un choix nommé. Fiche relue en entier.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : cinq palettes, deux variables chacune (`--gl-palette-light`, `--gl-palette-dark`), dont `css/geoleaf-theme.css` dérive tout le reste. Le choix est une fonction de réglage déclarée (`theme-palette.choice`) : bouton, liste d'échantillons et feuilles par palette disparaissent. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Trois voisins portent le mot « theme » et sont ORTHOGONAUX** — cumulables, jamais
> interchangeables :
>
> | Capacité                          | Ce qu'elle change                                  | Où                                                   |
> | --------------------------------- | -------------------------------------------------- | ---------------------------------------------------- |
> | **`theme-palette`** (cette fiche) | La **couleur d'accent** (variables CSS)            | `data-gl-palette` sur `<html>`                       |
> | [`theme-toggle`](theme-toggle.md) | Le mode **clair / sombre**                         | classe `gl-theme-*` sur `<body>`                     |
> | `theme-selector`                  | Les **thèmes de CARTE** (jeux de couches / styles) | issus de `profiles/<profil>/config/core/themes.json` |
>
> Une palette verte en mode sombre sur un thème de carte donné est un état valide. La relation
> `<html>` → `<body>` est **descendante**, et c'est précisément ce qui garde les deux premiers axes
> indépendants.

---

## Périmètre

### Ce que la capacité fait

Elle applique une **palette de couleur d'accent** à l'interface, et — si l'intégrateur le veut —
l'offre au choix dans les réglages. C'est **la seule des capacités de choix qui bascule sans
recharger** avec [`theme-toggle`](theme-toggle.md) : poser un attribut sur `<html>` suffit, le
navigateur repeint seul.

Une palette, ce sont **deux couleurs** : `--gl-palette-light`, qui porte du texte blanc, et
`--gl-palette-dark`, qui porte du texte sombre. Tout ce qui est teinté dans l'interface en est dérivé
par `css/geoleaf-theme.css` (§Frontière côté CSS).

### Ce qu'elle ne fait pas

- **Elle ne gère ni le clair/sombre ni les thèmes de carte** — voir l'encadré ci-dessus.
- **Elle ne définit pas la palette « par défaut ».** `default` est **l'absence d'attribut**, donc
  les deux couleurs posées sur `:root` par `css/geoleaf-theme.css`. Écrire un bloc pour elle les
  dupliquerait et divergerait au premier changement.
- **Elle ne charge aucune feuille à la demande.** Les blocs de palette entrent par le graphe
  de modules JavaScript, via `install.ts` — pas par un `<link>` injecté.
- **Elle ne teinte pas les données cartographiques.** Ce sont des variables CSS d'interface ; les
  styles de couches viennent des profils.

---

## Fonctionnalités

| ID    | Fonctionnalité                                  | Entrée                                       | Sortie observable                                                                                                                                             | Code                                                              |
| ----- | ----------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| TP-01 | Application de la palette résolue, **toujours** | `ThemePaletteModule.init()`                  | `data-gl-palette` posé sur `<html>` **avant le premier rendu** — même quand le choix n'est pas offert                                                         | `module.ts` → `init`                                              |
| TP-02 | Résolution au boot                              | Choix mémorisé, sinon `default` configuré    | Ordre : choix stocké **connu** → `default` configuré **connu** → `"default"`                                                                                  | `palette-engine.ts` → `resolveInitialPalette`                     |
| TP-03 | Bascule sans rechargement                       | `set(id)` ou choix dans les réglages         | L'attribut change, le navigateur repeint — **aucun** rechargement, aucun aller-retour réseau                                                                  | `palette-engine.ts` → `applyPalette`                              |
| TP-04 | `default` = absence d'attribut                  | `applyPalette("default")`                    | L'attribut est **retiré** de `<html>` (aucun bloc `data-gl-palette="default"` n'existe)                                                                       | `palette-engine.ts` → `applyPalette`                              |
| TP-05 | Persistance du choix                            | `set(id)` par l'utilisateur                  | Écriture `localStorage["gl-palette"]`                                                                                                                         | `palette-engine.ts` → `applyPalette`                              |
| TP-06 | Lecture qui ne réécrit pas                      | Application de la valeur résolue au boot     | `persist: false` — lire une préférence ne la réécrit pas                                                                                                      | `module.ts`, `palette-engine.ts`                                  |
| TP-07 | Palette inconnue refusée                        | `set("mauve")`                               | Avertissement journalisé, **aucun changement d'attribut, aucune écriture**                                                                                    | `palette-engine.ts` → `applyPalette`                              |
| TP-08 | Événement de changement                         | Palette appliquée                            | `geoleaf:palette-changed` avec `{ palette }` — pour les consommateurs qui reflètent l'accent                                                                  | `palette-engine.ts` → `applyPalette`                              |
| TP-09 | Fonction de réglage                             | Capacité activée                             | `theme-palette.choice`, zone `settings` : un `<select>` « Couleur d'accent » dans la liste des réglages, une option par palette, celle du DOM présélectionnée | `module.ts` → `ui.functions` ; `kernel/ui/shell/settings-list.ts` |
| TP-12 | Seuil de deux palettes                          | Une seule palette offerte                    | **Aucune ligne** — un choix unique est un leurre d'interface                                                                                                  | `kernel/ui/shell/drawn-menu.ts`                                   |
| TP-13 | Palette livrée citée par son seul `id`          | `palettes: [{ "id": "green" }]`              | Son nom, dans la langue affichée, et sa couleur viennent du core                                                                                              | `config.ts` → `getPalettes`                                       |
| TP-16 | Entrées de palette malformées écartées          | `palettes` édité à la main, entrée sans `id` | L'entrée est abandonnée — une option qui ne bascule vers rien serait pire                                                                                     | `config.ts` → `getPalettes`                                       |
| TP-17 | Liste vide neutralisée                          | `palettes: []`, ou filtre qui ne garde rien  | Repli sur les palettes intégrées                                                                                                                              | `config.ts` → `getPalettes`                                       |
| TP-18 | Navigation privée tolérée                       | `localStorage` indisponible                  | La palette s'applique à la session, sans être mémorisée — ni au lire ni à l'écrire                                                                            | `palette-engine.ts`                                               |
| TP-20 | Déclaration introspectable                      | —                                            | `getAllCapabilities()` la liste, `getCapabilitySchema("theme-palette")` rend son schéma sans `loader`                                                         | `theme-palette-capability.ts`                                     |

⚠️ **TP-01 n'est pas gaté, et c'est la particularité de cette capacité.** Elle a **deux**
responsabilités et **seule la seconde** dépend de `enabled` : la palette configurée s'applique
toujours, le choix est opt-in. Voir §Configuration.

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/theme-palette/`, le contrôle
déclaré dans `packages/core/__tests__/ui/setting-controls.test.ts`, et `e2e/26-theme-palette.spec.ts`.

---

## Configuration

Bloc `modules.theme-palette` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre  | Type      | Défaut      | Où c'est lu                                                                                            |
| ---------- | --------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| `enabled`  | `boolean` | `false`     | `profileKey` de la fonction (`module.ts`), lue quand le menu est dessiné ; gate **du choix seulement** |
| `default`  | `string`  | `"default"` | `palette-engine.ts` → `resolveInitialPalette()`. **S'applique même quand `enabled` est `false`**       |
| `palettes` | `array`   | `[]`        | `config.ts` → `getPalettes()`. **Vide signifie « les palettes intégrées »**, pas « aucune »            |

Le bloc vit à la **racine** (`profiles/geoleaf.config.json`) : la palette est une identité visuelle
d'application, pas une propriété du jeu de données affiché.

### Le gate ne commande qu'une moitié de la capacité

C'est la nuance la plus importante de cette fiche, et celle qu'une lecture rapide du gate inverse :

| Comportement                      | Dépend de `enabled` ? |
| --------------------------------- | --------------------- |
| Appliquer la palette `default`    | **Non** — toujours    |
| Offrir le choix dans les réglages | Oui                   |

⚠️ **C'est le cas majoritaire en production** : un intégrateur fixe la couleur de sa marque
(`default: "green"`) et **n'offre aucun choix** (`enabled: false`). Toute l'interface est verte, il
n'y a rien à choisir. Si le gate commandait aussi l'application, ce cas serait impossible à exprimer.

C'est aussi pourquoi la déclaration ne porte **aucun gate** : le module **doit** être enregistré pour
que la palette s'applique, quelle que soit la valeur de `enabled`. Embarquée, la capacité est donc
toujours active — l'entrée `theme-palette` de `Introspection.getCapabilityStatus()` porte `enabled: true` même avec
`enabled: false` : l'introspection dit « la capacité tourne », `ThemePalette.isEnabled()` dit
« le choix est offert ». La garde d'activation (`capability-activation-doctrine.guard.test.ts`)
la range parmi les exceptions sans gate, avec ce motif.

### Les palettes intégrées

`config.ts` → `BUILT_IN_PALETTES` : `default` (Ardoise), `green` (Vert), `blue` (Bleu), `violet`
(Violet), `orange` (Orange), chacune avec une couleur
d'échantillon (`swatch`), rendue par `list()` et que les réglages ne montrent pas. Leur nom vient du dictionnaire
(`ui.palette.*`), dans la langue affichée ; une palette nommée par un profil garde le nom qu'il écrit.

⚠️ **`default` ne porte aucun bloc de style**, délibérément : c'est l'absence de l'attribut,
donc `css/geoleaf-theme.css` intact.

### La palette d'un intégrateur

Deux lignes de CSS et une entrée de `palettes` :

```css
:root[data-gl-palette="marque"] {
    --gl-palette-light: #0f766e; /* porte du texte blanc */
    --gl-palette-dark: #5eead4; /* porte du texte sombre */
}
```

Pour une couleur unique, sans choix, les deux variables se posent sur `:root` et la capacité n'a rien
à configurer.

Deux replis protègent `palettes`, pour la même raison que chez
[`language-switcher`](language-switcher.md) : un choix sans option est un cul-de-sac. Liste absente ou
vide → les intégrées ; entrées sans `id` → écartées ; filtre qui ne garde rien → les intégrées.

---

## Contrat exposé

### API publique

`GeoLeaf.ThemePalette`, construit par `public-api.ts` → `buildPublicApi()`, monté par `install.ts` →
`registerGlobals(gl)`, re-exporté par la façade ESM `src/api/geoleaf.theme-palette.ts` (sans
logique — gate `scripts/check-facade-purity.cjs`).

| Membre        | Rend / fait                                                                   |
| ------------- | ----------------------------------------------------------------------------- |
| `list()`      | Les palettes offertes (`id`, `label`, `swatch`)                               |
| `get()`       | La palette appliquée — **lue sur le DOM** (`<html>`), pas sur un état interne |
| `set(id)`     | Applique **immédiatement** et persiste — **valide l'`id` d'abord**            |
| `isEnabled()` | `true` quand `modules.theme-palette.enabled === true` (le **choix**)          |
| `getConfig()` | Le bloc `modules.theme-palette` fusionné sur les défauts                      |

⚠️ **`get()` lit le DOM, et c'est volontaire** : l'attribut sur `<html>` **est** l'état. Un cache
interne pourrait divulguer un écart avec ce que l'utilisateur voit ; ici c'est structurellement
impossible.

⚠️ **`isEnabled()` ne dit pas « la palette est active »** mais « le choix est offert ». Une palette
est toujours appliquée, y compris quand cette méthode rend `false`.

Typage publié : `src/global.d.ts`, section des capacités (`ThemePalette?:` →
`ThemePalettePublicApi`). Ne pas citer de numéro de ligne pour ce fichier.

### Événements

| Événement                 | Sens     | Détail                                                                  |
| ------------------------- | -------- | ----------------------------------------------------------------------- |
| `geoleaf:palette-changed` | **émis** | `{ palette: string }` — **typé** dans `contracts/event-bus.contract.ts` |

⚠️ **L'émission est enveloppée d'un `try/catch` qui avale tout**, délibérément : un constructeur
`CustomEvent` absent ne doit pas empêcher la bascule de palette elle-même. Le changement visuel a
déjà eu lieu quand l'événement part.

Le mode clair ou sombre a son propre événement (`geoleaf:ui-theme-changed`, voir
[`theme-toggle`](theme-toggle.md)) et change lui aussi la couleur rendue : un consommateur qui reflète
l'accent écoute les deux.

### Stockage écrit

`localStorage["gl-palette"]` (`PALETTE_STORAGE_KEY`), durable. Lecture et écriture sont **toutes
deux** protégées : la lecture ne jette jamais, l'écriture journalise et continue.

Il n'y a **pas** de paramètre d'URL, contrairement à `language-switcher` et `profile-switcher` :
la palette n'a pas à voyager dans un lien partagé, c'est une préférence d'affichage locale.

---

## Décisions de conception

| Décision                                              | Pourquoi                                                                                                                                                                                                                                                                                   | Alternative écartée                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **Un attribut sur `<html>`, pas un `<link>` injecté** | Un `<link>` mis en place au runtime est du CSS **hors du graphe de modules** : ni tree-shakeable, ni couvert par la cascade `@layer`, et il obligeait la construction du déployé à copier un répertoire de CSS                                                                             | Le `<link>` injecté — c'est ce que faisait l'ancienne couche de démonstration                    |
| **Bascule à chaud, sans rechargement**                | Changer une variable CSS ne demande ni nouvelle requête ni reconstruction du DOM                                                                                                                                                                                                           | Recharger, par symétrie avec `profile-switcher` et `language-switcher` — un rechargement gratuit |
| **Application avant le premier rendu**                | Poser l'attribut dans `module.init()` évite le flash de la couleur par défaut vers la couleur choisie qu'un `app:ready` produirait                                                                                                                                                         | Appliquer sur `geoleaf:app:ready`                                                                |
| **Le gate ne commande que le choix**                  | L'intégrateur qui fixe une couleur de marque **et** n'offre aucun choix est le cas majoritaire en production. Gater l'application le rendrait inexprimable                                                                                                                                 | Un gate unique commandant les deux                                                               |
| **`persist: false` à la résolution du boot**          | Lire une préférence ne doit pas la réécrire : sinon la valeur configurée par l'intégrateur serait gravée dans le stockage du visiteur au premier chargement, et cesserait de suivre le profil                                                                                              | Toujours persister                                                                               |
| **`default` = absence d'attribut**                    | Aucun bloc CSS à écrire pour elle : c'est le thème kernel nu. Un bloc explicite dupliquerait les deux couleurs et divergerait au premier changement                                                                                                                                        | Un bloc `data-gl-palette="default"`                                                              |
| **Deux couleurs par palette, le reste dérivé**        | Le survol, le voile, le bandeau et l'accent comme texte se calculent en `color-mix()` : une palette d'intégrateur tient en deux lignes, et aucun jeton ne peut être oublié en clair ou en sombre. Le contraste du texte sur l'accent est tenu par `scripts/verify-css-accent-contrast.cjs` | Un bloc par palette et par mode, qui redéclare chaque jeton                                      |
| **Cascade `@layer gl.capabilities`**                  | Cette couche vient **après** celle des jetons dans l'ordre déclaré : les palettes gagnent **sans `!important`** et sans guerre de spécificité                                                                                                                                              | Des `!important`, ou une élévation de spécificité                                                |
| **`get()` lit le DOM**                                | L'attribut **est** l'état. Un état interne parallèle pourrait divulguer un écart avec ce que l'utilisateur voit                                                                                                                                                                            | Un cache module-local                                                                            |
| **Seuil de deux palettes**                            | Un choix unique annonce une option qui n'existe pas                                                                                                                                                                                                                                        | Toujours afficher le choix                                                                       |
| **Émission d'événement en `try/catch` muet**          | Le changement visuel a déjà eu lieu ; un environnement sans `CustomEvent` ne doit pas transformer une bascule réussie en erreur                                                                                                                                                            | Laisser remonter                                                                                 |
| **Pas de paramètre d'URL**                            | La palette est une préférence d'affichage locale, pas une propriété du contenu partagé                                                                                                                                                                                                     | Un `?palette=` — aurait fait voyager une préférence esthétique dans les liens                    |
| Pas de `loader`                                       | Inline avec le bundle UI ; la configuration décide si le choix est offert                                                                                                                                                                                                                  | Un `import()` paresseux                                                                          |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `ThemePaletteModule` : `id = "theme-palette"`, `dependencies = ["geojson"]`.
`init()` **n'utilise pas la carte** : l'attribut va sur `<html>`. `destroy()` ne le retire pas : la
palette est une propriété de la page, gardée pour l'application suivante.

Position dans `presets/manifest.full.ts` : libre — l'ordre des réglages vient du menu du profil, ou du
`order` de la fonction dans le menu par défaut.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                                                                              | Statut vis-à-vis de R.8           |
| --------------------------------------------------------------------------------------------------- | --------------------------------- |
| `kernel/config/config-primitives.js`                                                                | **Exception** nommée par la règle |
| Le reste passe par `utils/` : `utils/log` et `utils/i18n` (`getLabel`). **Aucun accès à la carte**, |
| aucun `IMapAdapter` utilisé. **Aucune référence à un plugin** — règle `no-plugin-in-core`.          |

### Frontière côté CSS

`css/theme-palette.css` ne porte que les blocs `:root[data-gl-palette="…"]`, deux variables chacun, sous
`@layer gl.capabilities`. `install.ts` l'importe : une entrée qui omet l'installeur ne livre ni le code
ni les palettes.

La dérivation, elle, appartient au kernel (`css/geoleaf-theme.css`) : `--gl-color-accent` et ses
compagnes lisent `--gl-palette-light` en clair et `--gl-palette-dark` en sombre. Un composant lit les
jetons dérivés, jamais les deux couleurs de la palette.

⚠️ **Ces sélecteurs ne portent aucune classe**, donc `scripts/verify-purgecss.cjs` ne les regarde pas.
Ce n'est pas une perte aujourd'hui : purgecss n'est qu'une gate de rapport, pas une étape du build CSS.
La présence des blocs dans le livré se vérifie :

```bash
grep -o 'data-gl-palette=[a-z]*' packages/core/dist/geoleaf-main.min.css | sort -u
```

---

## Écarts au CDC source

Le CDC `CDC_capacite-theme-palette.md` (v1.0.0, 25/07/2026) a été **consommé** en écrivant cette
fiche, puis retiré du dossier de tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                                        | Ce que dit le code                                                                                                                                 |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| « `theme-selector` agit sur des conteneurs `#gl-theme-*-container` » | `theme-selector` lit le `config/core/themes.json` de chaque profil ; le CDC décrivait un mécanisme DOM qui n'est pas celui de la capacité actuelle |
| Gate présenté comme un opt-in simple                                 | Le gate ne commande que **le choix** ; la palette configurée s'applique toujours. Le CDC le disait en prose ailleurs, pas dans la table            |
| Exemple de configuration listant les palettes en clair               | Utile pédagogiquement, mais `palettes: []` suffit : les intégrées s'appliquent. Le schéma annonce `[]`, pas la liste                               |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les cas d'usage (démonstration
client « GeoLeaf s'habille à vos couleurs », intégrateur aux couleurs de sa marque — le cas
majoritaire —, préférence utilisateur sur un portail public, intégrateur indifférent) et les
alternatives écartées de la table §Décisions.
