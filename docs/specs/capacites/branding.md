---
type: spec-capacite
title: branding — la ligne de marque posée en surimpression sur la carte
capability_id: branding
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# branding — la ligne de marque posée en surimpression sur la carte

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/branding/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : la barre d'état de l'interface adopte la surimpression ; le décalage du coin quand le panneau de filtre s'ouvrait est retiré de la feuille. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (bd22fd0ba).** Sous 768 px, le crédit revient à la ligne quand le texte est agrandi, au lieu d'être coupé. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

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
>    Cette fiche renvoie, elle ne recopie pas.

---

## Périmètre

### Ce que la capacité fait

Elle affiche un **texte personnalisable en surimpression de la carte**, monté comme un contrôle
natif via l'adaptateur, et en expose le pilotage impératif (`show` / `hide` / `setText`).

### Ce qu'elle ne fait pas

- **Elle n'affiche pas l'attribution cartographique.** Depuis 3.4.0, c'est le contrôle natif de
  MapLibre qui la porte, dans le coin opposé — bas-droit (`adapters/maplibre/maplibre-adapter.ts`) ;
  le texte par défaut de branding _mentionne_ MapLibre, mais ce n'est pas un mécanisme
  d'attribution. Un profil qui recopiait le crédit du fond dans `text` l'affiche désormais deux fois.
- **Elle n'a pas de contenu riche.** Le texte est posé en `textContent`, jamais en HTML : pas de
  lien, pas d'image, pas de balise.
- **Elle ne dit pas non plus « configure-moi ».** L'ancienne boîte de rappel affichée quand la clé
  `branding` était absente **a été supprimée** : une capacité non configurée ne rend rien, en
  silence.
- **Elle ne possède pas le conteneur où elle s'affiche.** `.maplibregl-ctrl-bottom-left` est
  **partagé** avec `legend`, `scale` et `coordinates` — voir §Dépendances et frontières, c'est le
  point d'attention le plus concret de cette capacité.

---

## Fonctionnalités

| ID    | Fonctionnalité                    | Entrée                                                     | Sortie observable                                                                                                                                                                                                                                                                                                               | Code                                         |
| ----- | --------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| BR-01 | Surimpression montée sur la carte | `BrandingModule.init(adapter)`                             | Contrôle `.gl-branding` contenant `.gl-branding__content`, ajouté via `addControl` à `position`, puis pris par la barre d'état de l'interface, à côté des crédits                                                                                                                                                               | `branding.ts` → `init` puis `_createControl` |
| BR-02 | Texte configurable                | `modules.branding.text`                                    | Le texte remplace le libellé par défaut                                                                                                                                                                                                                                                                                         | `branding.ts` → `init`                       |
| BR-03 | Texte par défaut traduit          | Aucun `text` configuré                                     | Libellé `ui.branding.default_text` de la langue active (fichiers `src/lang/lang-*.ts`) ; une seule langue par libellé (3.23.0 : « with » restait dans cinq dictionnaires), et la configuration livrée ne fixe plus de texte, qui écrasait la traduction                                                                         | `branding.ts` → `init`                       |
| BR-04 | Texte vide = silence assumé       | `modules.branding.text` valant la chaîne vide              | **Aucun contrôle créé**, un `Log.info` le dit — ce n'est pas une erreur                                                                                                                                                                                                                                                         | `branding.ts` → `init`, sortie anticipée     |
| BR-05 | Position configurable             | `modules.branding.position`                                | Sans l'interface, le contrôle reste à la position demandée ; dans l'interface, il est dans la barre d'état quelle que soit la clé ; en bas à gauche, au téléphone, il remonte avec le coin tant que le crédit du fond de carte est déplié (3.20.6 : jusque-là le crédit le couvrait au chargement)                              | `branding.ts` → `_createControl`             |
| BR-06 | Injection HTML impossible         | Texte contenant du balisage                                | Rendu littéral — `textContent` sur les deux chemins d'écriture (création et `setText`)                                                                                                                                                                                                                                          | `branding.ts` → `_createControl`, `setText`  |
| BR-07 | Neutralisation de la propagation  | Interaction sur la surimpression                           | Ni pan ni zoom parasite de la carte dessous ; la surimpression reçoit le pointeur, coin bas gauche compris — la règle `> *` de `branding.css` l'éteignait pour tous les enfants du coin jusqu'en 3.20.5                                                                                                                         | `branding.ts` → `blockMapPropagation`        |
| BR-08 | Affichage / masquage à chaud      | `GeoLeaf.Branding.show()` / `.hide()`                      | `style.display` du conteneur remis à sa valeur naturelle, ou `"none"`                                                                                                                                                                                                                                                           | `branding.ts` → `show`, `hide`               |
| BR-09 | Changement de texte à chaud       | `GeoLeaf.Branding.setText("…")`                            | Le contenu de `.gl-branding__content` est remplacé (inerte si rien n'est monté)                                                                                                                                                                                                                                                 | `branding.ts` → `setText`                    |
| BR-10 | Montage idempotent                | Plusieurs appels au montage                                | Un seul contrôle ; les appels suivants sont inertes ; l'appel public `GeoLeaf.Branding.init()` répété **remplace** la surimpression (démontage avant remontage, 3.20.6) au lieu d'en empiler une                                                                                                                                | `lifecycle.ts` → drapeau `_started`          |
| BR-11 | Démontage complet                 | `BrandingModule.destroy()` ou `BrandingLifecycle._reset()` | Contrôle retiré, écouteurs de propagation détachés, `_controlHandle` et `_container` remis à `null` — `_map` et `_options` survivent au démontage (le contrôle est un singleton de module) ; le retrait du DOM tient à l'adaptateur (`onRemove` détache l'élément, 3.20.6 — jusqu'en 3.20.5 la surimpression restait à l'écran) | `branding.ts` → `destroy`                    |
| BR-12 | Aucune exception ne remonte       | Carte absente, DOM indisponible                            | Le message part dans `Log.error`, la méthode rend la main — `init`, `_createControl` et `destroy` sont enveloppés d'un `try/catch` ; `show`, `hide` et `setText` ne le sont pas, elles se gardent par un test de nullité sur `_container`                                                                                       | `branding.ts`                                |
| BR-13 | Déclaration introspectable        | —                                                          | `getAllCapabilities()` la liste, `getCapabilitySchema("branding")` rend son schéma sans `loader`                                                                                                                                                                                                                                | `branding-capability.ts`                     |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/branding/` (déclaration,
contrôle, cycle de vie).

---

## Configuration

Bloc `modules.branding` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre  | Type      | Défaut         | Où c'est lu                                                                                                |
| ---------- | --------- | -------------- | ---------------------------------------------------------------------------------------------------------- |
| `enabled`  | `boolean` | `false`        | `constants.ts` → `brandingConfigDefaults()` ; **le gate de déclaration** décide l'enregistrement du module |
| `text`     | `string`  | —              | `branding.ts` → `init`. **Aucun défaut de configuration** : le défaut vient de l'i18n, voir ci-dessous     |
| `position` | `string`  | `"bottomleft"` | `constants.ts` → `DEFAULT_BRANDING_POSITION`, appliqué par `_createControl`                                |

### Les trois copies du défaut, et le fichier qui les a réunies

`constants.ts` n'existe pas pour ranger : il **répare une divergence mesurée**. La position
par défaut vivait en littéral nu à **trois endroits que rien ne tenait ensemble** — le schéma
d'introspection l'annonçait, le lecteur de configuration ne la matérialisait pas, et la valeur
réellement appliquée venait d'une troisième copie dans le contrôle. Un auteur de profil qui lisait
`getCapabilitySchema("branding")` se voyait promettre un défaut qu'aucun accesseur ne rendait.

Depuis, la déclaration (valeur **annoncée**), le lecteur (valeur **appliquée**) et la graine
`_options` du contrôle importent **la même fabrique**, `brandingConfigDefaults()` — les trois sont
égales _par construction_. Le gardien code↔code de cette égalité est
`__tests__/capabilities/config-schema-defaults.test.ts`, dont l'en-tête cite justement branding
comme l'instance qui l'a motivé.

C'est une fabrique, pas une constante partagée : aucun appelant ne peut muter les défauts du
suivant.

### Pourquoi `text` n'a pas de défaut de configuration

Ni le `configSchema` ni `brandingConfigDefaults()` ne déclarent de **défaut** pour `text` —
délibérément. ⚠️ Cette phrase a écrit « ne déclarent `text` » jusqu'au 19/08/2026, et c'était faux
de la première moitié : le `configSchema` déclare bien le **champ** `text` (`type: "string"`,
description), il ne lui donne simplement pas de `default`, là où `enabled` et `position` en ont
un. La nuance n'est pas cosmétique — un champ absent du schéma et un champ sans défaut ne se
comportent pas pareil : le premier n'est reconnu par rien, le second est reconnu et laissé vide.
Le texte
affiché en l'absence de configuration vient de l'**i18n** (`ui.branding.default_text`), pas de la
configuration : le mettre dans les défauts figerait une langue.

⚠️ **Le défaut se résout à `init()`, jamais à l'import.** Jusqu'à la 3.10.0, il était une graine
de `_options` évaluée à l'import du module. Or à l'import, la configuration est vide : le texte
restait figé en français, quels que soient le `ui.language` et les `labels` du profil. Et cette
résolution, la première de la page, écrivait `<html lang>` avant qu'un hôte ait pu l'interdire.
`init()` le résout désormais après la fusion des options de l'appelant et de `cfg.text`, et
seulement si aucun des deux n'a fourni de texte. Garde : `__tests__/i18n/labels-resolved-at-init.test.ts`.
Un changement de langue après le montage ne réécrit toujours pas le texte : la bascule de langue
recharge la page.

### Gate d'activation

Un seul étage, contrairement à [`theme-toggle`](theme-toggle.md) : `gate: { configPath: "modules.branding.enabled" }`,
**sans** `enableWhenAbsent` — donc opt-in franc, absent ⇒ désactivé. C'est possible parce que
branding est **app-global** (bloc porté par le `profiles/geoleaf.config.json` de base) : tous les profils
le reçoivent. Le gate est évalué au démarrage du module, sur la configuration fusionnée. Le cycle de vie ne re-teste
donc pas `enabled` — il ne tourne que si la capacité est activée. Un profil peut compléter le bloc
sans le répéter : depuis 3.20.6 son `modules.branding` se fusionne clé par clé avec celui de
l'application (jusqu'en 3.20.5 il le remplaçait, et `{ position }` seul éteignait la capacité).

Migré de l'ancienne clé racine app-globale `branding`.

⚠️ **Mais l'opt-in n'est pas qu'une commodité de gate : c'est une exception NOMMÉE à la doctrine
d'activation.** Celle-ci pose qu'une capacité d'**interface** — qui présente une donnée déjà là,
contrôles, panneaux, symboles, état d'URL — est active par défaut, et qu'une capacité qui
**consomme** une ressource que le profil n'a pas déjà payée (réseau propre, stockage, service
worker) est opt-in. La frontière est la RESSOURCE, pas le rendu. branding a la forme d'une
capacité d'interface et n'est pourtant pas active par défaut, parce qu'elle ne présente rien :
elle **ajoute** un contenu que le profil n'a pas demandé, et un défaut à `true` imprimerait du
texte sur toute carte jamais configurée. Le classement — et son motif — est gardé par
`__tests__/guards/capability-activation-doctrine.guard.test.ts`, qui rougit sur toute capacité
non classée : la prochaine arrivante repassera devant la règle sans que personne ait à y penser.

---

## Contrat exposé

### API publique

`GeoLeaf.Branding`, construit par `public-api.ts` → `buildPublicApi()`, dont l'unique appel vit
dans la façade ESM `src/api/geoleaf.branding.ts` (`export const Branding = buildPublicApi()`) ;
c'est **de cette façade** qu'`install.ts` importe l'objet pour le poser sur `gl` dans
`registerGlobals(gl)`, appelé par la boucle de préréglage `presets/apply-preset.ts`. L'arête va
donc `public-api.ts` → façade → installeur, jamais l'inverse.

Sa forme est **le contrôle runtime augmenté** (`Object.assign(Branding, { … })`), pas un objet
neuf — `BrandingPublicApi = BrandingControl & BrandingReadApi` :

| Membre            | Origine            | Rend / fait                                                                |
| ----------------- | ------------------ | -------------------------------------------------------------------------- |
| `init(map, opts)` | contrôle           | Monte la surimpression (appelé par le cycle de vie, pas par l'intégrateur) |
| `destroy()`       | contrôle           | Démonte et nettoie                                                         |
| `show()`          | contrôle           | Réaffiche le conteneur                                                     |
| `hide()`          | contrôle           | Masque le conteneur                                                        |
| `setText(text)`   | contrôle           | Remplace le texte affiché                                                  |
| `isEnabled()`     | helper de capacité | `true` quand `modules.branding.enabled === true`                           |
| `getConfig()`     | helper de capacité | Le bloc `modules.branding` fusionné sur les défauts                        |

C'est la différence de forme avec `theme-toggle`, dont l'API publique est un objet neuf en lecture
seule : branding **a** un état à piloter (un conteneur monté), et l'expose.

Typage publié : `src/global.d.ts`, section des capacités (`Branding?:` → `BrandingPublicApi`). Ne
pas citer de numéro de ligne pour ce fichier — il est réécrit au fil du typage du namespace.

### Événements

**Aucun.** La capacité n'émet ni n'écoute d'événement du bus : son état ne dépend que de sa
configuration et des appels impératifs de son API publique.

---

## Décisions de conception

| Décision                                                              | Pourquoi                                                                                                                                                                                    | Alternative écartée                                                                                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Une fabrique de défauts partagée** (`constants.ts`)                 | Trois copies indépendantes du même littéral avaient déjà divergé : annoncé ≠ matérialisé ≠ appliqué. Les faire importer la même fabrique rend l'égalité structurelle, pas surveillée        | Trois littéraux plus un test qui les compare — le test aurait dit _qu'elles_ divergent, pas empêché la divergence                     |
| **La capacité tire sa propre feuille de style**, depuis `install.ts`  | `install.ts` est le seul module qu'un consommateur doit importer pour embarquer la capacité : y accrocher la CSS la fait entrer dans le graphe **avec** le code, et se tree-shaker avec lui | Une CSS globale listant toutes les capacités — c'est le régime d'avant le S6, celui qui rendait les capacités indétachables du bundle |
| **Gate à un seul étage**, sans `enableWhenAbsent`                     | branding est app-global : son bloc est dans la configuration de base, et le gate, évalué à l'`init()` du module sur la configuration fusionnée, suffit à décider                            | Un gate tardif comme celui de `theme-toggle` — inutile ici, et il ferait croire à un opt-in tardif qui n'existe pas                   |
| **Texte par défaut pris dans l'i18n**, pas dans les défauts           | Un défaut de configuration est une valeur unique ; un libellé affiché doit suivre la langue                                                                                                 | `text: "Powered by …"` dans `brandingConfigDefaults()` — aurait figé l'anglais pour tout le monde                                     |
| **`textContent` sur les deux chemins d'écriture**                     | Le texte vient d'un profil, donc d'une source que le core ne contrôle pas. `textContent` rend l'injection impossible par construction, sans dépendre d'un assainissement correct            | `innerHTML` + assainissement — un chemin de plus à ne jamais oublier                                                                  |
| **La boîte « branding non configuré » supprimée**                     | Elle transformait une absence de configuration en avertissement visible pour l'utilisateur final, alors que la capacité est opt-in : ne rien configurer est un choix valide                 | La conserver                                                                                                                          |
| **`init`, `_createControl` et `destroy` enveloppés d'un `try/catch`** | Une surimpression décorative ne doit jamais empêcher la carte de fonctionner. L'échec part dans `Log.error` et la carte vit                                                                 | Laisser remonter — un DOM indisponible aurait fait échouer le boot pour un ornement                                                   |
| Pas de `loader`                                                       | Inline, chargée avec le bundle UI ; le gate de configuration décide                                                                                                                         | Un `import()` paresseux                                                                                                               |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `BrandingModule` : `id = "branding"`, `dependencies = ["geojson"]` — monte après la
carte et les couches. Sa position dans `presets/manifest.full.ts` n'est pas libre : l'ordre
d'enregistrement est observable par introspection et sert de départage au tri topologique. Sa
**présence** dans ce manifeste, elle, est gatée dans les deux sens par
`__tests__/guards/manifest-full-completeness.guard.test.ts`, qui compare `FULL.capabilities` aux
répertoires de `src/capabilities/` portant un `install.ts` : pas de capacité orpheline, pas
d'installeur fantôme. Le défaut qu'il ferme n'est pas cosmétique — une capacité absente du
manifeste ne serait **pas embarquée dans le bundle livré, en silence**, et aucun test de capacité
ne rougirait pour une capacité qui n'est jamais installée.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

Un seul accès kernel : `kernel/config/config-primitives.js`, **exception nommée par la règle**
elle-même (avec les hubs de types et les seams). Tout le reste passe par `utils/` :
`utils/log`, `utils/i18n`, `utils/general/dom-helpers` (`domCreate`),
`utils/controls/propagation-blocker` (`blockMapPropagation`).

### Contrats

`contracts/map-adapter.contract.js` — `GeoLeafControl`, `IMapAdapter`. La capacité ne consomme du
contrat que ce dont elle a besoin, via un type local **structurel** : `types.ts` → `BrandingMapLike`
(une seule méthode, `addControl`). `module.ts` transtype l'adaptateur reçu vers ce type au point de
passage. La capacité ne touche jamais MapLibre directement — une règle ESLint interdit à
`capabilities/**` d'importer `adapters/maplibre/*`.

Quatre autres contrats sont consommés, tous en **type seul** — donc effacés à la compilation, sans
aucune arête d'exécution : `contracts/core-module.contract.ts` → `ILifecycleModule`, que
`BrandingModule` **implémente** (jamais l'union `ICoreModule`, qu'une classe ne peut pas
implémenter — le contrat porte l'avertissement sur place) ; `contracts/config.contract.ts` →
`IGeoLeafConfig`, le second paramètre d'`init()`, que ce module reçoit et n'utilise pas (`_config`,
sa configuration venant de `getBrandingConfig()`) ; `contracts/capability.contract.js` →
`ICapabilityDeclaration` pour la déclaration ; `contracts/preset.contract.js` →
`CapabilityInstaller` pour l'installeur.

**Aucun seam**, et **aucune référence à un plugin** (règle `no-plugin-in-core`, vérifiée par
`scripts/verify-core-standalone.cjs`).

### ⚠️ Le conteneur partagé — le vrai point d'attention

`css/branding.css` **possède la mise en page de `.maplibregl-ctrl-bottom-left`**, un conteneur
qu'elle partage avec `legend`, `scale` et `coordinates`. Toute déclaration ajoutée là les affecte.
L'en-tête du fichier porte cet avertissement et **le mesure** : le nombre de `!important` y est
passé de 34 à 2, après vérification qu'aucune autre capacité ne déclare sur ce conteneur, et
que les contrôles GeoLeaf sont ajoutés sans enveloppe — donc sans la classe `.maplibregl-ctrl` sur
laquelle MapLibre déclare. **Ne pas rouvrir cette réduction sans refaire la mesure.**

Dans l'interface, la surimpression quitte ce conteneur : la barre d'état l'adopte
(`kernel/ui/shell/status-bar.ts`), ainsi que l'échelle, les coordonnées et les crédits du moteur, et
leur donne sa présentation. La mise en page du coin ne sert que sur une page sans l'interface.

La feuille est portée par la couche `@layer gl.capabilities` ; les variables de thème viennent de
`css/geoleaf-theme.css`, chargée plus tôt dans la cascade de `packages/core/src/css/geoleaf-main.css` — la feuille ne les
réimporte pas.
