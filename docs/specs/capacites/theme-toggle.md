---
type: spec-capacite
title: theme-toggle — le bouton de bascule clair / sombre posé sur la carte
capability_id: theme-toggle
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# theme-toggle — le bouton de bascule clair / sombre posé sur la carte

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le contrôle est une fonction de réglage déclarée (`theme-toggle.switch`), dessinée par l'interface en interrupteur ; le bouton posé sur la carte, son cycle de vie et ses écouteurs disparaissent. `position` n'est plus une clé. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/theme-toggle/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — quand une quantité compte, la commande qui
>    l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier (chemin, LOC, exports réels,
>    en-tête de module) est déjà dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée
>    par `docs:tree:check`. Cette fiche **renvoie**, elle ne recopie pas.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

---

## Périmètre

### Ce que la capacité fait

Elle offre dans les réglages un **interrupteur clair / sombre** pour l'interface. Elle ne dessine
rien : elle **déclare** la fonction `theme-toggle.switch`, et l'interface dessine le contrôle.

### Ce qu'elle ne fait pas

- **Elle n'est pas le moteur de thème.** `_UITheme` (`kernel/ui/theme.ts`) reste **kernel** : il
  résout le thème initial, applique les classes `gl-theme-dark` / `gl-theme-light`, persiste le
  choix utilisateur, écoute `matchMedia` et émet `geoleaf:ui-theme-changed`. Cette capacité en
  est un **déclencheur parmi d'autres** : l'hôte (`GeoLeaf.UI.setTheme()`) et le thème de carte
  (`kernel/map/theme.ts`) s'en servent sans elle.
- 🛑 **Elle n'est pas le bouton de l'intégrateur.** `GeoLeaf.UI.init()`
  (`kernel/ui/ui-api.ts` → `_initThemeControl`) délègue à `GeoLeaf.UI.initThemeToggle`
  (= `_UITheme.initThemeToggle`, monté par `globals/globals.ui.ts`), qui câble un bouton **fourni
  par la page** et repéré par `[data-gl-role="theme-toggle"]` : le kernel y pose lui-même
  `role`/`tabindex`, le clic, le clavier, l'`aria-pressed` et les libellés
  `aria.theme.toggle_to_{light,dark}`. Cette capacité ne l'installe ni ne le connaît. Les deux
  chemins pilotent le même moteur, et aucun n'a besoin de l'autre.
- **Elle ne choisit pas la palette d'accent** — c'est la capacité `theme-palette`, un axe
  orthogonal (voir `contracts/event-bus.contract.ts`, qui énonce l'orthogonalité des trois axes).
- **Elle ne fournit pas de sélecteur de thème nommé** — c'est `theme-selector`, dont la LISTE de
  thèmes vient de `profiles/<profil>/config/core/themes.json`. ⚠️ Son **activation**, elle, passe
  bien par `modules.theme-selector.enabled` — même forme de gate qu'ici, `enableWhenAbsent: true`
  compris : ce qui les sépare est la source des thèmes, pas la nature de la clé.
- **Elle n'expose aucune commande impérative.** Aucun `toggle()` public : la configuration décide si
  l'interrupteur est offert, la bascule elle-même passe par le moteur kernel.

---

## Fonctionnalités

| ID    | Fonctionnalité             | Entrée                                        | Sortie observable                                                                                                                         | Code                                                      |
| ----- | -------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| TT-01 | Fonction de réglage        | `modules.theme-toggle.enabled: true`          | `theme-toggle.switch`, zone `settings` : une ligne à interrupteur dans la liste des réglages, à la place que lui donne le menu du profil  | `module.ts` → `ui.functions`                              |
| TT-02 | Bascule clair ↔ sombre     | Clic, `Entrée` ou `Espace` sur l'interrupteur | `_UITheme.toggleTheme()` → classes `gl-theme-dark` / `gl-theme-light` sur `body` et le conteneur de carte, choix persisté, événement émis | `module.ts` → `onToggle`                                  |
| TT-03 | État affiché               | Ouverture des réglages, puis chaque bascule   | `role="switch"`, nommé, `aria-checked` = « le thème est sombre », lu dans le moteur                                                       | `kernel/ui/shell/settings-list.ts` ; `module.ts` → `isOn` |
| TT-10 | Déclaration introspectable | —                                             | `GeoLeaf.Introspection.getAllCapabilities()` la liste, `getCapabilitySchema("theme-toggle")` rend son schéma sans `loader`                | `theme-toggle-capability.ts`                              |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/theme-toggle/` et, pour
l'interrupteur, `packages/core/__tests__/ui/setting-controls.test.ts`.

---

## Configuration

Bloc `modules.theme-toggle` d'un profil. La clé ci-dessous est déclarée dans le
`configSchema` de `theme-toggle-capability.ts` **et** matérialisée par les `DEFAULTS` de
`config.ts` — la cohérence des deux est gardée par
`__tests__/capabilities/config-schema-defaults.test.ts`, et la conformité de cette table au code
par `__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre | Type      | Défaut  | Où c'est lu                                                                                                           |
| --------- | --------- | ------- | --------------------------------------------------------------------------------------------------------------------- |
| `enabled` | `boolean` | `false` | `config.ts` → `getThemeToggleConfig()` ; **décide de la visibilité** par la `profileKey` de la fonction (`module.ts`) |

### Le double gate, et pourquoi il n'y a pas de contradiction

C'est le point le plus facile à documenter de travers, parce que la déclaration et le
comportement observable disent des choses opposées :

| Étage                                                       | Valeur                                  | Ce qu'il décide                                                     |
| ----------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------- |
| Gate de déclaration — `theme-toggle-capability.ts` → `gate` | `configPath` + `enableWhenAbsent: true` | **L'exécution de `init()`**, sur la configuration fusionnée         |
| Menu — `module.ts` → `profileKey` + `defaultVisible: false` | `modules.theme-toggle.enabled === true` | **La visibilité de l'interrupteur**, sur la configuration fusionnée |

`enableWhenAbsent: true` ne veut donc **pas** dire « activé par défaut » : la clé absente, le gate
répond `true` et le module **s'exécute** — il ne décide plus de son **enregistrement**.
⚠️ `presets/apply-preset.ts` → `gatedModule` enregistre tous les modules du manifeste sans
condition et n'évalue le gate qu'à l'intérieur d'`init()`, que le registre appelle **après** la
fusion du profil. Les deux étages lisent donc la **même** configuration ; ce qui les sépare n'est
plus le moment, mais la question posée. Le **défaut destiné à l'intégrateur est OFF** (`enabled: false`) — l'interrupteur
n'apparaît que si la configuration fusionnée porte `modules.theme-toggle.enabled === true`.

---

## Contrat exposé

### API publique

`GeoLeaf.ThemeToggle`, construit par `public-api.ts` → `buildPublicApi()`, monté par
`install.ts` → `registerGlobals(gl)`, et re-exporté par la façade ESM
`src/api/geoleaf.theme-toggle.ts`.

| Membre        | Rend                                                    |
| ------------- | ------------------------------------------------------- |
| `isEnabled()` | `true` quand `modules.theme-toggle.enabled === true`    |
| `getConfig()` | Le bloc `modules.theme-toggle` fusionné sur les défauts |

Deux lectures, aucune écriture — voir §Décisions de conception.

Typage publié : `src/global.d.ts`, section des capacités (`ThemeToggle?:` → l'interface
`ThemeTogglePublicApi`). ⚠️ **Ne pas citer de numéro de ligne pour ce fichier** : il est réécrit
au fil du typage du namespace, et la roadmap V3 en citait déjà une plage périmée.

### Événements

La capacité **n'émet et n'écoute aucun événement**. Le moteur kernel (`kernel/ui/theme.ts`) émet
`geoleaf:ui-theme-changed` à chaque changement, d'où qu'il vienne.

Cet événement fait partie des **non typés** — il figure dans
`scripts/.baselines/event-map-coverage.json`, dont la liste ne peut que décroître (EM-02). Il n'a
donc pas d'interface de détail dans `contracts/event-bus.contract.ts`.

---

## Décisions de conception

| Décision                                                                  | Pourquoi                                                                                                                                                                   | Alternative écartée                                                                           |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Le moteur de thème reste **kernel**, seul l'interrupteur est une capacité | `_UITheme` sert aussi le thème de carte et l'hôte, et résout le thème au boot. Le rendre optionnel casserait le boot ; l'interrupteur, lui, est retirable sans conséquence | Embarquer le moteur dans la capacité — aurait rendu `theme-toggle` non tree-shakeable de fait |
| **Un réglage déclaré, dessiné par l'interface**                           | La capacité dit l'état et le geste ; l'interface les rend de la même façon à toutes les largeurs                                                                           | Un contrôle à elle, posé sur la carte                                                         |
| **Deux gates** au lieu d'un                                               | L'enregistrement et la visibilité sont deux questions : sans bloc de configuration, le module existe et n'offre rien                                                       | Un gate unique — l'introspection dirait la capacité absente                                   |
| API publique en **lecture seule**                                         | La config décide de l'offre, le moteur kernel de l'état du thème. Une commande impérative créerait un second chemin de vérité sur un état déjà porté par `_UITheme`        | Exposer `toggle()` sur `GeoLeaf.ThemeToggle`                                                  |
| Pas de `loader`                                                           | La capacité est _inline_, chargée avec le bundle UI ; c'est le gate de configuration qui décide, pas un `import()`                                                         | Un chargement paresseux — un aller-retour réseau pour presque rien                            |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `ThemeToggleModule` : `id = "theme-toggle"`, `dependencies = ["geojson"]`. `init()` et
`destroy()` ne font **rien** : l'interrupteur lit le thème quand les réglages s'ouvrent. Sa position
dans `presets/manifest.full.ts` n'est pas libre — l'ordre d'enregistrement est observable par
introspection et sert de départage au tri, et le manifeste le documente sur place, lot par lot.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

Tous les accès kernel passent par un **baril** ou par une exception nommée par la règle :

| Import                               | Statut vis-à-vis de R.8                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `kernel/ui/index.js` (`_UITheme`)    | Baril — conforme                                                                      |
| `kernel/config/config-primitives.js` | **Exception explicite** de la règle, qui la nomme avec les hubs de types et les seams |

Si un symbole manque sur un baril, **l'élargir est le geste que la règle désigne** — le
contourner, non.

### Contrats et utilitaires

- Contrats : le type de la fonction (`contracts/core-module.contract.ts`), et rien d'autre. La capacité
  n'utilise ni la carte, ni l'adaptateur.
- **Aucun seam** : la capacité ne renverse aucune dépendance.
- **Aucune référence à un plugin** — règle `no-plugin-in-core`, vérifiée par
  `scripts/verify-core-standalone.cjs`.

### Frontière côté CSS

Aucune feuille : la ligne de réglage appartient à l'interface (`kernel/ui/shell/css/shell.css`).
