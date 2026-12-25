---
type: spec-capacite
title: theme-selector — la barre de commutation des thèmes de carte
capability_id: theme-selector
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: bd22fd0ba
date: 25 décembre 2026
---

# theme-selector — la barre de commutation des thèmes de carte

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/theme-selector/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (bd22fd0ba).** La marge de la primaire passe de 52 px à 56 px + 0,5 rem de chaque côté : elle garde l'écart de la barre d'outils, qui suit la taille du texte. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (35685d930).** Au téléphone, la barre secondaire prend la place de la primaire et raccourcit sa liste (§ de la barre de téléphone). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (2b5bbcf6e, da055f4b1).** La place de la barre secondaire suit la taille du texte ; le coin haut droit se dégage avec l'une ou l'autre barre. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (d6fef117b).** Sans thème secondaire, aucune liste n'est montrée (TS-09) ; la liste fait au moins 24 px de haut. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (372b41359).** Sur petit écran, les pastilles rétrécissent jusqu'à 24 px avant que la rangée ne défile. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (cbdee049d).** Les flèches de défilement sont posées par `textContent`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre** — core 3.32.0. `67afb4e41` : le sélecteur des thèmes secondaires est plafonné en largeur, un libellé long coupé par une ellipse (TS-09, §La secondaire sous la primaire). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre** — `5fac634b7` ne touche du sujet que des commentaires : les citations de suites de test passées de `.js` à `.ts`. Le code ne change pas.

> ⚠️ **Ce que l'estampille du 12/12/2026 couvre.** `b41ae32e3`, `3637d6bdc` et `d6874afcb` (3.27.1) : au téléphone, la barre primaire sur une rangée qui défile, jamais deux (`flex`, `max-content`), centrée dans ce que la barre d'outils laisse ; à partir de 1440 px, la barre centrée tenue à `--gl-map-search-reach` des deux bords — §Au téléphone, une seule rangée, §À partir de 1440 px. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (O4, contre-recette).** `b5154e886` : la secondaire sous la primaire jusqu'à 1079 px ; la primaire bornée à la place laissée moins 52 px de chaque côté (contrôles d'angle), défilante au-delà, et un thème focalisé ramené entier dans la barre (`revealInBar`) — §Une colonne tenue à gauche, §La secondaire sous la primaire.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (A15, contre-recette).** `fba3cbd80` : la barre primaire, et la secondaire de tablette, partent sous `--gl-map-search-band` et se centrent dans ce que `--gl-map-left-column` laisse (§Une rangée de tête tenue par un autre contrôle, §Une colonne tenue à gauche).

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `ed1ea0100` : le sélecteur des thèmes secondaires porte un `title` (RGAA 11.1.3) ; relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 10/10/2026 couvre.** `922b5d25a` touche `theme-selector.ts` :
> `setTheme` prend une option `keepView`, et le thème qu'il remet au moteur porte la vue que le
> chargeur a gardée (`themes[].view`) — TS-12, §Ce qu'elle ne fait pas, §API publique. Le cadrage
> lui-même est au kernel ([`CDC_kernel.md`](../CDC_kernel.md), K-07). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 01/10/2026 couvre.** `c8b7911ec` touche `theme-selector.ts` : un profil
> modulaire sans `themes` est reconnu avant tout chargement, et `geoleaf:themes:ready` est émis
> sans `error` (§Configuration, l'avertissement réécrit avec son commit). Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Trois voisins portent le mot « theme » et sont ORTHOGONAUX** — l'encadré complet est dans
> [`theme-palette.md`](theme-palette.md). Ce qui distingue **celle-ci** : elle est la seule à agir
> sur les **données affichées**. Un « thème » ici est un preset nommé de visibilité et de style de
> couches, déclaré dans `themes.json` — pas une couleur, pas un mode clair/sombre.
>
> 📌 **`themes.json` désigne ici `profiles/<profil>/config/core/themes.json`** — un fichier **par
> profil**, pas un fichier du dépôt. Les mentions courtes qui suivent renvoient toutes à celui-là.

> ⚠️ **Le MOTEUR de thème n'est pas ici, il est au kernel.** `ThemeApplierCore`, `ThemeLoader` et
> `ThemeCache` (`kernel/themes/`) chargent, composent et appliquent les thèmes ; le thème par défaut
> est appliqué au boot par `ThemeEngineModule`, **indépendamment de cette capacité**. Ce que la
> capacité apporte, c'est **la barre** : les boutons, la liste déroulante, et le reflet du thème
> actif. Une application sans elle change encore de thème par programme.

---

## Périmètre

### Ce que la capacité fait

Elle construit la **barre de commutation** — boutons pour les thèmes « primaires », liste déroulante
et navigation avant/arrière pour les « secondaires », mode compact au-delà d'un seuil — et relaie le
choix de l'utilisateur au moteur du kernel. Elle **reflète** le thème actif ; elle ne l'applique pas
au boot.

### Ce qu'elle ne fait pas

- **Elle n'applique pas le thème par défaut.** C'est `ThemeEngineModule` (kernel), et c'était une
  décision explicite de la migration : le signal `geoleaf:theme:applied` est central pour le
  dévoilement de l'application, le permalien et les toasts — il ne peut pas dépendre d'une UI
  optionnelle.
- **Elle ne charge pas les couches.** Le kernel les charge indépendamment ; sans thème déclaré, les
  données s'affichent quand même.
- **Elle ne cadre pas la carte.** Un thème peut déclarer une vue (`view`) ; c'est le moteur qui y
  place la caméra, en tête de l'application du thème. La barre lui remet le thème, vue comprise,
  et lui transmet `keepView` quand son appelant le demande — rien de plus.
- **Elle n'a pas de `config.ts`.** Sa configuration de rendu ne vient pas de `modules.*` mais de
  `themes.json` — voir §Configuration. L'exemption est nommée avec son motif dans
  `__tests__/capabilities/scaffold-taxonomy.test.ts` (`NO_CONFIG_ACCESSOR`).
- **Elle ne touche ni au mode clair/sombre ni à la couleur d'accent** — voir l'encadré ci-dessus.

---

## Fonctionnalités

| ID    | Fonctionnalité                                    | Entrée                                                                              | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Code                                                       |
| ----- | ------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| TS-01 | Montage différé au dévoilement                    | `geoleaf:app:ready`                                                                 | La barre se construit à ce moment-là, **jamais** avant. Abonnement par `whenAppReady()` : écoute `{ once: true }` avant le dévoilement, montage immédiat si l'`init()` arrive après                                                                                                                                                                                                                                                                                                                                                           | `lifecycle.ts` → `init`, `_onAppReady`                     |
| TS-02 | Garde d'acceptation avant montage                 | `app:ready` reçu                                                                    | Rien ne monte sans **profil actif** ET **les deux conteneurs** `#gl-theme-primary-container` / `#gl-theme-secondary-container`                                                                                                                                                                                                                                                                                                                                                                                                                | `lifecycle.ts` → `_onAppReady`                             |
| TS-03 | Gate tardif sur la configuration fusionnée        | `modules.theme-selector.enabled`                                                    | La barre n'est construite que si la valeur vaut **exactement `true`** — opt-in. Voir §Le double gate                                                                                                                                                                                                                                                                                                                                                                                                                                          | `theme-selector.ts` → `_createUI`                          |
| TS-04 | Chargement de la configuration de thèmes          | `profileId`                                                                         | `themes.json` résolu, thèmes répartis en primaires / secondaires, thème par défaut retenu comme thème courant                                                                                                                                                                                                                                                                                                                                                                                                                                 | `theme-selector.ts` → `init`                               |
| TS-05 | Reflet, jamais application, au montage            | Configuration chargée                                                               | Le thème courant est **surligné** dans la barre ; aucun `applyTheme` n'est déclenché                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `theme-selector.ts` → `init`, `_updateUIState`             |
| TS-06 | Boutons de thèmes primaires                       | `config.primaryThemes.enabled` et conteneur présent                                 | Un bouton par thème primaire : icône + libellé en `textContent`, `data-theme-id`, actif surligné, entouré d'un contour intérieur au jeton d'état (3.23.0), et `aria-pressed="true"` (les autres `"false"`, suivi à chaque bascule), icône en `aria-hidden` — l'état n'était dit que par la couleur (3.23.0) ; le bouton est nommé par le libellé (`aria-label`) à toutes les largeurs, le `title` restant la description — au téléphone, où le libellé est masqué, le nom venait de la description, que deux thèmes peuvent partager (3.23.0) | `theme-selector-primary.ts` → `createPrimaryUI`            |
| TS-07 | Mode compact au-delà d'un seuil                   | Plus de thèmes primaires que `config.primaryThemes.compactThreshold`                | Zone défilante horizontale encadrée de deux boutons de navigation, dont l'état désactivé suit le défilement                                                                                                                                                                                                                                                                                                                                                                                                                                   | `theme-selector-primary.ts`, `-compact.ts`                 |
| TS-08 | Défilement vers le thème actif                    | Changement de thème en mode compact                                                 | Le bouton actif est ramené dans la zone visible, puis l'état des boutons de navigation est recalculé                                                                                                                                                                                                                                                                                                                                                                                                                                          | `theme-selector-compact.ts` → `ensurePrimaryThemeVisible`  |
| TS-09 | Liste déroulante des thèmes secondaires           | `config.secondaryThemes.enabled`, conteneur présent et au moins un thème secondaire | `<select>` avec une option d'invite désactivée puis un `<option>` par thème secondaire ; sans apparence native, flèche dessinée et `color-scheme` du thème — lisible en sombre sous WebKit, qui gardait sinon son rendu natif blanc (3.23.0). Largeur plafonnée (`max-width` : 16rem, 9rem à partir de 1080 px) : un libellé long est coupé à droite par une ellipse, la liste ouverte le montre entier                                                                                                                                       | `theme-selector-secondary.ts` → `createSecondaryUI`        |
| TS-10 | Navigation avant / arrière                        | `config.secondaryThemes.showNavigationButtons`                                      | Deux boutons encadrant la liste, nommés par `aria-label` (« Thème précédent » / « Thème suivant »), glyphe `❮`/`❯` en `aria-hidden` — le glyphe, contenu du bouton, l'emportait sur `title` dans le nom accessible (3.23.0) ; parcours **cyclique** des thèmes secondaires                                                                                                                                                                                                                                                                    | `theme-selector-secondary.ts`, `theme-selector.ts`         |
| TS-11 | Point d'entrée depuis un thème primaire           | Thème courant non secondaire, clic « suivant »                                      | Le parcours démarre au **premier** secondaire (« précédent » démarre au dernier)                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `theme-selector.ts` → `nextTheme`, `previousTheme`         |
| TS-12 | Commutation utilisateur                           | Clic sur un bouton ou choix dans la liste                                           | `ThemeApplierCore.applyTheme(theme)` — le moteur place d'abord la caméra sur la vue du thème s'il en déclare une, puis les couches, la légende et le gestionnaire de couches se recomposent                                                                                                                                                                                                                                                                                                                                                   | `theme-selector.ts` → `setTheme`                           |
| TS-13 | Reflet croisé des deux surfaces                   | Thème appliqué                                                                      | Boutons et liste déroulante sont mis à jour **ensemble** ; la liste retombe sur son invite si le thème actif est primaire                                                                                                                                                                                                                                                                                                                                                                                                                     | `theme-selector.ts` → `_updateUIState`                     |
| TS-14 | Refus avant initialisation                        | `setTheme()` avant le montage                                                       | Promesse **rejetée** — pas d'application silencieuse sur un état vide                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `theme-selector.ts` → `setTheme`                           |
| TS-15 | Thème inconnu refusé                              | `setTheme("inexistant")`                                                            | Promesse rejetée nommant l'identifiant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `theme-selector.ts` → `setTheme`                           |
| TS-16 | Signal de fin de chargement des thèmes            | Fin de `init()`, **succès comme échec**                                             | `geoleaf:themes:ready` émis, avec `error` dans le détail en cas d'échec                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `theme-selector.ts` → `init`                               |
| TS-17 | Clics confinés à la barre                         | Clic sur n'importe quel contrôle                                                    | Un second écouteur arrête la propagation : le clic n'atteint jamais le canevas de la carte                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `theme-selector-events.ts` → `attachDOMEvent`              |
| TS-18 | Conteneurs vidés en sécurité avant reconstruction | Second montage                                                                      | Vidage par le helper de sécurité du kernel, jamais par `innerHTML`                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `-primary.ts`, `-secondary.ts` → `DOMSecurity`             |
| TS-19 | Démontage complet                                 | `ThemeSelectorModule.destroy()` / `_reset()`                                        | Écoute `app:ready` détachée, **tous** les écouteurs DOM relâchés par leurs fermetures, et **toutes** les références DOM effacées ; les conteneurs de la page hôte, qui survivent au démontage, sont vidés (`DOMSecurity.clearElementFast`) et perdent les classes de la barre primaire (3.21.0 ; jusqu'en 3.20.6, la barre restait à l'écran sur une carte disparue)                                                                                                                                                                          | `lifecycle.ts` → `_reset`, `theme-selector.ts` → `destroy` |
| TS-20 | Déclaration introspectable                        | —                                                                                   | `getAllCapabilities()` la liste, `getCapabilitySchema("theme-selector")` rend son schéma                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `theme-selector-capability.ts`                             |

⚠️ **TS-19 efface les références DOM, et ce n'est pas de la cosmétique** : un cycle
démontage → remontage opérerait sinon sur les nœuds détachés de l'instance précédente.

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/theme-selector/`
(cinq fichiers, dont un montage réel de la barre).

---

## Configuration

Bloc `modules.theme-selector` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre | Type      | Défaut  | Où c'est lu                                                                                                 |
| --------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `enabled` | `boolean` | `false` | `theme-selector.ts` → `_createUI()`, sur la configuration **fusionnée**, en test d'égalité stricte à `true` |

⚠️ **Il n'y a pas de `config.ts` ici**, contrairement à presque toutes les autres capacités : le
gate tardif lit `Config.get("modules")` sur place. La conséquence pour le test-garde est qu'il
vérifie le défaut **annoncé** par le schéma, et pas le défaut **appliqué** par un lecteur — puisque
ce lecteur n'existe pas.

### Le double gate, et pourquoi les deux valeurs diffèrent EXPRÈS

C'est le point le plus facile à documenter de travers, et le seul endroit du dépôt où la
divergence est **délibérée et documentée sur place** :

| Étage                                                         | Valeur                   | Ce qu'il décide                                                  |
| ------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------- |
| Gate de déclaration — `theme-selector-capability.ts` → `gate` | `enableWhenAbsent: true` | **L'enregistrement du module**, avant fusion de la configuration |
| Schéma publié — même fichier → `configSchema.enabled.default` | `false`                  | Ce que la capacité **annonce** aux intégrateurs et au studio     |
| Gate tardif — `theme-selector.ts` → `_createUI`               | `enabled === true`       | **La construction de la barre**, sur la configuration fusionnée  |

Le gate de déclaration tourne sur la configuration **d'avant le chargement du profil**, où la clé
`modules.theme-selector` **n'existe pas encore**. Un gate opt-in y lirait `undefined` et
n'enregistrerait **jamais** la capacité — c'est le piège de calendrier documenté du dépôt. D'où
`enableWhenAbsent: true`, qui ne veut donc **pas** dire « active par défaut ».

Le schéma, lui, annonce `false` : c'est ce que `getCapabilitySchema('theme-selector')` publie, et il
doit dire **ce que le runtime fait**. Il déclarait `true` auparavant, promettant une barre qu'un
profil omettant la clé n'obtenait jamais. **Les deux valeurs répondent à deux questions
différentes ; c'est le SCHÉMA qui doit s'aligner sur le runtime, pas sur le gate.**

⚠️ **Les deux en-têtes qui disaient le contraire ont été corrigés.** `module.ts` et `lifecycle.ts`
qualifiaient le gate d'« opt-out » ; ils annoncent aujourd'hui **opt-in**, et `lifecycle.ts` porte
sur place la trace de sa propre erreur — il note que ces deux lignes citaient un test `!== false`
qui n'existe plus. La seule mention « opt-out » qui subsiste est dans `theme-selector.ts` →
`_createUI`, et elle est **juste** : elle nomme le gate d'AMORÇAGE (`enableWhenAbsent: true`), pas
le gate tardif. L'état des mentions se relit à la commande, il ne se recopie pas :

```bash
grep -n "opt-in\|opt-out" packages/core/src/capabilities/theme-selector/*.ts
```

### La vraie configuration de la barre est dans `themes.json`

Le bloc `modules.theme-selector` ne porte **que** le gate. Tout ce qui règle l'apparence et le
contenu de la barre vient de la clé `config` de `themes.json`, chargée par le loader du kernel :

| Clé de `themes.json` → `config`         | Effet                                                              |
| --------------------------------------- | ------------------------------------------------------------------ |
| `primaryThemes.enabled`                 | Construit ou non la barre de boutons                               |
| `primaryThemes.compactThreshold`        | Nombre de thèmes primaires au-delà duquel le mode compact s'active |
| `secondaryThemes.enabled`               | Construit ou non la liste déroulante                               |
| `secondaryThemes.placeholder`           | Libellé de l'option d'invite                                       |
| `secondaryThemes.showNavigationButtons` | Ajoute les deux boutons avant / arrière                            |

Le seuil de compacité a un défaut de code (`PRIMARY_COMPACT_THRESHOLD`) qui s'applique quand la clé
est absente. Les autres n'en ont pas ici : elles viennent validées par le loader du kernel.

⚠️ **Deux chemins rendent « aucun thème → pas de barre, mais les données s'affichent », et ils ne
se valent pas.**

- **Un profil modulaire sans `themes`** est reconnu AVANT tout chargement (`declaresNoThemes`,
  du baril `kernel/themes`) : rien n'est demandé, `_createUI` n'est pas atteint, et l'événement de
  fin est émis **sans** `error` — rien n'a échoué. `init()` se résout. Jusqu'au 01/10/2026 la
  barre s'en remettait au chemin d'erreur pour ce profil aussi : le chargeur retombait sur le
  `themes.json` hérité, qui ne peut que rendre 404 — deux requêtes et une erreur de console à
  chaque chargement de page, mesurées.
- **Tout autre profil sans `themes.json` exploitable** (profil hérité, fichier illisible) passe
  par le chemin d'erreur : le chargement **rejette**, `_createUI` n'est jamais atteint, et
  l'événement de fin est tout de même émis, avec son `error`.

Dans les deux cas le sélecteur n'est pas « initialisé » : `setTheme()` rejette.

---

## Contrat exposé

### API publique

`GeoLeaf.ThemeSelector` — l'objet `ThemeSelector` lui-même, monté par `install.ts` →
`registerGlobals(gl)`.

⚠️ **Cette capacité n'a ni `public-api.ts` ni façade ESM** `src/api/geoleaf.theme-selector.ts`,
contrairement à `labels` ou `theme-palette`. Le namespace expose directement l'orchestrateur. Il n'y
a donc **pas** d'aides `isEnabled()` / `getConfig()` ici : un intégrateur qui veut connaître l'état
du gate lit sa propre configuration, ou passe par `getCapabilitySchema`.

⚠️ **Le motif de cette absence a été RÉÉCRIT dans `install.ts` le 24/08/2026, et l'ancien était
faux.** Il disait que la capacité « ne monte aucun namespace » : elle en monte un —
`registerGlobals` écrit `gl.ThemeSelector`, symbole issu de ce répertoire et déclaré de surcroît
dans `global.d.ts`. C'est donc bien une surface propre, et l'argument de la « coquille vide »
tombait de lui-même. **La décision d'absence tient quand même, sur un autre motif, écrit au site du
montage** : ce montage direct est fonctionnellement identique à un fichier de ré-export, la clé est
déjà gelée par les oracles de surface, et conformer un fichier livré stable à un patron interne ne
changerait aucun octet observable. Ce qui rouvrirait la question est nommé : **l'apparition d'un
second consommateur de `ThemeSelector` à l'intérieur du paquet**.

| Membre                                                        | Rend / fait                                                                                                                                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `init({ profileId, primaryContainer, secondaryContainer })`   | Charge la configuration, construit la barre, reflète le thème actif                                                                                                                        |
| `setTheme(themeId, options?)`                                 | Applique le thème par le moteur du kernel — **rejette** si non initialisé ou thème inconnu. Un thème qui déclare `view` cadre la carte ; `{ keepView: true }` laisse la caméra où elle est |
| `nextTheme()` · `previousTheme()`                             | Parcours cyclique des thèmes **secondaires** uniquement                                                                                                                                    |
| `getCurrentTheme()`                                           | L'identifiant du thème actif, ou `null`                                                                                                                                                    |
| `getThemes()` · `getPrimaryThemes()` · `getSecondaryThemes()` | Les listes chargées                                                                                                                                                                        |
| `isInitialized()`                                             | `true` après un chargement réussi                                                                                                                                                          |
| `destroy()`                                                   | Relâche les écouteurs, vide les conteneurs de la page hôte et efface **toutes** les références DOM et de données                                                                           |

Le moteur, lui, reste au kernel — mais **une seule** de ses clés est encore sur le namespace :
`GeoLeaf.ThemeCache`, montée par `globals/globals.ui.ts`. `_ThemeApplier` et `_ThemeLoader` en sont
partis, faute de lecteur, et rien n'a cassé — c'est la mesure, pas une prévision. Deux conséquences
qui ne se devinent pas : le retrait de `_ThemeApplier` a emporté la composition `Object.assign` qui
n'existait que pour cette écriture (les correctifs qu'elle ancrait sont désormais tenus par des
imports à effet de bord, nommés sur place) ; et il a laissé le cache du loader **sans porte
publique**, d'où l'unique point d'entrée `GeoLeaf.Config.clearThemesCache()`, posé au même endroit
et pour cette seule raison. La barre, elle, n'a jamais lu ces clés : elle atteint le moteur par
import ESM du baril `kernel/themes/`.

```bash
grep -n "_gl\.\|clearThemesCache" packages/core/src/globals/globals.ui.ts
```

Typage publié : `src/global.d.ts`, section des capacités. Ne pas citer de numéro de ligne pour ce
fichier.

### Événements

| Événement              | Sens                             | Détail                                                                                                                             |
| ---------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:app:ready`    | **écouté**, par `whenAppReady()` | Le déclencheur de montage — dispatché par le dévoilement de l'application. `{ once }` avant le dévoilement, montage immédiat après |
| `geoleaf:themes:ready` | **émis**                         | Fin de chargement, **succès comme échec** (`{ time }`, plus `error` en cas d'échec)                                                |

⚠️ **`geoleaf:themes:ready` est émis par CETTE capacité et par elle seule** — et le permalien
l'attend pour restaurer un thème d'URL.

🛑 **Mais le gate tardif ne le supprime PAS, contrairement à ce qu'on suppose.** Quand
`modules.theme-selector.enabled` ne vaut pas `true`, `_createUI` **sort sans lever** : `init()` va
jusqu'au bout, marque la capacité initialisée et émet l'événement — **sans barre**. Les trois
conditions qui l'empêchent réellement sont énumérées au site de l'attente
(`capabilities/permalink/permalink-sync.ts`) : la capacité doit être enregistrée, un profil doit
être actif, et les **deux** conteneurs doivent exister dans la page.

⚠️ **Et le permalien ne reste plus en attente indéfiniment.** Il arme un second écouteur sur
`geoleaf:app:ready` — qui, lui, part toujours, le dévoilement ayant sa propre temporisation de
sûreté — puis conclut au bout d'un délai de grâce que l'émetteur ne viendra pas : il **journalise
un avertissement** et applique tout de même les couches, les couches visibles et le filtre
différés. **Seule la bascule de thème est abandonnée**, faute de sélecteur pour l'opérer — et elle
l'est bruyamment. Avant ce repli, c'est tout l'état différé qui était perdu, silencieusement. Le
délai est une constante du fichier, à lire sur place plutôt qu'ici.

⚠️ **Les deux événements n'ont pas le même statut de typage** : `geoleaf:app:ready` est **typé**
dans `contracts/event-bus.contract.ts` ; `geoleaf:themes:ready` — celui que cette capacité **émet**
— ne l'est pas, il figure dans la liste de référence des événements non typés
(`scripts/.baselines/event-map-coverage.json`).

### Stockage écrit

Aucun. Le thème actif voyage par le permalien (`gl_theme`), écrit par la capacité `permalink` qui
lit `getCurrentTheme()` — pas par cette capacité.

---

## Décisions de conception

| Décision                                                           | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Alternative écartée                                                 |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **Le moteur reste au kernel, seule la barre sort**                 | `geoleaf:theme:applied` est le signal central du dévoilement, du permalien, des toasts et de plusieurs plugins. Le faire dépendre d'une UI optionnelle rendrait l'application aveugle dès qu'un intégrateur retire la barre                                                                                                                                                                                                                                            | Sortir le moteur entier en capacité                                 |
| **Le thème par défaut est appliqué par un module kernel**          | Corollaire du point précédent : la capacité ne fait que **refléter**. Un profil sans barre obtient quand même son thème par défaut                                                                                                                                                                                                                                                                                                                                     | Laisser l'`init()` du sélecteur appliquer, comme avant la migration |
| **Montage sur `app:ready`, pas à l'`init()` du module**            | La barre a besoin d'un profil actif et de deux conteneurs que le kernel construit plus tard. L'abonnement passe par `whenAppReady()`, qui capte l'événement encore à venir et monte aussitôt s'il est passé. 🛑 Cette case concluait « l'événement est asynchrone, donc il est toujours capté » : faux sur un profil **sans thème par défaut**, où il partait de l'`init()` de `ui`, dépilé avant ce module (signalé sur 3.10.3)                                       | Monter dans `init()`                                                |
| **Garde d'acceptation, sortie silencieuse**                        | Une page hôte a le droit de ne pas fournir les conteneurs. La capacité ne les crée pas : elle s'abstient                                                                                                                                                                                                                                                                                                                                                               | Créer les conteneurs manquants                                      |
| **Le schéma annonce `false`, le gate `enableWhenAbsent: true`**    | Ils répondent à deux questions distinctes. Annoncer `true` promettait une barre qu'un profil omettant la clé ne recevait jamais — le schéma doit décrire le RUNTIME                                                                                                                                                                                                                                                                                                    | Aligner les deux valeurs, dans un sens ou dans l'autre              |
| **Accès au moteur par IMPORT DIRECT, pas par seam**                | Le seam **n'existe plus** : `GeoLeaf._ThemeApplier` a quitté le namespace faute de lecteur, et l'objet composé par `Object.assign` qui l'y portait n'existait que pour cette écriture — il est parti avec elle. La décision était déjà bonne avant ce retrait (cette copie superficielle divergeait de l'état interne des chemins d'ajout et de bascule) ; elle est aujourd'hui la seule possible. L'import typé du baril `kernel/themes/` atteint le singleton vivant | Le seam `getGeoLeaf()._ThemeApplier`, prévu par le CDC source       |
| **Les réglages de barre restent dans `themes.json`**               | Ils décrivent la présentation d'un jeu de thèmes, pas une option d'application. Les dupliquer dans `modules.*` créerait deux sources pour un même fait                                                                                                                                                                                                                                                                                                                 | Les remonter dans le bloc `modules.theme-selector`                  |
| **`setTheme` REJETTE au lieu de dégrader**                         | Une commutation silencieusement ignorée laisserait la barre surligner un thème qui n'est pas appliqué. Le rejet remonte à l'appelant, y compris au permalien                                                                                                                                                                                                                                                                                                           | Journaliser et continuer                                            |
| **`themes:ready` est émis même en cas d'échec**                    | Ses consommateurs attendent un signal de fin, pas un signal de succès. Ne l'émettre qu'au succès les ferait attendre indéfiniment sur un profil dont les thèmes ne chargent pas                                                                                                                                                                                                                                                                                        | N'émettre qu'au succès                                              |
| **Un écouteur d'arrêt de propagation par contrôle**                | Sans lui, un clic sur un bouton de thème atteint le canevas et déclenche l'interaction cartographique sous la barre                                                                                                                                                                                                                                                                                                                                                    | Un seul écouteur sur le conteneur                                   |
| **Vidage par le helper de sécurité**                               | Les libellés de thème viennent d'un profil, donc d'une source que le core ne contrôle pas : **toute donnée de profil** est posée en `textContent`, et le vidage passe par `DOMSecurity.clearElementFast`. Les seuls `innerHTML` de la capacité posent les deux chevrons du mode compact — une entité HTML statique, sans donnée d'origine externe, annotée `SAFE:` sur place                                                                                           | `innerHTML = ""`                                                    |
| **Le mode compact scinde le DOM plutôt qu'il ne le réduit**        | Au-delà du seuil, une zone défilante encadrée de deux boutons garde tous les thèmes accessibles ; réduire la liste en cacherait                                                                                                                                                                                                                                                                                                                                        | Tronquer la liste, ou un menu déroulant unique                      |
| **`destroy()` efface les références, pas seulement les écouteurs** | Un cycle démontage → remontage opérerait sinon sur des nœuds détachés de l'instance précédente                                                                                                                                                                                                                                                                                                                                                                         | Ne relâcher que les écouteurs                                       |
| Pas de `loader`                                                    | La barre est une surface de premier plan, montée au dévoilement : un `import()` paresseux la ferait apparaître après coup                                                                                                                                                                                                                                                                                                                                              | Un chargement paresseux                                             |

---

## Dépendances et frontières

### Dépendance de cycle de vie — et son cas particulier

`module.ts` → `ThemeSelectorModule` : `id = "theme-selector"`, `dependencies = ["geojson"]`.

C'est le cas désigné comme « à traiter
séparément », au motif que retirer `geojson` **changerait le rang relatif** vis-à-vis de
`ThemeEngineModule`. Le pré-vol confirme le fait et **requalifie le risque** — ce n'est pas celui
qui était écrit.

**Ce que `init()` fait réellement** : il s'abonne à `app:ready` par `whenAppReady()` — **un**
écouteur `{ once: true }`, ou le montage immédiat si l'application est déjà dévoilée.
Il ne lit ni la carte, ni l'état GeoJSON, ni la configuration. Même classe que
[`labels`](labels.md).

**Le graphe des modules du kernel, mesuré** :

```bash
grep -rn "readonly id = \|readonly dependencies = " packages/core/src/app/boot-modules/*.ts
```

| Module         | Dépendances                               |
| -------------- | ----------------------------------------- |
| `config`       | —                                         |
| `core-map`     | `config`                                  |
| `shared`       | `config`                                  |
| `geojson`      | `config`, `core-map`                      |
| `ui`           | `config`, `core-map`, `shared`, `geojson` |
| `theme-engine` | `geojson`, `ui`                           |

⚠️ **L'invariant que la dépendance est censée protéger tient de toute façon.** `theme-engine`
dépend de `ui`, qui dépend lui-même de `geojson` : il est donc **toujours** dépilé après
`geojson`. Une capacité qui ne dépendrait que de `config` serait dépilée **encore plus tôt** —
donc son écouteur `app:ready` serait posé **avant**, pas après. Le retrait ne peut pas casser la
capture de l'événement ; il la renforce.

🛑 **Ce raisonnement ne regardait qu'un émetteur, `theme-engine`, et il y en avait deux.** Sur un
profil **sans thème par défaut**, c'était `ui` qui dévoilait l'application depuis son `init()` — et
`ui` est dépilé **avant** cette capacité : l'écouteur arrivait après le tir, et la barre ne montait
jamais (signalé sur 3.10.3, avec la légende, l'échelle, les coordonnées et le filtre). Le
dévoilement « sans thème » est désormais libéré par le boot à la fin de `registry.init()`, et
`whenAppReady()` monte aussitôt un abonné tardif. **L'ordre entre écouteurs, lui, ne bouge pas** :
avant le dévoilement, ils sont posés dans l'ordre des `init()`, comme avant.

⚠️ **Le vrai risque est ailleurs, et il est réel : l'ORDRE ENTRE LES ÉCOUTEURS `app:ready`.**
Plusieurs capacités s'abonnent au même événement, et l'ordre de déclenchement est celui de
l'abonnement, donc celui de l'initialisation des modules. Le manifeste de preset garde
`theme-selector` en **dernier** pour cette raison précise, et un commentaire de
`capabilities/permalink/permalink-sync.ts` montre que cette classe d'ordonnancement **porte du
comportement** : le panneau de filtre y est garanti monté parce que son écouteur a été posé
strictement avant. Ramener la dépendance à `["config"]` ferait passer `theme-selector` **devant**
`legend` et `filter`, qui déclarent la même dépendance et sont départagées par l'ordre
d'enregistrement.

**Verdict** : sous-classe **« l'`init()` ne lit rien, mais la position est
observable »**. Le geste reste possible ; il exige un observable sur l'**ordre des écouteurs
`app:ready`**, pas sur la date de montage. Il n'est pas exécuté ici.

Position dans `presets/manifest.full.ts` : **dernière du lot de clôture** (les quatre sélecteurs
d'interface ajoutés ensuite le sont par simple ajout en queue, leur position étant libre).

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                     | Statut vis-à-vis de R.8                                       |
| ------------------------------------------ | ------------------------------------------------------------- |
| `kernel/config/config-primitives.js`       | **Exception** nommée par la règle                             |
| `kernel/themes/index.js`                   | **Baril** — `ThemeApplierCore`, `ThemeLoader` et leurs types  |
| `kernel/security/index.js` (`DOMSecurity`) | **Baril**                                                     |
| `kernel/shared/index.js` (`whenAppReady`)  | **Baril de médiation** — l'abonnement du montage (26/09/2026) |

Le reste passe par `utils/` : `utils/log`, `utils/i18n`, `utils/general/dom-helpers`,
`utils/general/geoleaf-global`. **Aucun accès direct à la carte** : la recomposition est faite par
le moteur, et le cadrage sur la vue d'un thème aussi (`kernel/themes/theme-applier/view.ts`). **Aucune référence à un plugin** — règle `no-plugin-in-core`.

### Frontière côté CSS

`install.ts` importe `./css/theme-selector.css` — la feuille entre dans le graphe de modules par
l'installeur, comme pour toutes les capacités.

⚠️ **L'en-tête de `install.ts` annonce que « le bundle Lite garde sa propre assignation
(`globals.ui-lite.ts`) ».** Ce fichier **n'existe pas** et le build Lite **non plus** — son retrait
est motivé sur place dans `packages/core/rollup.config.mjs`. Gisement complet versé au
registre.

🛑 **Les deux conteneurs ne sont plus posés à un `top` absolu, mais à `calc(<v> + var(--gl-map-top-inset, 0px))`.**
`#gl-theme-primary-container` (`--gl-z-control-raised`, 1001) et `#gl-theme-secondary-container`
(`--gl-z-control`, 1000) vivent dans
`.gl-main`, qui est aussi le bloc conteneur de la carte (`inset: 0`) : une surface qui s'installe en
flux en tête de `.gl-main` ne les pousse pas, elle les **recouvre**. C'est arrivé le 05/09 avec la
bande de synchronisation du hors-ligne, dont le `z-index: 2` passait sous ces deux-là — les
pastilles peignaient par-dessus son texte et son bouton.

🛑 **Au téléphone, une seule rangée qui défile, jamais deux (3.27.1).** Le conteneur est la barre
elle-même. Posé en bloc à partir de `left: 50%`, il ne prenait que la moitié de la carte à droite de
ce point (187 px sur un écran de 375 px) : dès cinq thèmes, les boutons passaient sur une seconde
rangée, qui couvrait le badge hors ligne rangé sous la première. La règle de téléphone le pose en
`flex` à la largeur de son contenu (`max-content`), et la fait défiler au-delà de la place qu'elle a.
Cette place est ce que la barre d'outils du bord gauche laisse (8 + 50 px, plus un écart de 8 px),
jusqu'à 10 px du bord droit ; la barre s'y centre (`left`, `right`, marges `auto`). Centrée dans
toute la carte et bornée à `100% - 70px`, une barre assez large passait sous la barre d'outils :
à 320 px, les cinq thèmes de la démo la couvraient déjà de 2 px. La barre secondaire tient dans la même place :
sa liste raccourcit, avec une ellipse, et ses flèches gardent leur taille ; bornée sans que son contenu suive,
elle débordait à droite à 320 px, et à 390 px texte à 200 % (`e2e/221-text-size-and-strip.spec.ts`).
Gardé par `e2e/81-phone-surfaces-stay-in-view.spec.ts` (badge hors ligne ; barre d'outils à 320 px, et à 375 px avec huit thèmes).

⚠️ **Le remède est d'EMPILER, pas de monter un z-index**, et le dépôt l'avait déjà tranché une fois
pour le bandeau de navigation contre le badge de partage de position. La surface qui occupe la bande
haute publie sa hauteur **mesurée** dans `--gl-map-top-inset` ; les `top` de cette feuille
l'ajoutent. Aucune des deux capacités ne nomme l'autre — le jeton porte le contrat, déclaré à `0px`
par défaut sur `.gl-main` (`css/geoleaf-ui-base.css`). Si `:has()` manque, le jeton reste à `0px` et
l'on retrouve exactement l'état antérieur : un repli qui échoue du bon côté.

🛑 **Les deux règles de petit écran l'ajoutent aussi, depuis le 06/10/2026 — elles l'avaient
oublié.** Sous 768 px, le bloc de fin de feuille repose le `top` des deux conteneurs en
`!important`, à partir de la barre de proximité ; écrit sans le jeton, il défaisait l'empilement
sur un téléphone et là seulement : à 375 px les pastilles couvraient le compte des écritures dues.
Gardé par `e2e/41-sync-banner.spec.ts`, qui compare les rectangles et non une valeur de `top` — la
hauteur de la bande double sous `(pointer: coarse)`.

🛑 **De 769 à 1439 px, la barre de proximité ouverte les décale aussi (3.23.0).** Sous 1440 px elle
tient une rangée en tête de carte, centrée, là où sont les deux barres : seule la règle de
téléphone ajoutait sa hauteur (`--gl-proximity-bar-height` et `--gl-proximity-bar-gap`, posés par
la barre ouverte), et à 1024 px elle couvrait les thèmes primaires (WCAG 2.4.11). Les deux
conteneurs portent ce décalage dans `--gl-theme-proximity-offset`, remis à `0px` à partir de
1440 px, où la barre se range sous les contrôles du coin haut gauche. Gardé par
`e2e/113-map-access-keyboard.spec.ts` (téléphone, tablette, bureau), qui croise les rectangles une
fois la transition finie.

🛑 **Une rangée de tête tenue par un autre contrôle : `--gl-map-search-band` (3.23.0).** De 769 à
1439 px, la recherche d'adresse en haut à gauche (greffon geocoding) partageait la première rangée
avec la barre primaire centrée : elle en couvrait le début jusqu'à 1235 px environ, et masquait
entièrement un thème focalisé à 900 px et moins (WCAG 2.4.11). Le contrôle qui tient la rangée en
déclare la hauteur dans `--gl-map-search-band` ; la barre primaire, et la secondaire de tablette
rangée sous elle, partent sous cette rangée. La barre de proximité s'ouvrant dans la même rangée,
elles ne descendent que de ce qu'elle ajoute au-delà
(`--gl-theme-proximity-offset-below-band`) ; la secondaire, dans la première rangée de 1025 à
1439 px, garde le décalage entier. Ce fichier ne nomme pas le producteur. Gardé par
`e2e/119-focus-not-obscured.spec.ts` (1280, 1024, 900, 800 px).

🛑 **À partir de 1440 px, la même rangée bornée par `--gl-map-search-reach` (3.27.1).** La barre
primaire y reste dans la première rangée, centrée, et la rangée avait été réglée pour une barre
d'environ 484 px : celle de cinq thèmes (719 px) passait de 8 px sous la recherche d'adresse à
1440 px. Le contrôle qui tient le début de la rangée déclare jusqu'où il s'y étend depuis le bord
gauche de la carte, `--gl-map-search-reach` ; la barre centrée garde cette distance, plus 8 px, des DEUX bords
(`max-width`, avec au moins les 52 px des contrôles d'angle), ce qui la tient aussi à l'écart de la
secondaire, à droite, et défile au-delà. Ce fichier ne nomme pas le producteur. Gardé par
`e2e/119-focus-not-obscured.spec.ts` (« top bars », 1440 px).

**Une colonne tenue à gauche : `--gl-map-left-column` (3.23.0).** La barre primaire, et la
secondaire de tablette, se centrent dans ce qu'une colonne déclarée laisse de la carte — la liste
des entités ouverte, de 769 à 1439 px, qui sinon couvrait un thème focalisé. Sans colonne, le
jeton vaut `0px` et la barre reste centrée dans la carte. La barre primaire ne dépasse jamais cette
place, moins 52 px de chaque côté qui laissent libres les contrôles d'angle de la carte (la boussole
d'une carte tournée, 10 + 34 px) (`max-width`) : plus étroite, elle défile de côté, comme sur
téléphone — à 800 px à côté de la liste, elle débordait sur la liste et hors de la carte, puis, bornée
à la carte, couvrait encore la boussole. Un thème qui prend le focus est ramené entier
dans la barre (`revealInBar`, `theme-selector-primary.ts`) : le navigateur laisse tel quel un bouton
à moitié visible, et « Tourisme » restait coupé au bord.

**La secondaire sous la primaire jusqu'à 1079 px (3.23.0).** La primaire (≈ 484 px, centrée) et la
secondaire (≈ 216 px, à 70 px du bord droit) ne tiennent pas sur une rangée sous 1072 px environ :
elles se chevauchaient de 1025 à 1055 px, la règle de tablette s'arrêtant à 1024 px. Gardé par
`e2e/119-focus-not-obscured.spec.ts` (« top bars », 1040 et 800 px).

**La place de la secondaire suit la taille du texte.** Une barre fait `2.3125rem` de haut : la
secondaire posée dessous part de cette hauteur, et non d'un nombre de pixels qui la laissait sous la
primaire dès 125 % de texte. À partir de 1080 px, où les deux partagent la rangée, elle passe dessous
quand le texte agrandi ne la fait plus tenir à côté : au-delà de 125 % jusqu'à 1439 px, puis dès que
la fenêtre est plus étroite que `72rem + 220px`. Le seuil se calcule dans la feuille
(`--gl-theme-row-until`) : une requête de média ne lit pas la taille du texte de la page. Gardé par
`e2e/221-text-size-and-strip.spec.ts`.

**Le sélecteur des secondaires est plafonné en largeur.** Un `<select>` prend la largeur de sa plus
longue option : un nom de thème long faisait grandir la barre vers la gauche, sous la primaire, et
se lisait à partir du milieu d'un mot. `.gl-theme-dropdown` porte `max-width: 16rem` et
`text-overflow: ellipsis` ; à partir de 1080 px, où la secondaire partage la rangée de la primaire,
le plafond descend à `9rem` — la rangée est dessinée pour une secondaire d'environ 216 px.

**Le coin haut droit de MapLibre descend sous les barres de thèmes.** Un contrôle de ce coin — la
boussole d'une carte tournée, un contrôle placé en `position: "topright"` — passait sous elles : la
secondaire d'abord, la primaire aussi quand elle est longue ou que le panneau latéral rétrécit la
carte. Tant que l'une des deux est construite (`.gl-theme-selector-primary`,
`.gl-theme-selector-secondary`), la feuille pose le `top` de `.maplibregl-ctrl-top-right` sous leur
rangée — `19px + 2.3125rem`, et 101 px sous 768 px avec une secondaire, jeton de bande haute compris
— en `!important`, `maplibre-gl.css` déclarant `top: 0` hors couche. La capacité ne nomme pas le
contrôle : elle dégage le coin qu'elle occupe. Gardé par `e2e/222-compass-and-legend-symbols.spec.ts`.

---

## Écarts au CDC source

Le CDC `CDC_capacite-theme-selector.md` (v1.0.7, 10/07/2026) a été **consommé** en écrivant cette
fiche, puis **retiré du dépôt** — plus aucun fichier de ce nom n'y existe. La table ci-dessous est
donc désormais la seule trace de ses écarts, et c'est la raison pour laquelle elle cite l'énoncé
source _in extenso_ plutôt que d'y renvoyer.

| Énoncé du CDC                                                                                  | Ce que dit le code                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Gate **opt-out**, `configSchema {enabled}` défaut `true` »                                   | Le schéma annonce **`false`**, et le gate tardif teste `=== true` : c'est un **opt-in**. Corrigé après coup pour que le schéma décrive le runtime — voir §Le double gate         |
| `config.ts` → `getThemeSelectorConfig()` sur `DEFAULTS {enabled:true}`                         | **Ce fichier n'existe pas.** Le gate tardif lit `Config.get("modules")` sur place ; l'exemption est nommée dans `packages/core/__tests__/capabilities/scaffold-taxonomy.test.ts` |
| `public-api.ts` → `buildPublicApi()` → façade `ThemeSelector`                                  | **Ce fichier n'existe pas non plus.** L'installeur monte l'orchestrateur directement, et il n'y a pas de façade ESM                                                              |
| Garde d'acceptation « activée **ET `themes.length > 0`** »                                     | La garde mesurée est **profil actif + les deux conteneurs**. Le cas « aucun thème » est couvert par le **rejet du chargement**, pas par un test de longueur                      |
| Accès au moteur par **seams** `_ThemeApplier` / `_ThemeLoader`                                 | **Import direct** du baril `kernel/themes/`. Le CDC l'a lui-même requalifié en v1.0.4 : le namespace ne porte qu'une copie superficielle divergente de l'applier                 |
| `ThemeEngineModule` deps `["geojson"]` (§5)                                                    | `["geojson", "ui"]` — déjà requalifié en v1.0.4 du CDC, et c'est ce qui rend l'invariant d'ordre robuste au retrait discuté ailleurs                                             |
| Façade montée dans `packages/core/src/globals/globals.ui.ts` **et** `globals.ui-lite.ts`       | Montée par `install.ts` → `registerGlobals`. `globals.ui-lite.ts` **n'existe pas**                                                                                               |
| §10 « Le sélecteur est présent en **Lite** », `boot-lite.ts`                                   | **Le build Lite n'a plus d'existence** — ni entrée, ni manifeste, ni fichier `*-lite`. Versé au registre                                                                         |
| Enregistrement inline dans `app/boot.ts`                                                       | Passe par l'installeur du manifeste de preset ; le module de cycle de vie vit **dans** la capacité                                                                               |
| CSS `css/components/_theme-selector.css` importée par `packages/core/src/css/geoleaf-main.css` | La capacité possède sa feuille et l'importe depuis `install.ts`                                                                                                                  |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : la décision de conception centrale
(découpler le chargement des couches du système de thème, et garder le moteur au kernel parce que
`geoleaf:theme:applied` est le signal central), l'exigence d'acceptation formulée par Mattieu
(sans thème ou sans capacité, pas de barre **mais les données s'affichent**), les pièges de
nommage voisins (le sélecteur de style par couche, le mode clair/sombre, les fonds de carte), et
les alternatives écartées de la table §Décisions.
