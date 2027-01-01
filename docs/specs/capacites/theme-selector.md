---
type: spec-capacite
title: theme-selector — le choix du thème de la carte
capability_id: theme-selector
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: e1e380c05
date: 1er janvier 2027
---

# theme-selector — le choix du thème de la carte

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/theme-selector/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (e1e380c05).** `setTheme` accepte `quiet` : le thème s'applique sans message. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : la capacité ne dessine plus rien : le titre de l'interface montre le thème courant et, sous lui, la liste rendue par `getOfferedThemes()`, membre neuf. Les deux conteneurs de la page, la barre, sa navigation et sa feuille de style disparaissent ; `init()` ne prend plus que `profileId`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (bd22fd0ba).** La marge de la primaire passe de 52 px à 56 px + 0,5 rem de chaque côté : elle garde l'écart de la barre d'outils, qui suit la taille du texte. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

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
> capacité apporte, c'est **le choix** : la liste des thèmes offerts, le thème courant, et le passage
> de l'un à l'autre.

---

## Périmètre

### Ce que la capacité fait

Elle tient les **thèmes de la carte** que l'utilisateur peut choisir : elle charge leur configuration,
dit lesquels sont offerts et lequel est actif, et relaie un choix au moteur du kernel. **Elle ne
dessine rien** : le titre de l'interface (`kernel/ui/shell/banner-title.ts`) affiche le thème courant
et, sous lui, la liste des thèmes offerts. Elle **reflète** le thème actif au boot ; elle ne l'applique
pas.

### Ce qu'elle ne fait pas

- **Elle n'applique pas le thème par défaut.** C'est `ThemeEngineModule` (kernel), et c'était une
  décision explicite de la migration : le signal `geoleaf:theme:applied` est central pour le
  dévoilement de l'application, le permalien et les toasts — il ne peut pas dépendre d'une UI
  optionnelle.
- **Elle ne charge pas les couches.** Le kernel les charge indépendamment ; sans thème déclaré, les
  données s'affichent quand même.
- **Elle ne cadre pas la carte.** Un thème peut déclarer une vue (`view`) ; c'est le moteur qui y
  place la caméra, en tête de l'application du thème. La capacité lui remet le thème, vue comprise,
  et lui transmet `keepView` quand son appelant le demande — rien de plus.
- **Elle n'a pas de `config.ts`.** Son gate est lu par l'application et ses réglages viennent de
  `themes.json` — voir §Configuration. L'exemption est nommée avec son motif dans
  `__tests__/capabilities/scaffold-taxonomy.test.ts` (`NO_CONFIG_ACCESSOR`).
- **Elle ne touche ni au mode clair/sombre ni à la couleur d'accent** — voir l'encadré ci-dessus.

---

## Fonctionnalités

| ID    | Fonctionnalité                             | Entrée                                                            | Sortie observable                                                                                                                                                                                  | Code                                                       |
| ----- | ------------------------------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| TS-01 | Chargement différé au dévoilement          | `geoleaf:app:ready`                                               | Les thèmes sont chargés à ce moment-là, **jamais** avant. Abonnement par `whenAppReady()` : écoute `{ once: true }` avant le dévoilement, chargement immédiat si l'`init()` arrive après           | `lifecycle.ts` → `init`, `_onAppReady`                     |
| TS-02 | Garde avant chargement                     | `app:ready` reçu                                                  | Rien n'est chargé sans **profil actif**                                                                                                                                                            | `lifecycle.ts` → `_onAppReady`                             |
| TS-03 | Gate tardif sur la configuration fusionnée | `modules.theme-selector.enabled`                                  | Le titre n'offre la liste que si la valeur vaut **exactement `true`** — opt-in. Voir §Le double gate                                                                                               | `app/init-features.ts` → `_isThemeSelectorShown`           |
| TS-04 | Chargement de la configuration de thèmes   | `profileId`                                                       | `themes.json` résolu, thèmes répartis en primaires / secondaires, thème par défaut retenu comme thème courant                                                                                      | `theme-selector.ts` → `init`                               |
| TS-05 | Reflet, jamais application, au chargement  | Configuration chargée                                             | Le thème par défaut devient le thème courant ; aucun `applyTheme` n'est déclenché                                                                                                                  | `theme-selector.ts` → `init`                               |
| TS-06 | Thèmes offerts                             | `config.primaryThemes.enabled` / `config.secondaryThemes.enabled` | `getOfferedThemes()` écarte le groupe éteint ; ses thèmes restent atteignables par leur identifiant                                                                                                | `theme-selector.ts` → `getOfferedThemes`                   |
| TS-07 | Liste sous le titre                        | Clic sur le titre, au moins deux thèmes offerts                   | Les thèmes primaires, puis les autres sous un intertitre ; une ligne par thème, `data-gl-theme`, le thème courant en `aria-current="true"`. Avec un seul thème offert, le bouton n'est pas dessiné | `kernel/ui/shell/banner-title.ts`                          |
| TS-08 | Titre qui suit le thème                    | `geoleaf:themes:ready`, `geoleaf:theme:applied`                   | Le bouton porte le nom du thème ; sur téléphone, le nom du profil et celui du thème, réduits au thème seul quand la place manque                                                                   | `kernel/ui/shell/banner-title.ts` → `draw`, `fit`          |
| TS-10 | Parcours par programme                     | `nextTheme()`, `previousTheme()`                                  | Parcours **cyclique** des thèmes secondaires                                                                                                                                                       | `theme-selector.ts`                                        |
| TS-11 | Point d'entrée depuis un thème primaire    | Thème courant non secondaire, `nextTheme()`                       | Le parcours démarre au **premier** secondaire (`previousTheme()` démarre au dernier)                                                                                                               | `theme-selector.ts` → `nextTheme`, `previousTheme`         |
| TS-12 | Commutation                                | Choix dans la liste, ou `setTheme(id)`                            | `ThemeApplierCore.applyTheme(theme)` — le moteur place d'abord la caméra sur la vue du thème s'il en déclare une, puis les couches, la légende et le gestionnaire de couches se recomposent        | `theme-selector.ts` → `setTheme`                           |
| TS-13 | Thème courant posé avant l'application     | `setTheme(id)`                                                    | `getCurrentTheme()` rend déjà le nouveau thème à qui entend `geoleaf:theme:applied` ; un échec rend le précédent                                                                                   | `theme-selector.ts` → `setTheme`                           |
| TS-14 | Refus avant initialisation                 | `setTheme()` avant le chargement                                  | Promesse **rejetée** — pas d'application silencieuse sur un état vide                                                                                                                              | `theme-selector.ts` → `setTheme`                           |
| TS-15 | Thème inconnu refusé                       | `setTheme("inexistant")`                                          | Promesse rejetée nommant l'identifiant                                                                                                                                                             | `theme-selector.ts` → `setTheme`                           |
| TS-16 | Signal de fin de chargement des thèmes     | Fin de `init()`, **succès comme échec**                           | `geoleaf:themes:ready` émis, avec `error` dans le détail en cas d'échec                                                                                                                            | `theme-selector.ts` → `init`                               |
| TS-19 | Démontage complet                          | `ThemeSelectorModule.destroy()` / `_reset()`                      | Écoute `app:ready` détachée, thèmes et thème courant oubliés : le chargement suivant repart de rien                                                                                                | `lifecycle.ts` → `_reset`, `theme-selector.ts` → `destroy` |
| TS-20 | Déclaration introspectable                 | —                                                                 | `getAllCapabilities()` la liste, `getCapabilitySchema("theme-selector")` rend son schéma                                                                                                           | `theme-selector-capability.ts`                             |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/theme-selector/`, et pour le
titre `packages/core/__tests__/ui/shell-bars.test.ts` et `e2e/04-core-ui-features.spec.ts`.

---

## Configuration

Bloc `modules.theme-selector` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre | Type      | Défaut  | Où c'est lu                                                                                                                |
| --------- | --------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `enabled` | `boolean` | `false` | `app/init-features.ts` → `_isThemeSelectorShown()`, sur la configuration **fusionnée**, en test d'égalité stricte à `true` |

⚠️ **Il n'y a pas de `config.ts` ici**, contrairement à presque toutes les autres capacités. La
conséquence pour le test-garde est qu'il vérifie le défaut **annoncé** par le schéma, et pas le défaut
**appliqué** par un lecteur — puisque ce lecteur n'existe pas.

### Le double gate, et pourquoi les deux valeurs diffèrent EXPRÈS

C'est le point le plus facile à documenter de travers, et le seul endroit du dépôt où la
divergence est **délibérée et documentée sur place** :

| Étage                                                          | Valeur                   | Ce qu'il décide                                                      |
| -------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------- |
| Gate de déclaration — `theme-selector-capability.ts` → `gate`  | `enableWhenAbsent: true` | **Le démarrage du module** : absente, la clé ne l'éteint pas         |
| Schéma publié — même fichier → `configSchema.enabled.default`  | `false`                  | Ce que la capacité **annonce** aux intégrateurs et au studio         |
| Gate tardif — `app/init-features.ts` → `_isThemeSelectorShown` | `enabled === true`       | **L'offre des thèmes dans le titre**, sur la configuration fusionnée |

Le gate de déclaration est évalué à l'`init()` du module, sur la configuration fusionnée. Il laisse la
capacité charger les thèmes et servir `GeoLeaf.ThemeSelector` dans un profil qui ne dit rien ; seule
l'offre dans le titre attend `enabled: true`. `enableWhenAbsent: true` ne veut donc **pas** dire « le
choix est offert par défaut ».

Le schéma, lui, annonce `false` : c'est ce que `getCapabilitySchema('theme-selector')` publie, et il
doit dire **ce que le runtime fait** : un profil qui omet la clé n'offre aucun thème. **Les deux
valeurs répondent à deux questions différentes ; c'est le SCHÉMA qui doit s'aligner sur le runtime, pas
sur le gate.**

### Les réglages des thèmes sont dans `themes.json`

Le bloc `modules.theme-selector` ne porte **que** le gate. Ce qui décide des thèmes offerts vient de la
clé `config` de `themes.json`, chargée par le loader du kernel :

| Clé de `themes.json` → `config` | Effet                                                                  |
| ------------------------------- | ---------------------------------------------------------------------- |
| `primaryThemes.enabled`         | Offre ou non les thèmes primaires. Défaut `true`, posé par le loader   |
| `secondaryThemes.enabled`       | Offre ou non les thèmes secondaires. Défaut `true`, posé par le loader |

⚠️ Les autres clés que `profiles/schemas/themes.schema.json` admet dans ces deux blocs (`position`,
`compactThreshold`, `placeholder`, `showNavigationButtons`) n'ont **aucun lecteur** : la liste est
dessinée de la même façon pour tous les profils.

⚠️ **Deux chemins rendent « aucun thème → pas de liste, mais les données s'affichent », et ils ne
se valent pas.**

- **Un profil modulaire sans `themes`** est reconnu AVANT tout chargement (`declaresNoThemes`,
  du baril `kernel/themes`) : rien n'est demandé, et l'événement de fin est émis **sans** `error` —
  rien n'a échoué. `init()` se résout.
- **Tout autre profil sans `themes.json` exploitable** (profil hérité, fichier illisible) passe
  par le chemin d'erreur : le chargement **rejette**, et l'événement de fin est tout de même émis, avec
  son `error`.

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

Le motif de cette absence est écrit au site du montage (`install.ts` → `registerGlobals`) : ce montage
direct est fonctionnellement identique à un fichier de ré-export, la clé est déjà gelée par les oracles
de surface, et conformer un fichier livré stable à un patron interne ne changerait aucun octet
observable. Ce qui rouvrirait la question est nommé : **l'apparition d'un second consommateur de
`ThemeSelector` à l'intérieur du paquet**.

| Membre                                                        | Rend / fait                                                                                                                                                                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init({ profileId })`                                         | Charge la configuration des thèmes et reflète le thème actif — **rejette** sans `profileId` ou si le chargement échoue                                                                                                                |
| `setTheme(themeId, options?)`                                 | Applique le thème par le moteur du kernel — **rejette** si non initialisé ou thème inconnu. Un thème qui déclare `view` cadre la carte ; `{ keepView: true }` laisse la caméra où elle est, `{ quiet: true }` ne montre aucun message |
| `nextTheme()` · `previousTheme()`                             | Parcours cyclique des thèmes **secondaires** uniquement                                                                                                                                                                               |
| `getCurrentTheme()`                                           | L'identifiant du thème actif, ou `null`                                                                                                                                                                                               |
| `getThemes()` · `getPrimaryThemes()` · `getSecondaryThemes()` | Les listes chargées                                                                                                                                                                                                                   |
| `getOfferedThemes()`                                          | Les thèmes que l'interface propose : ceux des groupes laissés allumés                                                                                                                                                                 |
| `isInitialized()`                                             | `true` après un chargement réussi                                                                                                                                                                                                     |
| `destroy()`                                                   | Oublie les thèmes ; le prochain `init()` repart de rien                                                                                                                                                                               |

Le moteur, lui, reste au kernel — mais **une seule** de ses clés est sur le namespace :
`GeoLeaf.ThemeCache`, montée par `globals/globals.ui.ts`. Le cache du loader a pour seul point d'entrée
public `GeoLeaf.Config.clearThemesCache()`, posé au même endroit. La capacité atteint le moteur par
import ESM du baril `kernel/themes/`.

```bash
grep -n "_gl\.\|clearThemesCache" packages/core/src/globals/globals.ui.ts
```

Typage publié : `src/global.d.ts`, section des capacités. Ne pas citer de numéro de ligne pour ce
fichier.

### Événements

| Événement              | Sens                             | Détail                                                                                                                                   |
| ---------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:app:ready`    | **écouté**, par `whenAppReady()` | Le déclencheur du chargement — dispatché par le dévoilement de l'application. `{ once }` avant le dévoilement, chargement immédiat après |
| `geoleaf:themes:ready` | **émis**                         | Fin de chargement, **succès comme échec** (`{ time }`, plus `error` en cas d'échec)                                                      |

⚠️ **`geoleaf:themes:ready` est émis par CETTE capacité et par elle seule** — et le permalien
l'attend pour restaurer un thème d'URL.

🛑 **Le gate tardif ne le supprime PAS, contrairement à ce qu'on suppose.** Quand
`modules.theme-selector.enabled` est absent, `init()` va jusqu'au bout, marque la capacité initialisée
et émet l'événement — le titre n'offre simplement rien. Deux conditions l'empêchent réellement : la
capacité n'est pas en service (absente du bundle, ou `enabled: false` écrit au profil), ou aucun profil
n'est actif.

⚠️ **Le permalien n'attend pas indéfiniment.** Il arme un second écouteur sur
`geoleaf:app:ready` — qui, lui, part toujours, le dévoilement ayant sa propre temporisation de
sûreté — puis conclut au bout d'un délai de grâce que l'émetteur ne viendra pas : il **journalise
un avertissement** et applique tout de même les couches, les couches visibles et le filtre
différés. **Seule la bascule de thème est abandonnée**, faute de sélecteur pour l'opérer — et elle
l'est bruyamment. Le délai est une constante du fichier, à lire sur place plutôt qu'ici.

⚠️ **Les deux événements n'ont pas le même statut de typage** : `geoleaf:app:ready` est **typé**
dans `contracts/event-bus.contract.ts` ; `geoleaf:themes:ready` — celui que cette capacité **émet**
— ne l'est pas, il figure dans la liste de référence des événements non typés
(`scripts/.baselines/event-map-coverage.json`).

### Stockage écrit

Aucun. Le thème actif voyage par le permalien (`gl_theme`), écrit par la capacité `permalink` qui
lit `getCurrentTheme()` — pas par cette capacité.

---

## Décisions de conception

| Décision                                                        | Pourquoi                                                                                                                                                                                                                        | Alternative écartée                                           |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Le moteur reste au kernel, seul le choix sort**               | `geoleaf:theme:applied` est le signal central du dévoilement, du permalien, des toasts et de plusieurs plugins. Le faire dépendre d'une capacité optionnelle rendrait l'application aveugle dès qu'un intégrateur la retire     | Sortir le moteur entier en capacité                           |
| **La capacité ne dessine rien**                                 | Le thème est ce que la carte montre : son nom est le titre de l'interface, et la liste des autres tient sous lui, à toutes les largeurs. La carte reste libre                                                                   | Une barre à elle, posée sur la carte                          |
| **Le thème par défaut est appliqué par un module kernel**       | Corollaire du premier point : la capacité ne fait que **refléter**. Un profil qui n'offre aucun choix obtient quand même son thème par défaut                                                                                   | Laisser l'`init()` du sélecteur appliquer                     |
| **Chargement sur `app:ready`, pas à l'`init()` du module**      | Les thèmes n'intéressent l'utilisateur qu'une fois la carte montrée, et le thème par défaut est alors appliqué. L'abonnement passe par `whenAppReady()`, qui capte l'événement encore à venir et charge aussitôt s'il est passé | Charger dans `init()`                                         |
| **Le schéma annonce `false`, le gate `enableWhenAbsent: true`** | Ils répondent à deux questions distinctes. Annoncer `true` promettait un choix qu'un profil omettant la clé ne reçoit jamais — le schéma doit décrire le RUNTIME                                                                | Aligner les deux valeurs, dans un sens ou dans l'autre        |
| **Accès au moteur par IMPORT DIRECT, pas par seam**             | L'import typé du baril `kernel/themes/` atteint le singleton vivant ; le namespace ne porte pas l'applier                                                                                                                       | Le seam `getGeoLeaf()._ThemeApplier`, prévu par le CDC source |
| **Les réglages restent dans `themes.json`**                     | Ils décrivent un jeu de thèmes, pas une option d'application. Les dupliquer dans `modules.*` créerait deux sources pour un même fait                                                                                            | Les remonter dans le bloc `modules.theme-selector`            |
| **`setTheme` REJETTE au lieu de dégrader**                      | Une commutation silencieusement ignorée laisserait le titre annoncer un thème qui n'est pas appliqué. Le rejet remonte à l'appelant, y compris au permalien                                                                     | Journaliser et continuer                                      |
| **`themes:ready` est émis même en cas d'échec**                 | Ses consommateurs attendent un signal de fin, pas un signal de succès. Ne l'émettre qu'au succès les ferait attendre indéfiniment sur un profil dont les thèmes ne chargent pas                                                 | N'émettre qu'au succès                                        |
| Pas de `loader`                                                 | Le titre est une surface de premier plan : un `import()` paresseux ferait apparaître son choix après coup                                                                                                                       | Un chargement paresseux                                       |

---

## Dépendances et frontières

### Dépendance de cycle de vie — et son cas particulier

`module.ts` → `ThemeSelectorModule` : `id = "theme-selector"`, `dependencies = ["geojson"]`.

Retirer `geojson` de cette liste changerait le rang de la capacité ; la mesure ci-dessous dit ce qui en
dépend.

**Ce que `init()` fait réellement** : il s'abonne à `app:ready` par `whenAppReady()` — **un**
écouteur `{ once: true }`, ou le chargement immédiat si l'application est déjà dévoilée.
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

🛑 **`theme-engine` n'est pas le seul à dévoiler l'application.** Sur un profil **sans thème par
défaut**, le boot libère le dévoilement à la fin de `registry.init()`, et `whenAppReady()` sert aussitôt
un abonné tardif. **L'ordre entre écouteurs, lui, ne bouge pas** : avant le dévoilement, ils sont posés
dans l'ordre des `init()`.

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
`app:ready`**, pas sur la date de chargement. Il n'est pas exécuté ici.

Position dans `presets/manifest.full.ts` : **dernière du lot de clôture** (les capacités de réglage
ajoutées ensuite le sont en queue, leur position étant libre).

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                    | Statut vis-à-vis de R.8                                      |
| ----------------------------------------- | ------------------------------------------------------------ |
| `kernel/themes/index.js`                  | **Baril** — `ThemeApplierCore`, `ThemeLoader` et leurs types |
| `kernel/shared/index.js` (`whenAppReady`) | **Baril de médiation** — l'abonnement du chargement          |

Le reste passe par `utils/` : `utils/log`, `utils/errors`, `utils/general/geoleaf-global`.
**Aucun accès direct à la carte** : la recomposition est faite par
le moteur, et le cadrage sur la vue d'un thème aussi (`kernel/themes/theme-applier/view.ts`). **Aucune référence à un plugin** — règle `no-plugin-in-core`.

### Frontière côté CSS

Aucune feuille : le titre et sa liste appartiennent à l'interface (`kernel/ui/shell/css/shell.css`). La
capacité ne pose rien sur la carte, et n'a donc aucune place à y défendre.

---

## Écarts au CDC source

Le CDC `CDC_capacite-theme-selector.md` (v1.0.7, 10/07/2026) a été **consommé** en écrivant cette
fiche, puis **retiré du dépôt** — plus aucun fichier de ce nom n'y existe. La table ci-dessous est
donc désormais la seule trace de ses écarts, et c'est la raison pour laquelle elle cite l'énoncé
source _in extenso_ plutôt que d'y renvoyer.

| Énoncé du CDC                                                                                  | Ce que dit le code                                                                                                                                               |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Gate **opt-out**, `configSchema {enabled}` défaut `true` »                                   | Le schéma annonce **`false`**, et le gate tardif teste `=== true` : c'est un **opt-in** — voir §Le double gate                                                   |
| `config.ts` → `getThemeSelectorConfig()` sur `DEFAULTS {enabled:true}`                         | **Ce fichier n'existe pas** ; l'exemption est nommée dans `packages/core/__tests__/capabilities/scaffold-taxonomy.test.ts`                                       |
| `public-api.ts` → `buildPublicApi()` → façade `ThemeSelector`                                  | **Ce fichier n'existe pas non plus.** L'installeur monte l'orchestrateur directement, et il n'y a pas de façade ESM                                              |
| Garde d'acceptation « activée **ET `themes.length > 0`** »                                     | La garde mesurée est **le profil actif**. Le cas « aucun thème » est couvert avant le chargement, ou par son **rejet**                                           |
| Accès au moteur par **seams** `_ThemeApplier` / `_ThemeLoader`                                 | **Import direct** du baril `kernel/themes/`. Le CDC l'a lui-même requalifié en v1.0.4 : le namespace ne porte qu'une copie superficielle divergente de l'applier |
| `ThemeEngineModule` deps `["geojson"]` (§5)                                                    | `["geojson", "ui"]` — déjà requalifié en v1.0.4 du CDC, et c'est ce qui rend l'invariant d'ordre robuste au retrait discuté ailleurs                             |
| Façade montée dans `packages/core/src/globals/globals.ui.ts` **et** `globals.ui-lite.ts`       | Montée par `install.ts` → `registerGlobals`. `globals.ui-lite.ts` **n'existe pas**                                                                               |
| §10 « Le sélecteur est présent en **Lite** », `boot-lite.ts`                                   | **Le build Lite n'a plus d'existence** — ni entrée, ni manifeste, ni fichier `*-lite`. Versé au registre                                                         |
| Enregistrement inline dans `app/boot.ts`                                                       | Passe par l'installeur du manifeste de preset ; le module de cycle de vie vit **dans** la capacité                                                               |
| CSS `css/components/_theme-selector.css` importée par `packages/core/src/css/geoleaf-main.css` | La capacité n'a pas de feuille                                                                                                                                   |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : la décision de conception centrale
(découpler le chargement des couches du système de thème, et garder le moteur au kernel parce que
`geoleaf:theme:applied` est le signal central), l'exigence d'acceptation formulée par Mattieu
(sans thème ou sans capacité, pas de choix **mais les données s'affichent**), les pièges de
nommage voisins (le sélecteur de style par couche, le mode clair/sombre, les fonds de carte), et
les alternatives écartées de la table §Décisions.
