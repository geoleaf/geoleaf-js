---
type: spec-capacite
title: profile-switcher — le sélecteur de profil de données, dans le bandeau
capability_id: profile-switcher
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# profile-switcher — le sélecteur de profil de données

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/profile-switcher/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (seconde série de retours).** `8aa1fbff5` : le choix du profil est dans le bandeau sur ordinateur et tablette, dans les réglages sur téléphone (PS-01, PS-06). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le choix du profil est une fonction de réglage déclarée (`profile-switcher.choice`), dessinée par l'interface en liste native : choisir recharge aussitôt sur le profil. Le contrôle en tête du gestionnaire de couches, son bouton « Appliquer », le seam `geoleaf:layer-manager:panel` et la feuille de style disparaissent. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (09bdee2a5).** Imports regroupés par module et remontés en tête de fichier (règles `import-x`), sans changement de comportement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa
>    place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

---

## Périmètre

### Ce que la capacité fait

Elle offre dans le bandeau, à droite du logo, le choix du **profil de données** — le jeu de couches, la taxonomie, les
thèmes et l'emprise —, sans URL à taper ni console. Le choix est **persisté** et retrouvé aux visites
suivantes. Elle ne dessine rien : elle **déclare** la fonction `profile-switcher.choice`, et
l'interface dessine le contrôle : un bouton du bandeau sur ordinateur et tablette, une ligne des réglages sur
téléphone.

Un profil est l'unité de configuration métier de GeoLeaf. Le gestionnaire de couches répond
à « quelles couches je regarde ? » ; le profil est la question d'un cran au-dessus.

### Ce qu'elle ne fait pas

- **Elle ne bascule pas à chaud** : changer de profil **recharge la page**. Voir §Décisions.
- **Elle ne découvre pas les profils** au runtime : la liste est **récoltée au build** par
  `scripts/build-deploy.cjs` et injectée dans `data.availableProfiles`. Un navigateur ne peut pas
  énumérer un répertoire serveur.
- **Elle ne résout pas le profil au boot** — c'est `app/boot-core.ts` qui arbitre les trois
  sources ; la capacité ne fait qu'**écrire** dans deux d'entre elles.
- **Elle ne s'affiche pas s'il n'y a qu'un profil** : une liste à une seule option annonce un
  choix qui n'existe pas.
- **Elle ne filtre pas les profils par droits** et **ne les édite pas** — hors périmètre, cela
  dépendrait du plugin `connector` et du futur Studio.
- **Elle ne met pas le profil dans le permalien** — chantier `permalink`, non instruit.

---

## Fonctionnalités

| ID    | Fonctionnalité                    | Entrée                                                          | Sortie observable                                                                                                                                                                                                                        | Code                                                                                 |
| ----- | --------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| PS-01 | Fonction du bandeau               | Capacité activée, au moins deux profils                         | `profile-switcher.choice`, zone `settings`, `isInHeader` : à droite du logo et avant le thème, un bouton au nom du profil actif et sa liste ; sur téléphone, un `<select>` dans les réglages, à la place que lui donne le menu du profil | `module.ts` → `ui.functions` ; `kernel/ui/shell/banner-title.ts`, `settings-list.ts` |
| PS-04 | Seuil de deux profils             | `data.availableProfiles` absent, non-tableau, ou < 2 entrées    | **Aucune** ligne, aucune erreur                                                                                                                                                                                                          | `kernel/ui/shell/drawn-menu.ts` ; `config.ts` → `getAvailableProfiles`               |
| PS-05 | Libellé affiché                   | Entrées récoltées                                               | `displayLabel`, à défaut l'`id` ; l'`icon` n'est pas dessinée : une option ne tient que du texte, et un lecteur d'écran l'épellerait avant chaque nom (RGAA 13.5)                                                                        | `module.ts` → `getOptions`                                                           |
| PS-06 | Reflet du profil actif            | Ouverture de la liste                                           | L'option du profil actif est choisie ; la liste est relue à chaque ouverture                                                                                                                                                             | `module.ts` → `getValue`                                                             |
| PS-10 | Bascule de profil                 | `switchTo(id)`, ou choix dans la liste                          | Écriture dans les deux stockages, purge du cache du service worker, puis rechargement sur l'URL portant `?profile=&t=` ; l'adresse quitte la vue de l'ancien profil (son permalien) : le nouveau profil démarre sur la sienne            | `profile-switch.ts` → `switchToProfile`                                              |
| PS-11 | Purge du cache du service worker  | idem                                                            | `postMessage({ type: "CLEAR_CACHE" })` au contrôleur — **au mieux**, jamais attendu                                                                                                                                                      | `profile-switch.ts` → `_clearServiceWorkerCache`                                     |
| PS-12 | Rejet d'un identifiant forgé      | `switchTo("../etc")`                                            | Refus journalisé, **aucune écriture de stockage, aucune navigation**                                                                                                                                                                     | `profile-switch.ts` → `PROFILE_ID_RE`                                                |
| PS-13 | Navigation privée tolérée         | `localStorage` indisponible                                     | La bascule fonctionne quand même pour ce chargement (via `sessionStorage`), sans être mémorisée                                                                                                                                          | `profile-switch.ts`                                                                  |
| PS-14 | Entrées malformées écartées       | `data.availableProfiles` édité à la main                        | Les entrées sans `id` chaîne non vide sont filtrées, les autres restent                                                                                                                                                                  | `config.ts` → `getAvailableProfiles`                                                 |
| PS-16 | Déclaration introspectable        | —                                                               | `getAllCapabilities()` la liste, `getCapabilitySchema("profile-switcher")` rend son schéma sans `loader`                                                                                                                                 | `profile-switcher-capability.ts`                                                     |
| PS-18 | Profil masqué                     | `"listed": false` dans le `profile.json`                        | Le profil est déployé et démarre (choix mémorisé, option `profile` du boot) mais n'entre pas dans `data.availableProfiles` ; un profil actif masqué est refusé par la garde de récolte (PH-05) et dit en `log.err` au build              | `scripts/build-deploy.cjs` (récolte, §6)                                             |
| PS-19 | Ordre de la liste                 | `listOrder` (entier ≥ 1) dans le `profile.json`                 | Les profils qui le déclarent d'abord, croissants ; les autres ensuite, par identifiant (l'ordre d'avant la clé) ; égalité départagée par l'identifiant                                                                                   | `scripts/build-deploy.cjs` → `orderSwitcherProfiles`                                 |
| PS-20 | Choix mémorisé devenu introuvable | `localStorage["gl-profile"]` nomme un profil répondu 404 ou 410 | Le démarrage oublie le choix, ouvre le profil par défaut et le dit ; un profil injoignable (hors ligne, 5xx) garde le choix et l'écran d'échec                                                                                           | `app/boot-core.ts` → `_openDefaultProfile`                                           |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/profile-switcher/` —
dont un qui vérifie que l'installer est **appendu** après les capacités préexistantes du manifeste, et
`packages/core/__tests__/capabilities/profile-switcher/profile-harvest.guard.test.ts`, qui ne teste pas la capacité mais **ce dont PS-04 dépend** : la
récolte lue sur le disque, dérivée du disque et jamais écrite en dur (voir §Configuration). Le parcours
est dans `e2e/24-profile-switcher.spec.ts`.

---

## Configuration

### Bloc de la capacité

| Paramètre | Type      | Défaut  | Où c'est lu                                                                                                               |
| --------- | --------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `enabled` | `boolean` | `false` | `config.ts` → `getProfileSwitcherConfig()` ; **décide de la visibilité** par la `profileKey` de la fonction (`module.ts`) |

Le bloc vit à la **racine** (`profiles/geoleaf.config.json`), pas dans un profil : un sélecteur
qui disparaîtrait selon le profil affiché serait un piège — on ne pourrait plus revenir.

⚠️ **Double gate, comme [`theme-toggle`](theme-toggle.md)** : `enableWhenAbsent: true` ne concerne
que **le démarrage du module** ; le **défaut destiné à l'intégrateur est OFF**, décidé quand le menu
est dessiné, sur la configuration fusionnée. Le CDC source annonçait `enableWhenAbsent: false` — voir
§Écarts au CDC.

### Données consommées, non configurées — `data.availableProfiles`

`config.ts` lit **deux choses sans rapport**, délibérément : le bloc de la capacité (_comment_ le
sélecteur se comporte) et `data.availableProfiles` (_quels_ profils existent).

`data.availableProfiles` est **généré**, jamais écrit à la main :
`scripts/build-deploy.cjs` parcourt `profiles/`, ignore `schemas/` et tout répertoire préfixé `_`,
et pour chaque profil restant lit son `profile.json` — `profiles/<profil>/profile.json`, un fichier
**par profil** — pour en récolter :

| Champ          | Origine                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| `id`           | Le nom du répertoire du profil                                                                                |
| `displayLabel` | `displayLabel` du `profile.json`, sinon `label`, sinon l'`id`                                                 |
| `icon`         | `icon` du `profile.json` — omis s'il est absent ; récolté pour l'hôte, le sélecteur ne le dessine pas (PS-05) |

Deux clés du `profile.json` règlent la liste sans être récoltées : `listed: false` garde le profil
hors de la liste (PS-18) — un banc de test, un profil en cours d'écriture —, et `listOrder` le place
(PS-19). Le profil masqué reste copié et servi : seul le sélecteur l'ignore.

Un `profile.json` illisible **n'est jamais ignoré en silence** : la récolte émet un avertissement
nommant le profil exclu, parce qu'un profil absent de la liste est un profil que l'utilisateur ne
peut plus atteindre, et que rien d'autre dans le pipeline ne le signalerait.

⚠️ **Sous deux profils, c'est PS-04 qui s'applique : une dégradation volontaire, pas une erreur.** Le
compte se mesure, il ne se recopie pas : `ls profiles/ | grep -v '^schemas$' | grep -v '^_' | grep -v '\.'`,
plus `data.availableProfiles` du config racine livré, à relire dans chaque variante de `deploy/`.

Une garde unitaire — donc sur le chemin PAR DÉFAUT, « Unit tests » et « Coverage gate » —
affirme que **la récolte est sans perte** :
`packages/core/__tests__/capabilities/profile-switcher/profile-harvest.guard.test.ts`. Elle rougit
si un `profile.json` devient illisible (**PH-02**), si la récolte tombe à zéro (**PH-01**), ou si
une entrée récoltée ne survit pas au filtre runtime de `getAvailableProfiles` (**PH-03**), si le
profil actif de `profiles/geoleaf.config.json` n'est pas listé (**PH-05**), ou si la liste ne suit
plus `listOrder` puis l'identifiant (**PH-06**) ; son témoin inverse (**PH-04**) éprouve les
mécanismes sur un arbre synthétique. Un profil `listed: false` n'est pas une perte : PH-02 le compte
à part.

⚠️ **Ce qu'elle ne fait PAS, et qu'il ne faut pas lui prêter** : elle **n'exige pas deux profils**.
Livrer un second profil est une décision produit ; une garde en `≥ 2` imposerait cet arbitrage au
lieu de mesurer une dégradation. Son plancher est **1**. La visibilité effective du sélecteur reste
donc éprouvée par le seul `e2e/24-profile-switcher.spec.ts`, **hors chemin par défaut** — et ce
spec porte une précondition mesurée sur la variante servie, qui le fait sauter en
dessous de deux profils **et se réarmer tout seul** au-dessus.

---

## Contrat exposé

### API publique

`GeoLeaf.ProfileSwitcher`, construit par `public-api.ts` → `buildPublicApi()`, monté par
`install.ts` → `registerGlobals(gl)`, re-exporté par la façade ESM
`src/api/geoleaf.profile-switcher.ts` (sans logique — gate `scripts/check-facade-purity.cjs`).

| Membre         | Rend / fait                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| `list()`       | Les profils récoltés (`[]` si aucun — application servie depuis les sources, sans étape de déploiement) |
| `current()`    | L'identifiant du profil actif, ou `null` avant chargement de la configuration                           |
| `switchTo(id)` | Persiste, purge le cache du service worker, recharge — **valide l'identifiant d'abord**                 |
| `isEnabled()`  | `true` quand `modules.profile-switcher.enabled === true`                                                |
| `getConfig()`  | Le bloc `modules.profile-switcher` fusionné sur les défauts                                             |

`current()` passe par `getGeoLeaf()?.Config?.getActiveProfileId()` en accès **défensif** : la
capacité ne suppose ni que le namespace est monté, ni que la façade porte la méthode.

Typage publié : `src/global.d.ts`, section des capacités (`ProfileSwitcher?:` →
`ProfileSwitcherPublicApi`). Ne pas citer de numéro de ligne pour ce fichier.

### Événements

La capacité **n'émet et n'écoute aucun événement**.

### Stockage écrit

| Clé                                     | Portée       | Rôle                                                                            |
| --------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| `sessionStorage["gl-selected-profile"]` | **one-shot** | Consommée par `app/boot-core.ts` au chargement suivant (lue **puis supprimée**) |
| `localStorage["gl-profile"]`            | durable      | La préférence, restaurée aux visites ultérieures (`PROFILE_STORAGE_KEY`)        |

Les deux clés sont **déclarées une seule fois**, dans `kernel/shared/profile-storage-keys.ts`
(ré-exportées par le baril) : elles ont deux écrivains de part et d'autre de la frontière
app/capacité, et une copie qui dérive ne casse pas — elle fait cesser le boot de voir le choix,
en silence. `profile-switch.ts` ré-exporte `PROFILE_STORAGE_KEY` pour ses consommateurs.

L'ordre de résolution au boot appartient à `app/boot-core.ts` (`_resolveSelectedProfile`) :
l'option `profile` de `boot()` / `mount()` (core ≥ 3.18.0), puis `sessionStorage` (one-shot, lu
et retiré même quand l'option gagne), puis `localStorage`, puis `data.activeProfile` du JSON.
L'option et les deux sources de stockage passent par la même validation d'identifiant — le
stockage est modifiable par l'utilisateur, donc une valeur forgée ne doit jamais atteindre un
chemin de `fetch`.

**Le contrat `sessionStorage` est prioritaire sur `localStorage` pour une raison mesurable** : plusieurs specs E2E
l'écrivent pour forcer un profil (`e2e/08-realtime.spec.ts`, `e2e/16-flatgeobuf.spec.ts`,
`e2e/vn-profiles-boot.spec.ts`, `e2e/helpers/boot.js`). Le garder prioritaire **et** one-shot
préserve ce contrat tout en servant de canal « forcer sans ancrer ».

---

## Décisions de conception

| Décision                                                    | Pourquoi                                                                                                                                                                                   | Alternative écartée                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **Liste récoltée au build**, pas au runtime                 | Un serveur HTTP ne renvoie pas d'index de répertoire, et ne doit pas. La récolte se greffe sur la boucle qui **copie déjà** les profils : les deux deviennent impossibles à désynchroniser | Une liste maintenue à la main — elle dérive de `profiles/` la première fois que quelqu'un oublie |
| **Bascule = rechargement de page**                          | Un profil redéfinit couches, taxonomie, thèmes et emprise ; un échange à chaud demanderait de démonter et rebâtir tout le pipeline GeoJSON, pour un gain nul                               | Le remplacement à chaud                                                                          |
| **Un réglage déclaré, dessiné par l'interface**             | La capacité dit les options, la valeur et le geste ; l'interface les rend de la même façon à toutes les largeurs, et la capacité reste entièrement retirable                               | Un contrôle à elle, inséré dans un panneau qu'elle ne possède pas                                |
| **Deux stockages, deux rôles**                              | `sessionStorage` est un contrat existant que des specs E2E écrivent ; `localStorage` est la préférence durable, nouvelle. Les confondre casserait l'un ou perdrait l'autre                 | Un seul stockage                                                                                 |
| **Rendu conditionné à ≥ 2 profils**                         | Une liste à une seule option annonce un choix qui n'existe pas                                                                                                                             | Toujours afficher                                                                                |
| **Champs `displayLabel` / `icon` additifs**                 | Les `label` existants sont techniques et hétérogènes ; les réécrire risquait de casser un affichage ailleurs. Un champ dédié est additif et réversible, avec repli en cascade              | Réécrire les `label`                                                                             |
| **Purge du cache du service worker au mieux, non attendue** | Une page sans service worker, ou dont le worker ne répond jamais, doit tout de même recharger                                                                                              | Attendre l'acquittement                                                                          |
| Pas de `loader`                                             | Inline avec le bundle UI ; la configuration décide                                                                                                                                         | Un `import()` paresseux                                                                          |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `ProfileSwitcherModule` : `id = "profile-switcher"`,
`dependencies = ["geojson"]`. `init()` et `destroy()` ne font **rien** : la liste est lue quand
l'en-tête est dessiné et quand elle s'ouvre, ou à l'ouverture des réglages sur téléphone.

Position dans `presets/manifest.full.ts` : **appendue** au moment de son ajout, et un
test le vérifie. L'ordre d'enregistrement est observable par introspection et le golden master
l'affirme — appendre laisse tous les index antérieurs intacts.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                                     | Statut vis-à-vis de R.8                          |
| ---------------------------------------------------------- | ------------------------------------------------ |
| `kernel/config/config-primitives.js`                       | **Exception** nommée par la règle                |
| `kernel/config/geoleaf-config/config-types.js` (type seul) | **Hub de types** — exception nommée par la règle |
| `kernel/shared/index.js`                                   | **Baril de médiation** — nommé par la règle      |

Passer par le baril pour les clés de stockage est le geste que la règle DÉSIGNE (voir §Stockage écrit),
pas un contournement. Le reste passe par `contracts/`, `api/` et `utils/` : `utils/log`,
`utils/general/geoleaf-global` (`getGeoLeaf`).

### La capacité est retirable

Le kernel n'en connaît que la déclaration, lue dans le registre des modules : **son code n'entre pas
dans le graphe** si une entrée ne liste pas son installer. Elle n'apporte aucune feuille de style.

**Aucune référence à un plugin** — règle `no-plugin-in-core`, vérifiée par
`scripts/verify-core-standalone.cjs`.

### Un point de couplage avec le déploiement

Cette capacité dépend d'une **étape de build** :
sans passage par `scripts/build-deploy.cjs`, `data.availableProfiles` est absent et le sélecteur ne
s'affiche pas. Ce n'est pas un défaut, c'est la dégradation prévue (PS-04) — mais c'est à savoir
quand on sert l'application directement depuis les sources.

---

## Écarts au CDC source

Le CDC `CDC_capacite-profile-switcher.md` (v1.0.0, 25/07/2026) a été **consommé** en écrivant cette
fiche, puis retiré du dossier de tri — trace au §Journal des décisions de
la refonte documentaire V3. Ce qu'il
disait et que le code contredit est consigné ici plutôt que perdu :

| Énoncé du CDC                                                                   | Ce que dit le code                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Décision 3 — gate opt-in avec **`enableWhenAbsent: false`**                     | `enableWhenAbsent: **true**` — enregistrement seul, plus un gate tardif sur la configuration fusionnée. La **sémantique** visible est bien opt-in ; le **mécanisme** est celui de `theme-toggle` version double gate |
| « **8 profils** récoltés au build »                                             | Le compte se mesure, il ne se recopie pas : voir §Configuration                                                                                                                                                      |
| « Profils : `tourism`, `france-rail`, `guyane-biodiversite`… »                  | `france-rail` et `guyane-biodiversite` n'existent plus                                                                                                                                                               |
| « `verify-facade-purity`, **26 façades** conformes aujourd'hui »                | Chiffre périmé, et de la classe qu'il ne faut pas recopier. La gate est `scripts/check-facade-purity.cjs`, son décompte est celui qu'elle imprime                                                                    |
| Seuils de couverture cités en clair (`90/88/88/79`)                             | Les seuils vivent dans `packages/*/vitest.config.ts` et **cliquettent vers le haut** ; les recopier ici les périmerait au prochain sprint                                                                            |
| Références à des numéros de ligne (`boot-core.ts:144`, `render-sections.ts:74`) | L'ordre de résolution et la remise à zéro du corps du panneau sont **exacts** ; seules les lignes ne sont pas reprises, elles se déplacent                                                                           |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les cas d'usage (démonstration
client, application multi-territoires, recette), l'origine de la capacité — le sprint T1b a
supprimé `packages/core/demo/`, qui portait ce sélecteur, **sans migration**, et cette capacité
le réintroduit —, et les alternatives écartées de la table §Décisions de conception.
