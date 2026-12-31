---
type: spec-capacite
title: language-switcher — le sélecteur de langue de l'interface
capability_id: language-switcher
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# language-switcher — le sélecteur de langue de l'interface

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le choix de la langue est une fonction de réglage déclarée (`language-switcher.choice`), dessinée par l'interface en liste native ; bouton, liste maison, `display` et feuille de style disparaissent. La langue choisie est téléchargée avant le rechargement, et une langue qui n'arrive pas laisse la page en place. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/language-switcher/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

---

## Périmètre

### Ce que la capacité fait

Elle offre la **langue de l'interface** dans les réglages : un choix parmi les langues offertes. Elle
persiste ce choix et recharge la page dessus. Elle ne dessine rien : elle **déclare** la fonction
`language-switcher.choice`, et l'interface dessine le contrôle.

Elle n'ajoute **aucun poids de traduction** : la page ne télécharge que la langue affichée, et la
nouvelle est téléchargée au moment du choix, avant le rechargement.

### Ce qu'elle ne fait pas

- **Elle ne traduit pas les DONNÉES.** L'i18n couvre le _chrome_ — boutons, panneaux, messages.
  Les noms de POI et les libellés de couches viennent des profils, et les traduire supposerait des
  champs multilingues dans le modèle de données.
- **Elle ne bascule pas à chaud** : changer de langue **recharge la page**. Voir §Décisions.
- **Elle ne résout pas la langue au boot** — c'est `utils/i18n/i18n.ts` → `initI18n()` qui arbitre
  les sources ; la capacité ne fait qu'**écrire** dans deux d'entre elles.
- **Elle n'ajoute pas de langue** — et en ajouter une n'est pas seulement un geste kernel. Un
  dictionnaire de plus, c'est `LANGS`, un `src/lang/lang-<code>.ts` et sa ligne dans `src/lang/index.ts` ; mais le jeu **offert** ne se
  lit pas dans `LANGS` : `getOfferedLanguages()` filtre `SUPPORTED_LANGUAGES`, module-locale à
  `config.ts`, qui porte en plus l'endonyme. Une langue versée au seul `LANGS`
  répondrait à `?lang=` **sans jamais être proposée**. ⚠️ Et **rien ne tient les deux
  listes ensemble** : `SUPPORTED_LANGUAGES` n'est lue nulle part ailleurs que dans `config.ts`,
  et aucune garde ne la confronte à `LANGS`.
- **Elle ne détecte pas `navigator.language`** — non instruit : l'interaction avec la persistance
  et avec le partage de lien demande d'être tranchée d'abord.

---

## Fonctionnalités

| ID    | Fonctionnalité                     | Entrée                                           | Sortie observable                                                                                                                                                                                                                                                                                    | Code                                                           |
| ----- | ---------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| LS-01 | Fonction de réglage                | Capacité activée, au moins deux langues offertes | `language-switcher.choice`, zone `settings` : une ligne « Langue » dans la liste des réglages, à la place que lui donne le menu du profil. Une seule langue offerte : aucune ligne                                                                                                                   | `module.ts` → `ui.functions` ; `kernel/ui/shell/drawn-menu.ts` |
| LS-02 | Choix dans une liste native        | Réglages ouverts                                 | Un `<select>` dont chaque option porte l'endonyme et son attribut `lang` ; clavier et lecteur d'écran viennent avec l'élément                                                                                                                                                                        | `kernel/ui/shell/settings-list.ts`                             |
| LS-03 | Langue active présélectionnée      | Réglages ouverts                                 | L'option de `getActiveLang()` est choisie ; la liste est relue à chaque ouverture                                                                                                                                                                                                                    | `module.ts` → `getValue`                                       |
| LS-11 | Bascule de langue                  | Choix dans la liste, ou `switchTo(code)`         | La langue est téléchargée **d'abord** (`prepareLang`), puis écriture `localStorage` et rechargement sur l'URL portant `?lang=<code>`. Sans réseau, une langue jamais affichée sur l'appareil laisse la page en place, un message le dit (`toast.language.unavailable`), et le choix n'est pas retenu | `language-switch.ts` → `switchToLanguage`                      |
| LS-12 | Rejet d'un code forgé              | `switchTo("../fr")`, `switchTo("fra")`           | Refus journalisé, **aucune écriture, aucune navigation** — forme acceptée : deux lettres minuscules                                                                                                                                                                                                  | `language-switch.ts` → `LANG_CODE_RE`                          |
| LS-13 | Navigation privée tolérée          | `localStorage` indisponible                      | La bascule s'applique tout de même à ce chargement via `?lang=`, sans être mémorisée                                                                                                                                                                                                                 | `language-switch.ts`                                           |
| LS-14 | Restriction de la liste offerte    | `languages: ["fr","en"]`                         | Seules ces entrées sont proposées                                                                                                                                                                                                                                                                    | `config.ts` → `getOfferedLanguages`                            |
| LS-15 | Code inconnu écarté **en silence** | `languages: ["fr","xx"]`                         | `xx` est **abandonné sans avertissement** — offrir une langue sans dictionnaire basculerait l'UI sur un repli muet                                                                                                                                                                                   | `config.ts` → `getOfferedLanguages`                            |
| LS-16 | Filtre vide neutralisé             | `languages: ["zz"]` (ne correspond à rien)       | Repli sur **toute** la liste — un choix vide serait pire qu'un filtre ignoré                                                                                                                                                                                                                         | `config.ts` → `getOfferedLanguages`                            |
| LS-19 | Déclaration introspectable         | —                                                | `getAllCapabilities()` la liste, `getCapabilitySchema("language-switcher")` rend son schéma sans `loader`                                                                                                                                                                                            | `language-switcher-capability.ts`                              |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/language-switcher/` — dont
une série dédiée à **l'ordre de résolution de `initI18n()`** —, le contrôle déclaré dans
`packages/core/__tests__/ui/setting-controls.test.ts`, et le parcours dans `e2e/25-language-switcher.spec.ts`.

---

## Configuration

Bloc `modules.language-switcher` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre   | Type      | Défaut  | Où c'est lu                                                                                                                |
| ----------- | --------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `enabled`   | `boolean` | `false` | `config.ts` → `getLanguageSwitcherConfig()` ; **décide de la visibilité** par la `profileKey` de la fonction (`module.ts`) |
| `languages` | `array`   | `[]`    | `config.ts` → `getOfferedLanguages()`. **Vide signifie « toutes »**, pas « aucune » — voir ci-dessous                      |

Le bloc vit à la **racine** (`profiles/geoleaf.config.json`) : la langue de l'interface ne doit pas
dépendre du profil de données affiché.

⚠️ **`languages: []` n'est pas un défaut vide, c'est un défaut _ouvert_.** Le schéma annonce le
tableau vide, et le lecteur l'interprète comme « offrir tous les dictionnaires compilés ». Trois
replis en cascade protègent cette clé, parce qu'un choix sans option est un cul-de-sac d'interface :
absente ou vide → toutes ; codes inconnus → écartés ; filtre qui ne correspond à rien → toutes.

⚠️ **Double gate, comme [`theme-toggle`](theme-toggle.md) et
[`profile-switcher`](profile-switcher.md)** : `enableWhenAbsent: true` ne concerne que
le démarrage du module ; le **défaut destiné à l'intégrateur est OFF**, décidé quand
le menu est dessiné (`profileKey` + `defaultVisible: false`). Le CDC source annonçait `false` — voir
§Écarts au CDC.

🛑 **L'introspection ne voit QUE le premier des deux gates, et elle répond donc l'inverse du défaut.**
`GeoLeaf.Introspection.getCapabilityStatus()` calcule son `enabled` en réévaluant le gate de la
**déclaration** contre la configuration au moment de l'appel — jamais un verdict figé, ce qui est
juste. Mais sur un profil qui ne porte aucun bloc `modules.language-switcher`,
`enableWhenAbsent: true` fait répondre `enabled: true` **pendant que le choix n'est nulle part**. La
question « le choix est-il offert ? » a sa méthode : `GeoLeaf.LanguageSwitcher.isEnabled()`. Le membre
voisin `embarked` répond à une autre question encore — la déclaration vient-elle d'un installeur de
préréglage —, pas à celle de la visibilité.

### Les langues offertes, et le 7ᵉ nom qui n'est pas une langue

`config.ts` → `SUPPORTED_LANGUAGES` énumère les langues proposées, avec pour chacune son
**endonyme** (`Français`, `English`, `Español`, `Português`, `Italiano`, `Deutsch`). La liste est
module-locale : le seul chemin d'accès est `getOfferedLanguages()`, qui applique le filtre.

⚠️ **`LANGS` (dans `utils/i18n/i18n.ts`) porte une clé de plus que le nombre de dictionnaires** :
`al` est un **alias** vers l'allemand (abréviation française d'« Allemand »), pas une
langue supplémentaire. Compter les clés de `LANGS` pour compter les langues donnerait donc un
résultat faux. Conséquence pratique : `?lang=al` fonctionne, et `getActiveLang()` rend `de`, parce que
`LANGS` associe chaque code accepté à la langue qu'il désigne : la liste présélectionne donc
« Deutsch ». **Seconde conséquence, et elle est porteuse** : `initI18n()` publie la langue résolue dans
`<html lang>`, et l'attribut reçoit `de`, jamais `al`. `al` n'est
pas une sous-étiquette de langue — l'y écrire rendrait un attribut qu'aucun agent utilisateur
n'interprète. La valeur vient de `getActiveLang()` et non du code de résolution ; l'avertissement
est porté sur place, dans `_syncDocumentLang()`. La forme acceptée par `switchToLanguage` (deux lettres
minuscules) laisse aussi passer `al`, bien qu'il ne soit pas offert.

🛑 **Cette publication est conditionnelle depuis `ui.syncDocumentLang`, et le motif n'est pas
l'accessibilité — c'est la PROPRIÉTÉ de l'attribut.** `<html lang>` vaut pour la page entière,
et une carte n'en est pas toujours propriétaire : intégrée dans un hôte qui pose l'attribut pour
sa propre session, elle réécrivait la locale de tout ce qui l'entoure. La clé vaut `true` par
défaut — l'application autonome garde le comportement ci-dessus, qui reste le bon pour elle.
⚠️ **L'opt-out supprime l'écriture, rien d'autre** : `getActiveLang()`, `?lang=`, la préférence
stockée et les libellés résolvent à l'identique. ⚠️ **`initI18n()` est le seul à écrire
l'attribut** : un libellé résolu avant le boot se lit dans la configuration vivante sans rien publier.
Sans cela, l'attribut serait réécrit avant que l'hôte ait pu dire `false`.

### Endonymes, et pourquoi ce n'est pas un détail

Chaque langue se nomme **dans sa propre langue**. Quelqu'un qui atterrit sur une page rédigée dans
une langue qu'il ne lit pas reconnaît tout de même « Deutsch » ou « Español » ; « Allemand » ne lui
servirait à rien. C'est écrit sur place dans `config.ts`, et c'est la raison pour laquelle ces
libellés **ne passent pas par l'i18n**.

---

## Contrat exposé

### API publique

`GeoLeaf.LanguageSwitcher`, construit par `public-api.ts` → `buildPublicApi()`, monté par
`install.ts` → `registerGlobals(gl)`, re-exporté par la façade ESM
`src/api/geoleaf.language-switcher.ts` (sans logique — gate `scripts/check-facade-purity.cjs`).

| Membre           | Rend / fait                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| `list()`         | Les langues offertes (`code`, `label`), filtre appliqué                                         |
| `current()`      | Le code actif — **délègue à `getActiveLang()`**, donc les deux ne peuvent pas divulguer d'écart |
| `switchTo(code)` | Valide le code, télécharge la langue, persiste et recharge avec `?lang=` — voir LS-11           |
| `isEnabled()`    | `true` quand `modules.language-switcher.enabled === true`                                       |
| `getConfig()`    | Le bloc `modules.language-switcher` fusionné sur les défauts                                    |

`current()` ne recalcule rien : l'i18n dérive son résultat de la langue active. C'est ce qui
rend impossible une dérive entre la langue **appliquée** et la langue **annoncée**.

Typage publié : `src/global.d.ts`, section des capacités (`LanguageSwitcher?:` →
`LanguageSwitcherPublicApi`). Ne pas citer de numéro de ligne pour ce fichier.

### Événements

La capacité **n'émet et n'écoute aucun événement**. Elle parle à l'interface par sa seule déclaration
`ui.functions` : le contrat est `MenuFunctionDeclaration` (`contracts/core-module.contract.ts`).

### Stockage écrit et paramètre d'URL

| Canal                     | Portée        | Rôle                                                                              |
| ------------------------- | ------------- | --------------------------------------------------------------------------------- |
| `?lang=<code>` dans l'URL | ce chargement | Rend **ce** chargement déterministe, et c'est la source que l'i18n lit en premier |
| `localStorage["gl-lang"]` | durable       | La préférence, restaurée aux visites suivantes (`LANG_STORAGE_KEY`)               |

Ordre de résolution, dans `initI18n()` : `?lang=` → `localStorage["gl-lang"]` → `ui.language` →
français.

⚠️ **Deux invariants du kernel dont cette capacité dépend, et qu'il ne faut pas casser :**

1. **`?lang=` reste au sommet.** Si la préférence enregistrée primait, la même URL montrerait une
   langue différente selon le visiteur : le lien cesserait d'être une référence reproductible.
   `initI18n()` porte cette raison en commentaire, à l'endroit exact où l'ordre est écrit.
2. **La lecture du stockage est enveloppée d'un `try/catch`.** `initI18n()` tourne **avant** le
   premier `getLabel()` ; l'accès au stockage **jette** en navigation privée sur certains moteurs,
   et une exception là emporterait tout le boot. Le repli silencieux sur la langue configurée est
   le seul comportement acceptable. `_readStoredLang()` porte cet avertissement.

Un code inconnu (URL ou stockage) retombe sur le français sans casser le boot. Une langue connue dont
le fichier n'arrive pas (lien ouvert hors ligne) cède la place au français, puis à la première qui se
charge : la page **entière** est alors dans cette langue, et `getActiveLang()` le dit.

---

## Décisions de conception

| Décision                                           | Pourquoi                                                                                                                                                            | Alternative écartée                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Un réglage déclaré, dessiné par l'interface**    | La capacité dit ce qu'est le choix (options, valeur, geste) ; l'interface le rend de la même façon à toutes les largeurs. Aucun DOM ni CSS à maintenir ici          | Un bouton et une liste à elle, posés dans des conteneurs qu'elle ne possède pas  |
| **Un `<select>` natif**                            | Le seul choix que tout clavier et tout lecteur d'écran connaissent déjà ; chaque option porte son `lang`                                                            | Une liste maison, avec son contrat clavier à tenir                               |
| **Bascule = rechargement**                         | Une seule langue est téléchargée, et chaque libellé est résolu à la **construction** de son nœud DOM. Une bascule à chaud imposerait de re-rendre toute l'interface | Le re-rendu à chaud                                                              |
| **Télécharger avant de recharger**                 | Sans réseau, recharger ferait perdre sa place à l'utilisateur pour revenir dans la même langue                                                                      | Écrire le choix puis recharger                                                   |
| **Priorité au paramètre d'URL**                    | Un lien partagé doit rendre la même chose pour son destinataire que pour son auteur                                                                                 | Faire primer la préférence enregistrée — le partage deviendrait non déterministe |
| **Deux canaux, deux rôles** (URL + `localStorage`) | L'URL rend ce chargement reproductible ; le stockage porte la préférence. Un seul canal perdrait l'un des deux                                                      | Un seul canal                                                                    |
| **Trois replis sur `languages`**                   | Un choix sans option est un cul-de-sac. Chaque repli couvre une façon différente d'arriver à zéro entrée                                                            | Un seul contrôle de validité                                                     |
| **Codes inconnus écartés en silence**              | Offrir une langue sans dictionnaire basculerait l'UI sur un repli muet — pire qu'une entrée manquante                                                               | Les honorer, ou lever                                                            |
| **Libellés en endonymes, hors i18n**               | Un utilisateur perdu dans une langue qu'il ne lit pas doit reconnaître la sienne                                                                                    | Traduire les noms de langues — « Allemand » n'aide pas un germanophone égaré     |
| Pas de `loader`                                    | Inline avec le bundle UI ; le gate de configuration décide                                                                                                          | Un `import()` paresseux                                                          |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `LanguageSwitcherModule` : `id = "language-switcher"`,
`dependencies = ["geojson"]`. `init()` et `destroy()` ne font **rien** : le choix est lu quand les
réglages s'ouvrent.

Position dans `presets/manifest.full.ts` : libre — l'ordre des réglages vient du menu du profil, ou du
`order` de la fonction dans le menu par défaut.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                                                                                    | Statut vis-à-vis de R.8           |
| --------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `kernel/config/config-primitives.js`                                                                      | **Exception** nommée par la règle |
| Le reste passe par `utils/` : `utils/log`, `utils/notify`, et `utils/i18n/i18n` — dont elle consomme      |
| `getLabel`, `getActiveLang`, `prepareLang` et `LANG_STORAGE_KEY`. Le contrat de la fonction est un import |
| de types seuls.                                                                                           |

⚠️ **`LANG_STORAGE_KEY` est importée, jamais recopiée.** La capacité écrit la clé que l'i18n lit :
deux littéraux indépendants divergeraient sans qu'aucune gate ne le voie, et la préférence
cesserait silencieusement d'être relue au boot.

### Ce que la capacité ne touche pas

- **Aucun accès à la carte**, aucun `IMapAdapter` utilisé.
- **Aucune référence à un plugin** — règle `no-plugin-in-core`, vérifiée par
  `scripts/verify-core-standalone.cjs`. Les dictionnaires de plugins (`registerLang`, `registerDict`) sont gérés
  par l'i18n kernel, sans passer par ici.

### Frontière côté CSS

Aucune feuille : la ligne de réglage appartient à l'interface (`kernel/ui/shell/css/shell.css`).

---

## Écarts au CDC source

Le CDC `CDC_capacite-language-switcher.md` (v1.0.0, 25/07/2026) a été **consommé** en écrivant
cette fiche, puis retiré du dossier de tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                               | Ce que dit le code                                                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Décision 3 — gate opt-in avec **`enableWhenAbsent: false`** | `enableWhenAbsent: **true**` — enregistrement seul, plus un gate tardif. Sémantique visible identique (opt-in), mécanisme différent                |
| « `languages` — défaut : **les 6 dictionnaires** »          | Le schéma annonce **`[]`**, et le lecteur l'interprète comme « toutes ». L'**effet** décrit est juste, la **valeur déclarée** ne l'est pas         |
| « Un code inconnu est ignoré **avec avertissement** »       | Il est ignoré **en silence** : `getOfferedLanguages()` filtre sans journaliser. Seul `switchToLanguage` avertit, et sur la _forme_ du code         |
| « 6 langues » (rapporté aux clés de `LANGS`)                | **6 dictionnaires**, mais **7 clés** dans `LANGS` : `al` est un alias vers l'allemand. L'énoncé est juste sur les dictionnaires, faux sur les clés |
| « 1 ligne kernel modifiée », seuils de couverture en clair  | Chiffres mesurables recopiés — non repris ici, par la règle 1                                                                                      |
| « gate `verify-facade-purity` »                             | Le script est `scripts/check-facade-purity.cjs` ; son décompte est celui qu'il imprime                                                             |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les cas d'usage (démonstration
internationale, déploiement public multilingue, lien partagé imposant sa langue, intégrateur
mono-langue qui ne configure rien), l'origine — le sprint T1b a supprimé la couche de démonstration
qui portait ce sélecteur, **sans migration** —, et les alternatives écartées de la table §Décisions.
