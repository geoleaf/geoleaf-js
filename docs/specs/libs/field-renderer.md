---
type: spec-lib
title: field-renderer — les composants de champ, la modale et le pont de formulaire
lib_id: field-renderer
package: "@geoleaf/field-renderer"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 386dcc701
date: 2 janvier 2027
---

# field-renderer — les composants de champ, la modale et le pont de formulaire

**Type :** bibliothèque partagée · **Paquet :** `@geoleaf/field-renderer` ·
**Code :** `packages/libs/field-renderer/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (d36a47408).** Version 1.7.0 : le champ de galerie garde une entrée en objet et affiche son crédit. Relu : la galerie. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : `src/hosted.ts` porte la surface sans les langues, et `src/index.ts` y ajoute les six ; `formLangs` est exporté (§Surface publique). Les couleurs des feuilles suivent les variables de la palette. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (b2c46b8ef, 6dc5cc1a4).** `02ff9f39f` : l'envoi par défaut d'une image refuse une adresse hors des origines que l'hôte admet (`Sync.isWriteOriginAllowed`, core ≥ 3.33.0) et rejette sans rien envoyer ; la stratégie de l'hôte juge elle-même la sienne. Relu et inchangé : le reste. `6dc5cc1a4` : découpage de fonctions internes, aucun comportement décrit ici ne change.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Ce n'est NI une capacité, NI un plugin — et aucune gate ne lit sa PROSE.** Les deux gardes
> du §2.4 de la refonte visent `specs/capacites/` (table de configuration ↔ `configSchema`) et
> `specs/plugins/` (manifeste ↔ `entry.ts`). Une bibliothèque n'a ni l'un ni l'autre.
>
> ⚠️ **Cette ligne a dit « aucune gate documentaire ne lit cette fiche », et c'était trop large.**
> Deux gates STRUCTURELLES la lisent, et l'ignorer fait croire que toucher son en-tête est gratuit :
>
> - **SPECS-FRESH** (`npm run check:specs-fresh:list`) lit son frontmatter `verifie_contre:` et son
>   `**Code :**`, puis compte les commits ayant touché le sujet depuis. Elle refuse toute
>   péremption NEUVE, et exige que `scripts/.baselines/specs-verified-against.json` rétrécisse dès
>   qu'une fiche gelée redevient fraîche (VC-05).
> - **SPECS-PATHS** (`npm run check:specs-paths`) gèle les chemins que la fiche cite —
>   `scripts/audit-specs-paths.baseline.json` en porte une entrée pour elle.
>
> Ni l'une ni l'autre ne dit quoi que ce soit de la VÉRACITÉ d'une phrase : **elle repose
> entièrement sur la relecture**, c'est la règle documentaire du dépôt.

---

## Périmètre

### Ce que la bibliothèque fait

Elle fournit de quoi **construire un formulaire depuis une déclaration** : un catalogue de composants
de champ enregistrés dans un registre, un pont qui les instancie depuis un schéma et gère valeurs,
validation et erreurs, une **modale responsive** avec piège de focus, et des utilitaires de
sécurité DOM.

### Ce qu'elle ne fait pas

- **Elle n'est pas un plugin.** Aucun `entry.ts`, aucun `register()`, aucun montage de namespace
  `GeoLeaf.*`. Son point d'entrée est un `index.ts` d'exports purs, et sa sortie de construction est
  un paquet **importable**, pas un greffon auto-chargé. Elle est explicitement **hors du contrat de
  plugin**.
- **Elle ne connaît pas GeoLeaf.** Aucune dépendance vers le core, ni vers MapLibre, ni vers aucun
  cadre applicatif. Une seule concession : un utilitaire lit `GeoLeaf.I18n` **s'il existe**, puis
  son **catalogue de libellés intégré** (5.1c, **D6**), puis la clé. ⚠️ Jusqu'au 05/08 il retombait
  directement sur la clé, alors qu'il utilisait **43 clés qu'il ne déclarait nulle part**.
- **Elle n'est pas consommée par le core** — et elle n'a plus de piège de focus à lui prêter.
  `src/ui/focus-trap.ts` et `src/ui/confirm-dialog.ts` ont été **supprimés d'ici** le 06/08/2026 et
  vivent dans `@geoleaf/host-runtime`. Le core garde le sien
  (`packages/core/src/utils/controls/focus-trap.ts`), et le motif de la duplication — quatre
  différences de comportement (propriétaire du listener, ensemble focusable, filtre de visibilité,
  conteneur vide) qu'une fusion devrait arbitrer plutôt qu'absorber — est désormais écrit dans
  `packages/libs/host-runtime/src/ui/focus-trap.ts`.
- **Elle ne valide pas de manière asynchrone.** Les validateurs sont **purs et synchrones**.

---

## Surface publique

Exportée par `src/index.ts` : `hosted.ts`, plus les six langues embarquées. C'est la seule frontière : ce qui n'y est pas n'est pas public.

⚠️ **La compression d'images (5.1-d) n'ajoute AUCUN export.** `types/image-compress.ts` est
**interne**, comme `types/field-media.ts` dont il dépend : ses consommateurs sont les composants
`image` et `gallery`, eux publics. Ce qui change sur la surface publiée est donc le
**comportement** de ces deux composants, pas la liste des exports — et c'est ce qui rend le
changement additif au sens de **D5**. Le détail du changement de sens de `maxSizeMb` est au
§Décisions ci-dessous.

✅ **Un seul export neuf : `setImageUploadStrategy`** (**D7**). C'est le point d'injection qui
permet à un hôte de changer le **transport** — par exemple pour retomber sur un stockage hors
ligne — **sans cloner le composant**. Il remplace le patron de surcharge que `addpoi` utilisait,
et qui coûtait **229 lignes pour changer 4 appels**. ⚠️ **Un seul stratège à la fois** : deux
hôtes qui en poseraient un chacun se donneraient un résultat dépendant de l'ordre de chargement.

| Groupe               | Contenu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Contrats** (types) | `FieldConfig` · `RenderCtx` · `MapLayerHint` · `ComponentDefinition`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Registre**         | `ComponentRegistry` · `registerBuiltinComponents()` · `builtinComponentIds()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Composants**       | **24**, du `text` au `gallery` — voir ci-dessous                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Validateurs**      | Un espace `validators`, rendant chacun une chaîne d'erreur **ou `null`**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Modale**           | `createResponsiveModal(...)` + ses types, dont `ModalFormState`. Depuis la 1.6.0 : `getState()` lit le formulaire ouvert (couche cible, copie des valeurs, modifié ou non ; `null` fermé), et l'option d'ouverture `restore` (`{ layerId, values }`) rouvre sur une saisie interrompue — la couche est demandée à l'emplacement d'en-tête par son `setValue` facultatif, et les valeurs retrouvées comptent comme saisies                                                                                                                                                                                                                                                                                                             |
| **⚠️ Retirés**       | `createFocusTrap` et `confirmDialog` ne sont **plus exportés** — déplacés dans `@geoleaf/host-runtime` le 06/08/2026, **sans ré-export de compatibilité** ; la rupture est assumée et motivée dans `src/hosted.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Pont**             | `createFieldRendererBridge(schema, values, ctx)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Téléversement**    | `setImageUploadStrategy(fn \| null)` · `setImagePreviewResolver(fn \| null)` + les types `ImageUploadStrategy`, `ImagePreviewResolver` — 5.1-d, puis le passage par jeton du 04/09/2026                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Listes de choix**  | `setOptionsResolver(fn \| null)` + les types `OptionsResolver`, `DropdownOption` — 1.3.0 : l'hôte répond au `fetchOptions` d'un menu déroulant avant le réseau                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Libellés**         | Catalogue **interne** `src/lang/` — les clés `form.*`, dans six locales (5.1c, **D6**), embarquées par l'entrée publiée ; `hosted.ts`, que prennent `editor` et `studio`, les laisse en un fichier par langue (`formLangs`, 1.6.1) ; le compte se lit dans le fichier. Seul `formLangs` est exporté ; les libellés se lisent par `_getLabel`. La langue est celle de l'hôte, `GeoLeaf.I18n.getActiveLang()`, lue au même endroit par les libellés et par la modale (`_activeLang`, 1.4.7 : la modale lisait un `I18n.lang` absent, et horaires et avis sortaient en français dans toute langue). Le bouton d'ajout d'une liste lit `form.list.add` quand le champ ne déclare pas `addLabel` (1.4.6 ; « + Add » en dur jusqu'en 1.4.5) |
| **Aides DOM**        | `_el(tag, className?)` · `_getLabel(key)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Sécurité**         | `escapeHtml(...)` · `validateUrl(...)` · `safeUrl(...)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

⚠️ **Deux aides publiques portent un préfixe `_`** — `_el` et `_getLabel`. Le préfixe est la
convention du dépôt pour « interne », et elles sont pourtant exportées **et** consommées hors de
la bibliothèque, par `editor`. Même contradiction convention / surface que `_getExporter` de
[`print`](../plugins/CDC_print.md), relevée au registre du
registre.

`_el` et `applyCssText` n'ont plus de corps à eux : ce sont des enveloppes locales de `createEl`
et `applyStyleText` de [`@geoleaf/host-runtime`](host-runtime.md), que la bibliothèque embarque
déjà. Les signatures restent écrites ici — un ré-export nommerait un paquet privé dans les
déclarations publiées. La paire que `verify-seam-drift.cjs` tenait égale est partie avec les copies.

⚠️ **Ce qui est délibérément NON exporté** : l'application de texte CSS, et la **classe**
d'implémentation du registre — seule l'instance singleton l'est. Un consommateur ne peut donc pas
construire un second registre, ce qui est le point : voir §Décisions.

✅ **Un export neuf en 1.3.0 : `setOptionsResolver`**. Un menu déroulant qui charge
ses choix par URL (`fetchOptions`) les refaisait venir du réseau à chaque rendu, sans copie que
l'appareil garde : hors réseau, il n'offrait que son invite, et la valeur enregistrée ne
correspondait à aucune option, donc disparaissait. La bibliothèque ne peut pas garder une liste —
c'est **D5** : persister tirerait un moteur de stockage dans un moteur de rendu. Elle demande donc
à l'hôte **d'abord** ; l'hôte qui n'a rien répond `null`, et le composant va chercher comme avant.
Dans le dépôt, l'hôte est `editor`, qui branche le cœur (`GeoLeaf.Storage.resolveOptions`). Trois
changements de COMPORTEMENT accompagnent l'export, tous additifs : la valeur que l'entité porte
reste offerte et sélectionnée quelle que soit la liste reçue ; une liste statique déclarée à côté
de `fetchOptions` sert de repli quand la liste ne se charge pas, sans message d'erreur ; et un champ
en lecture seule le reste après un échec (le chemin d'échec gardait le `<select>` de
chargement et le réactivait ; tout résultat reconstruit désormais le `<select>`, qui honore
`ctx.readOnly`). ⚠️ Le `fetch` de repli reste dans `formRender`, sous sa clé de la baseline
`naked-fetch`.

✅ **Un export neuf le 04/09/2026 : `setImagePreviewResolver`** — la contrepartie de la stratégie de
téléversement. Un hôte qui répond à un envoi par un **jeton opaque**, parce que le fichier n'est
encore que local, doit aussi savoir le peindre : lui seul peut lire son propre magasin. Sans ce
second seam, le premier oblige l'hôte à rendre une valeur affichable — c'est-à-dire une data-URL,
c'est-à-dire la photo entière dans l'attribut de l'entité.

⚠️ **La signature de `ImageUploadStrategy` s'est élargie le même jour**, et les deux ajouts portent chacun un
défaut réparé : `endpoint` devient `string | null` — quatre couches livrées déclarent un champ image
**sans** `uploadEndpoint`, cas que la bibliothèque traitait par une URL d'objet écrite dans
l'attribut, morte au rechargement du document — et `fieldPath` est passé pour que l'hôte puisse
rattacher le fichier gardé au champ qui le porte.

✅ **Le 03/10/2026, la galerie a pris le même chemin, et l'aperçu d'un jeton s'affiche enfin**
(1.4.2). Trois défauts, lus rouges dans un navigateur avant d'être corrigés
(`e2e/74-gallery-photo-token.spec.ts`, `e2e/39-editor-photo-token.spec.ts`) :

- le composant `gallery` appelait l'envoi **sans** `fieldPath` : l'hôte gardait le fichier sans
  savoir à quel champ rendre son URL. Il le passe désormais, comme `image` ;
- **sans** `uploadEndpoint`, il écrivait lui-même une URL d'objet dans la liste, sans consulter la
  stratégie de l'hôte — le défaut que `image` avait fermé pour lui seul le 04/09. Les deux
  composants passent maintenant par le même appel, qui remet `null` à la stratégie ; sans hôte, le
  repli reste l'URL d'objet ;
- **l'URL d'objet que rend `ImagePreviewResolver` était refusée par le contrôle de protocole**, qui
  n'admet que `http:`, `https:` et les `data:` d'image : l'aperçu d'une capture gardée sous jeton
  était une `<img>` au `src` vide, pour `image` comme pour `gallery` — le second seam n'avait jamais
  affiché une photo. Une URL `blob:` **rendue par le résolveur** est désormais admise, et elle
  seule : toute autre réponse du résolveur, et une valeur `blob:` lue des données, restent
  contrôlées comme avant.

⚠️ L'ajout d'une image à une galerie est donc **asynchrone** dans tous les cas, endpoint ou non.

### Les 24 composants

Texte court et long, nombre, date, prix, mesure, badge, liste, étiquettes, tableau, adresse
électronique, téléphone, lien, adresse web, couleur, case à cocher, bouton radio, liste déroulante,
note, avis, horaires, coordonnées, image, galerie.

**`color` (1.5.0).** La valeur est la chaîne que le profil écrit — `#rgb`, `#rrggbb`, `#rrggbbaa`,
`rgb()`/`rgba()`, `hsl()`/`hsla()` ou un nom de couleur — et le champ texte la garde telle quelle :
une transparence ou un nom n'est jamais réécrit. Un sélecteur natif à côté suit toute valeur
hexadécimale et écrit `#rrggbb` quand on s'en sert ; il passe par le champ texte, si bien qu'un seul
`onChange` rapporte chaque changement. Le validateur refuse toute autre forme
(`form.error.color`), et donc toute valeur qui porterait autre chose qu'une couleur. Second
consommateur de la lib : le studio, dont les formulaires de paramètres l'utilisent pour toute clé de
couleur ; `editor` l'embarque aussi (1.7.0), et un champ de couche déclaré `type: "color"` y quitte le
repli sur `text`.

`registerBuiltinComponents()` les enregistre **tous**, et l'appel est **idempotent**.

---

## Le registre est un singleton de module — et c'est structurant

`ComponentRegistry` est **une instance unique par graphe de modules**. Trois conséquences, dont une
a déjà coûté un défaut :

1. **Deux plugins qui appellent `registerBuiltinComponents()` ne se gênent pas** — l'appel est
   idempotent.
2. **Un plugin qui n'enregistre qu'une partie du catalogue ne se limite pas lui-même** : il fait
   dépendre le reste de la présence d'un autre plugin. C'est précisément ce qui est arrivé —
   `addpoi` (fusionné dans [`editor`](../plugins/CDC_editor.md)) n'enregistrait que dix composants, et les treize autres ne
   se résolvaient **que si `editor` était aussi chargé**, retombant silencieusement sur du texte
   sinon.
3. **Une surcharge doit porter son propre identifiant.** Le composant d'image d'`addpoi` en a un, et
   n'a donc **jamais** masqué le composant intégré.

---

## Le formulaire DIT ce qu'il refuse (04/09/2026)

`validate()` calculait la carte d'erreurs et **ne la peignait jamais** ; `getErrors()` n'avait
**aucun appelant de production** ; et la modale répondait à un formulaire invalide par un `return`
sec — pas de message, pas de focus déplacé, pas d'état occupé : le clic sur « Enregistrer » ne
produisait **strictement rien**, ce qui se lit comme une interface qui ne répond pas.

Presque tout était déjà là, et c'est ce qui rend le correctif court : un emplacement d'erreur caché
par champ, son CSS, le message déjà résolu en langue, la carte `id → élément`. Seul le câblage
manquait — le TSDoc de `_errorSlot()` promettait d'ailleurs, en toutes lettres, une révélation
« par le composant **ou le pont** ».

- `validate()` **peint**, et c'est ce qui donne enfin un rôle à `getErrors()`. La case à cocher
  seule n'avait pas d'emplacement d'erreur : obligatoire, elle refusait le formulaire sans rien dire
  (1.4.7).
- **Une seule voie de peinture, aucun changement par composant** : treize composants écrivent leur
  emplacement à la main plutôt que d'appeler `_errorSlot()`, mais tous utilisent la même classe dans
  le même conteneur. Câbler par composant, c'était dix-sept endroits et dix-sept occasions d'en
  oublier un.
- `aria-invalid` et un `aria-describedby` qui **résout** — un pointeur vers un identifiant inexistant
  est pire que rien : le lecteur d'écran n'annonce rien et aucun outil ne dit pourquoi.
- La modale amène l'utilisateur **au** message : un champ peint hors de l'écran reste un refus muet.

⚠️ **La carte d'erreurs est une `Map`, pas un objet.** L'effacement à la saisie est déclenché par un
attribut `data-` lu dans le DOM, donc `errors[id] = null` écrit par une clé que le code ne choisit
pas — et `__proto__` y re-parente l'objet au lieu d'y ranger quoi que ce soit. La gate
`check-dynamic-key-writes` a mordu exactement là. `getErrors()` rend toujours un enregistrement
simple, construit par `Object.fromEntries`, qui définit des propriétés **propres**.

⚠️ **`isDirty()` comparait au mauvais témoin.** Le pont est construit sur
`{...initialValues, ...computeValues(schema)}` et la comparaison se faisait contre `initialValues`
**seul** : tout schéma portant un champ `computed` se déclarait sale à l'instant de son ouverture,
donc fermer un formulaire jamais touché demandait « supprimer la saisie ? ». Une confirmation qui se
déclenche quand rien n'est en jeu est une confirmation qu'on apprend à écarter — elle cesse de
protéger le cas pour lequel elle existe.

## Le formulaire au doigt et au clavier (12/09/2026)

Trois défauts, un seul geste : remplir une fiche sur un téléphone.

- **Le clavier recouvrait Annuler et Enregistrer.** Un navigateur mobile ne rétrécit pas la fenêtre
  de mise en page quand son clavier s'ouvre : il rétrécit le **visual viewport**. Le tiroir, ancré en
  bas d'un overlay `position: fixed; inset: 0`, restait dessous. `ui/visual-viewport.ts`
  (`followVisualViewport`) épingle l'overlay au visual viewport par quatre variables
  (`--gl-form-viewport-{top,left,width,height}`) : le tiroir y passe en `absolute` et se pose sur le
  clavier, la boîte centrée reste au milieu de ce que l'utilisateur voit, et le champ focalisé est
  ramené dans le corps par `scrollTop` — jamais `scrollIntoView`, qui ferait défiler le document
  sous la modale sur iOS. Branché dans `build()`, libéré dans `teardown()`, la sortie unique ; sans
  `visualViewport`, rien n'est suivi et `inset: 0` demeure.
- **Les champs à 14 px faisaient zoomer WebKit au focus, et les cibles tenaient sous 44 px.** Le bloc
  tactile vit dans **un seul fichier**, `css/form-touch.css`, importé en dernier, sous
  `@media (pointer: coarse)` — un critère d'entrée, pas de largeur : une tablette montre la boîte
  centrée et a un doigt. 16 px sur tout contrôle de saisie, `min-width`/`min-height` de 44 px sur
  toute cible ; une croix garde son glyphe, c'est sa boîte qui grandit.
- **Après le premier dialogue de confirmation, le tiroir lâchait le bas de l'écran.**
  `@geoleaf/host-runtime` adopte sa propre copie de `.gl-form-modal-panel` (`position: relative`) à
  l'ouverture de son premier dialogue, APRÈS la feuille de cette bibliothèque : à spécificité égale,
  la copie gagnait. La règle du tiroir double sa classe (0,2,0), et les tailles tactiles passent par
  des minimums, que le `height: 36px` de la copie ne peut pas défaire.

**Les règles de la coque et du dialogue n'ont plus qu'une source (04/10/2026).** Cette bibliothèque
portait une copie des dix-huit règles que `@geoleaf/host-runtime` livre avec ses dialogues —
l'overlay, le panneau, le pied, les boutons — « byte-equivalent », disait un commentaire que rien ne
vérifiait. Mesurées égales le jour du retrait, elles sont retirées d'ici : `ui/host-sheets.ts` adopte
les deux feuilles de `host-runtime`, et il est importé **avant** les feuilles du formulaire, pour que
celles-ci viennent après dans la cascade. Trois conséquences :

- **l'ordre d'adoption n'est pas une garantie**, et il ne l'a jamais été : chaque bundle embarque sa
  copie de `host-runtime` et adopte ses feuilles à son premier dialogue, donc parfois APRÈS celles du
  formulaire. Ce que le formulaire ajoute sur ces classes s'écrit à (0,2,0) — le tiroir, et depuis ce
  jour le bouton de fermeture, qui redevenait carré et changeait de couleur dès qu'un autre greffon
  ouvrait un dialogue (mesuré) ;
- **le bloc tactile des trois boutons du dialogue a suivi leurs règles** dans `confirm-dialog.lazy.css` :
  un dialogue ouvert sans le formulaire — `offline-ui` — gardait des boutons de 36 px sous le doigt ;
- **`css/form-touch.css` ne nomme plus ces trois boutons** ; il garde le bouton de fermeture et tout
  ce qui n'appartient qu'au formulaire.

Gardé par `modal-rules-single-source` (suite de gardes du core) : aucun sélecteur des deux feuilles
de `host-runtime` n'est récrit par une feuille de cette bibliothèque, `@media` compris, et l'adoption
reste le premier import à effet de bord de `ui/responsive-modal.ts`. ⚠️ Ce qu'elle ne juge pas — une
règle du formulaire qui ferait jeu ÉGAL sous un autre sélecteur — se lit dans `e2e/42` (T6).

**Preuves.** `src/__tests__/modal-viewport.test.ts` : suivi, libération sur chacune des sorties, champ
ramené — deux mutants vus rouges. `e2e/42-form-drawer-keyboard.touch.spec.ts` : occultation sous
clavier simulé, 16 px et 44 px sans chevauchement, ancrage après confirmation avec et sans
`visualViewport`, `dvh` des panneaux du core — rouge sur le code d'origine, et le cas sans
`visualViewport` rouge quand la classe du tiroir n'est plus doublée. Verte sous Chromium
(`chromium-touch`) et, depuis le 12/09/2026, sous WebKit (`webkit-touch`), où `(pointer: coarse)`
correspond bien : les tailles tactiles y sont mesurées, pas supposées.

## Le formulaire occupé ne se ferme pas sous son écriture (01/10/2026)

Pendant `onSave` ou `onDelete`, `setBusy` ne désactivait que Enregistrer, Annuler et Supprimer. La
croix, Échap (le piège de focus) et le clic sur le fond appelaient toujours `doClose(false)` — une
annulation : l'appelant retirait la forme en cours pendant que son écriture était en vol, et
l'enregistrement aboutissait sur une forme qui n'était plus à l'écran.

Un drapeau `busy`, écrit par `setFooterBusy` et remis à faux au `teardown`, fait refuser à `doClose`
toute fermeture NON forcée ; la croix est tenue avec les trois autres boutons. Une fermeture forcée
passe toujours : c'est la sortie de l'appelant, et celle du succès.

⚠️ **Ce que ça suppose** : que l'écriture se termine. Une promesse `onSave` qui ne se résout jamais
laisse la fiche sans issue — Annuler était déjà tenu dans cet état, la croix l'est désormais aussi.
L'appelant en est le garant.

**Tenus, plus désactivés (03/12/2026).** Les boutons du pied ne passent plus `disabled` : un bouton
focalisé qui le devient fait tomber le focus sur le `body`, et l'utilisateur qui venait de presser
« Enregistrer » retrouvait son clavier hors de la fenêtre. `setFooterBusy` marque **occupé** le
bouton qui travaille (`setBusy` de `@geoleaf/host-runtime` : `aria-busy` et `aria-disabled`) —
Enregistrer, ou Supprimer pendant `onDelete` — et **tient** les autres (`holdButton`) : ils gardent le
focus, se lisent indisponibles, et avalent un second appui.

**Preuve.** `src/__tests__/modal.test.ts` : croix, Échap, fond et `close()` pendant un `onSave` en
attente — vu rouge sur la croix encore active ; fermeture forcée ; croix rendue après un échec.

⚠️ **Échap n'est pas toujours la touche du formulaire (1.4.5).** Quand une fenêtre de l'hôte est
ouverte par-dessus et tient le focus, sa touche Échap est laissée à l'hôte : le formulaire reste
ouvert. La règle et sa limite vivent avec le piège de focus, dans la fiche
`docs/specs/libs/host-runtime.md`.

### Deux gestes au doigt rendus le même jour

- **Une photo ouverte depuis la fiche s'affichait DERRIÈRE elle.** La lightbox recevait un
  `z-index: 9999` en ligne (`types/field-media.ts`), qui l'emportait sur le `20000` de sa feuille ;
  le voile du formulaire était à `10000`. La valeur en ligne est celle de la feuille : depuis
  1.4.4, toutes deux lisent le niveau des fenêtres de l'échelle du core (`--gl-z-window`), et la
  photo, ajoutée au corps après le formulaire, passe devant lui à niveau égal.
- **Taper la zone des étiquettes ne donnait pas le focus à son champ.** La zone porte
  `cursor: text` sur toute sa boîte, mais seule la ligne de saisie prenait le focus : un `click`
  sur la zone ELLE-MÊME le donne désormais à la saisie (`types/tags.ts`) — une pastille garde son
  propre geste.

- **Réordonner une liste était impossible au doigt** (1.4.3). La poignée repose sur le glisser
  HTML5 (`types/list.ts`), qu'aucun navigateur mobile n'émet au toucher. Chaque ligne porte
  désormais deux boutons, monter et descendre — cibles de 44 px sous `pointer: coarse`, nommés
  pour un lecteur d'écran dans les six langues, désactivés au bout que la ligne ne peut pas
  franchir. La liste étant rebâtie à chaque déplacement, le focus est reposé sur la ligne
  déplacée : même bouton, ou l'autre quand elle a atteint un bout. Le glisser reste, pour la
  souris.

**Preuves.** `src/__tests__/shared-scaffolding.test.ts` (« opens at the window level, after the
form overlay in the body » ; sa forme d'avant 1.4.4 a été vue rouge à 9999 — jsdom ne calcule pas
la cascade : le test juge la valeur en ligne, qui est celle qui décide, et l'ordre dans le corps) et `src/__tests__/field-renderer.test.ts` (« a tap on the zone itself gives the focus
to its input », vu rouge).

## Le formulaire au clavier et au lecteur d'écran (05/12/2026)

Cinq composants ne se pilotaient qu'au pointeur, ou se lisaient mal :

- **Champ requis.** L'astérisque est du CSS : certains lecteurs disent « étoile », d'autres rien.
  `_wireRequired` (`field-renderer-bridge.ts`) ajoute au libellé le mot « obligatoire »
  (`form.label.required`), visuellement caché (`.gl-form-sr-only`), et pose `aria-required` sur
  un contrôle simple. Un groupe porte le mot par sa légende. L'astérisque garde un texte de
  remplacement vide (`content: " *" / ""`).
- **Notation.** C'était une rangée de boutons nommés « 3 stars » en toute langue, reconstruite à
  chaque clic et à chaque survol : le focus tombait sur `<body>` dès la première pression. Elle
  devient un groupe de vraies radios sous une légende (`buildStarRadios`, `types/rating.ts`) :
  une radio par cran (deux par étoile en demi-étoiles), nommée « 3 sur 5 » (`form.aria.stars`),
  repeinte EN PLACE. Les flèches sont celles du navigateur. Le formulaire d'avis (`reviews.ts`)
  prend les mêmes radios, et ses deux champs reçoivent un nom (le texte indicatif n'en est pas un).
  La note affichée en lecture (`buildStarDisplay`) est une image nommée par la même clé
  (`role="img"`, « 3,5 sur 5 », le nombre écrit dans la langue de la carte) : son nom était
  « 3.5/5 », sans un mot.
- **Galerie.** Le « + » était une `div` cliquable autour d'un champ caché par `display: none` :
  aucune photo ne s'ajoutait au clavier. C'est désormais un bouton. Chaque photo a ses boutons
  « avancer » et « reculer » ; le focus suit la photo, et le nom du bouton focalisé dit sa
  nouvelle place. Le glisser reste pour la souris. `createReorderableList` est écarté : il
  ordonne par identité stable, et une galerie peut porter deux fois la même URL. Le champ est un
  `fieldset` : l'erreur décrit le groupe, qui survit à la reconstruction de la grille.
  Une entrée est une adresse, un jeton, ou un objet `{ src, credit, page }` (1.7.0, type `GalleryEntry`) : l'objet est
  déplacé, gardé et rendu tel quel. Les crédits s'affichent sous la grille, chacun sous le numéro de sa photo, sans
  pouvoir être modifiés ; sans crédit, la liste est cachée.
- **Horaires.** Le `span` de libellé devient une légende. L'id `gl-hours-mon-closed`, partagé par
  tous les champs d'horaires d'une page, est préfixé par le champ. Les heures sont nommées dans la
  langue active (`form.aria.hoursOpen`, `hoursClose`) ; chaque case « Fermé » est nommée par son jour et son libellé (`aria-labelledby`), sept « Fermé » identiques hors de la grille sinon. « Copier sur tous les jours » remplaçait le
  champ entier, ce qui perdait le focus et le câblage d'erreur du pont : les lignes sont
  désormais mises à jour en place. Les noms des jours, « Fermé » et « Copier sur tous les jours »
  viennent du catalogue (`form.hours.day.<code>`, `form.hours.closed`, `form.hours.copyAll`) : le
  composant tenait sa propre table des six langues, qu'un profil ne pouvait pas surcharger.
- **Étiquettes.** La croix disait « Remove x » en anglais. Elle nomme l'étiquette dans la langue
  active (`form.aria.tagRemove`), et rend le focus au champ de saisie.

`_controlOf` traite un enveloppant qui EST un groupe (galerie, horaires) comme son propre
contrôle : `querySelector` ne cherche que dessous, et trouvait le champ de fichier caché.
Cibles du pointeur fin à 24 px (croix de galerie et d'étiquette, étoiles, déplacements) dans
`css/form-a11y.css`, chargé avant `css/form-touch.css`, qui garde 44 px au doigt.

Le titre de la fenêtre de formulaire (`.gl-form-modal__title`, `css/form-modal-base.css`) passe
à la ligne au lieu de finir en points de suspension : sur une fenêtre étroite (un téléphone, un
écran zoomé à 400 %), il disait « Créer une ent… » et rien ne donnait la suite.

**Preuves.** `src/__tests__/field-a11y.test.ts` : onze cas, tous rouges sur le code d'origine.
Rendu regardé sur la cellule `finale-full` (clair, sombre, téléphone), field-renderer servi sur
l'origine de la cellule. Poids : field-renderer passe de 22,4 à 24,0 Ko gz, editor de 55,6 à
57,2 Ko gz au boot (alerte à 54, échec à 61).

## Décisions de conception

| Décision                                                                        | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Alternative écartée                                                                                         |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Zéro dépendance d'exécution**                                                 | La bibliothèque est regroupée dans chaque paquet qui la consomme — deux aujourd'hui, `editor` et `studio` (§Dépendances). Une dépendance y serait payée autant de fois qu'elle a de consommateurs, ou dédupliquée par chance                                                                                                                                                                                                                                                                                                                                    | Un socle de composants tiers                                                                                |
| **DOM pur, aucun cadre applicatif**                                             | Imposer React ou Vue à un plugin cartographique aurait fixé un choix d'architecture pour tous les intégrateurs                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Un cadre applicatif                                                                                         |
| **Un registre singleton, et sa classe non exportée**                            | Deux registres, c'est deux catalogues qui divergent — et un composant introuvable selon l'ordre d'import. Ne pas publier la classe rend le cas impossible                                                                                                                                                                                                                                                                                                                                                                                                       | Exporter la classe                                                                                          |
| **Les validateurs sont purs et synchrones**                                     | Un validateur asynchrone impose une machine d'état à tout appelant. Le synchrone se compose sans cadre                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Des validateurs asynchrones                                                                                 |
| **Un validateur rend une chaîne ou `null`**                                     | Pas de booléen : la valeur de retour **est** le message. Un booléen aurait obligé à un second appel pour savoir quoi afficher                                                                                                                                                                                                                                                                                                                                                                                                                                   | `boolean`                                                                                                   |
| **Une seule modale, responsive, pas deux**                                      | Boîte centrée au-dessus d'un seuil, tiroir montant en dessous — deux composants auraient dupliqué le piège de focus et la gestion de l'état modifié                                                                                                                                                                                                                                                                                                                                                                                                             | Une modale de bureau + une mobile                                                                           |
| **L'i18n est une lecture opportuniste**                                         | La bibliothèque ne doit pas dépendre de GeoLeaf. Elle lit le namespace **s'il est là**, puis dans son catalogue embarqué, et ne rend la clé qu'à défaut des deux — donc elle fonctionne seule                                                                                                                                                                                                                                                                                                                                                                   | Une dépendance au core                                                                                      |
| **Le core ne la consomme pas**                                                  | Le core embarque son propre piège de focus. L'y faire dépendre aurait ajouté une arête du core vers `libs/` pour une seule fonction                                                                                                                                                                                                                                                                                                                                                                                                                             | Faire consommer la lib par le core                                                                          |
| **Hors du contrat de plugin, explicitement**                                    | Elle n'enregistre rien, ne monte rien, et n'est pas auto-chargée. L'y soumettre aurait exigé un `entry.ts` sans objet                                                                                                                                                                                                                                                                                                                                                                                                                                           | La traiter comme un plugin                                                                                  |
| **La compression est ici, le stockage hors ligne ne l'est pas** (**D5**, 5.1-d) | Compresser est **pur** — un fichier entre, un fichier sort, aucune dépendance neuve. Persister hors ligne tire IndexedDB et le kernel offline : une bibliothèque de rendu de champs qui saurait persister serait une inversion de dépendance                                                                                                                                                                                                                                                                                                                    | Absorber toute la chaîne image d'`addpoi`                                                                   |
| **`maxSizeMb` est la taille VISÉE, pas le plafond de refus** (5.1-d)            | Une photo de téléphone pèse 4 à 12 Mo ; le plafond par défaut de 5 Mo refusait donc la saisie la plus ordinaire, **sans recours**. Le refus porte désormais sur `maxSizeMb × PRECOMPRESSION_FACTOR`, et ce qui est entre les deux est compressé. ⚠️ **Le changement n'ôte rien** : tout fichier accepté avant l'est encore                                                                                                                                                                                                                                      | Garder le refus sec, et laisser l'intégrateur monter `maxSizeMb`                                            |
| **Une photo part sans ses métadonnées, et son type est LU**                     | `types/photo-bytes.ts` reconnaît JPEG, PNG, WebP et GIF à leurs premiers octets, et refuse tout autre fichier : le type annoncé par le navigateur vient de l'extension. Ce qui dessine l'image est nommé, le reste est retiré (position, date, appareil, certificats C2PA) **sans réencoder**. Un fichier coupé après le début de l'image est nettoyé quand même. Illisible, seul un JPEG passe par le canvas ; un PNG, un GIF ou un WebP part tel quel, et la console le dit. `keepMetadata: true` les garde, sauf si la photo est réduite, ce qui la réencode | Garder par défaut et documenter : personne ne lit l'option, et la position d'un domicile part avec la photo |
| **Une liste de choix distante est bornée**                                      | `fetchOptions` a trente secondes et 5 Mio ; au-delà, le repli déclaré sert, comme pour une panne. Une adresse de courriel de plus de 254 caractères est refusée sans être analysée                                                                                                                                                                                                                                                                                                                                                                              | Aucune limite : un serveur lent tenait le formulaire                                                        |
| **La garde canvas est SYNCHRONE**                                               | `addpoi` ne la posait qu'à l'intérieur d'`img.onload`, qui ne se déclenche jamais sans canvas : la promesse ne se réglait ni en succès ni en échec, et le téléversement restait **pendu sans message**. La vérifier avant toute E/S rend le cas exprimable                                                                                                                                                                                                                                                                                                      | Vérifier dans `onload`, comme la source                                                                     |
| **La liste d'un menu se demande d'abord à l'hôte** (1.3.0)                      | Garder une liste hors réseau exige un stockage — l'hôte l'a, la bibliothèque non (**D5**). Un seam d'injection, comme pour le téléversement, garde la bibliothèque sans dépendance et laisse l'hôte décider où et combien de temps une liste est gardée                                                                                                                                                                                                                                                                                                         | Un cache en mémoire dans le composant, perdu au rechargement                                                |
| **Pas de cascade entre menus** (1.4.0)                                          | Le pont filtrait les choix d'un menu par la valeur d'un autre (`dependsOn`, `optionsByCategory`). Son seul lecteur, l'adaptateur catégorie → sous-catégorie d'`addpoi`, est parti avec ce plugin ; aucun schéma de profil ne porte ces clés. Et elle visait un `<select>` déjà remplacé dès qu'une des deux listes se chargeait par URL, ne filtrait rien à l'ouverture, et affichait un choix sur une valeur vide sans `emptyLabel`. Retirée directement, comme `createFocusTrap`                                                                              | La corriger et la déclarer au schéma de couche                                                              |

---

## Dépendances et frontières

**Aucune dépendance de production. Aucune dépendance pair** — au manifeste. ⚠️ **Le paquet n'est
pourtant plus sans arête depuis le 06/08/2026** : `src/ui/responsive-modal.ts` importe
`createFocusTrap` et `confirmDialog` de `@geoleaf/host-runtime`, un workspace `private: true` qui
sera 404 sur npm pour toujours. L'arête est **de build, pas d'exécution** — `rollup.config.mjs`
déclare `external: []`, donc host-runtime est inliné dans `dist/` — et elle est déclarée en
`devDependencies` : c'est ce qui laisse le manifeste vide de `dependencies`. Rien de ce specifier
ne fuit dans les `.d.ts` publiés (`check-shipped-specifiers.cjs`, SHIP-SPEC-02, baseline à zéro),
mais ⚠️ `files[]` embarque aussi `src/`, et les sources livrées, elles, le nomment.
Le paquet est publié en **MIT** sur le
registre public, et `files[]` embarque `dist/`, `src/` sans ses tests, la licence et le fichier de présentation.

### Les consommateurs, et ce qu'ils prennent

⚠️ **Cette section a listé TROIS consommateurs — dont deux fois `editor`, séquelle du renommage
d'`addpoi`.** Le déplacement du piège de focus et du dialogue de confirmation vers
`@geoleaf/host-runtime` (06/08/2026) a retiré `offline-ui` de la liste : il ne déclare plus
`@geoleaf/field-renderer` du tout. La liste se mesure, elle ne se recopie pas —
`grep -rn '"@geoleaf/field-renderer"' packages/*/*/package.json`.

⚠️ **`editor` — puis `studio` — regroupent cette bibliothèque depuis ses SOURCES, pas depuis son
fichier bâti (04/10/2026).** Le fichier bâti embarque `host-runtime` ; pris tel quel par un paquet qui importe
aussi `host-runtime`, il en apportait un second exemplaire. Conséquences à connaître : le bundle de
l'éditeur ne contient plus les octets du `dist/` de la bibliothèque mais une transpilation de ses
sources, à la version du dépôt ; ses feuilles de style y sont injectées par le build de l'éditeur ;
et les **types** que l'éditeur voit restent ceux du `.d.ts` de la bibliothèque — rien ne change pour
un intégrateur qui consomme `field-renderer` seul.

| Consommateur                         | Ce qu'il importe                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`editor`](../plugins/CDC_editor.md) | Le catalogue (`registerBuiltinComponents`), la modale responsive (`createResponsiveModal`, ré-exportée sous `createEditorFormModal`), les points d'injection des listes d'options et des images (`setOptionsResolver`, `setImageUploadStrategy`, `setImagePreviewResolver`) et le type `FieldConfig`. Le dialogue de confirmation et le piège de focus lui viennent de `@geoleaf/host-runtime`. ⚠️ Hérité d'`addpoi`, fusionné ici                  |
| [`studio`](../plugins/CDC_studio.md) | Six composants enregistrés par leur nom — `text`, `number`, `checkbox`, `dropdown`, `tags`, `color` —, ceux que son descripteur de paramètres peut demander, plus `ComponentRegistry` et `_getLabel` pour le message d'un refus. **Pas** `registerBuiltinComponents()` : les dix-huit autres pèseraient sur son morceau sans jamais s'afficher, et un test tient la liste égale aux widgets du descripteur. Ni la modale, ni les points d'injection |

**`packages/core` n'en dépend PAS**, et ne doit pas commencer.

### Ce que la migration `formSchema` n'a PAS changé ici

✅ **Rien, structurellement — et c'est le résultat, pas un hasard.** La clé `formSchema` du profil
a été supprimée le 07/08/2026 au profit d'une projection de `attributes.fields[]`. Cette
bibliothèque n'a coûté que **deux commentaires** : `FieldConfig` disait « from the JSON profile
`formSchema` » et l'en-tête du pont disait « formSchema → ComponentRegistry ».

Le motif est structurant et vaut d'être écrit : **`FieldConfig` décrit ce qu'un composant REÇOIT,
jamais où le profil le range.** La traduction vit chez l'appelant — `editor`
(`packages/plugins/editor/src/modal/attributes-to-form.ts`) — qui aplatit le sac `options` du modèle attributaire sur le
descripteur, parce que c'est là que les composants le lisent (`fieldConfig.rows`,
`fieldConfig.maxItems`, `fieldConfig.uploadEndpoint`…). Déplacer cette traduction ici ferait entrer
le vocabulaire des profils dans une lib qui l'ignore, et lui ferait perdre exactement
l'indépendance qui a rendu cette migration bon marché.

⚠️ **Le pont adresse un `FieldConfig.id` POINTÉ comme un CHEMIN depuis le 07/08/2026, et c'est un
élargissement du contrat que cette fiche ne portait pas.** `readAt` / `writeAt`
(`field-renderer-bridge.ts`) descendent l'objet sur les trois sites du pont — lecture initiale,
écriture `onChange`, validation — en créant les niveaux manquants à l'écriture. Avant, ces sites
faisaient un accès PLAT : un `id` comme `attributes.short_desc`
cherchait une propriété littéralement nommée ainsi, donc un champ rangé sous un objet imbriqué
s'affichait correctement (le moteur de lecture, lui, sait descendre) et **ne pouvait pas être
saisi**. ⚠️ **La clé LITTÉRALE l'emporte**, et ce n'est pas une commodité : c'est ce qui rend le
changement purement ADDITIF sur un paquet publié — un consommateur qui range réellement sa valeur
sous la clé `"a.b"` continue de l'y trouver. Un niveau intermédiaire existant qui n'est pas un
objet est **remplacé**. Chaque niveau traversé est **copié** avant l'écriture (1.4.7) : les valeurs du
pont sont une copie de surface de celles de l'appelant, donc un niveau imbriqué était l'objet de
l'appelant — et celui de la graine à laquelle `isDirty()` compare. La saisie le mutait, et restait
invisible au contrôle de saisie non enregistrée.

⚠️ Le repli `?? ComponentRegistry.get("text")` du pont (`field-renderer-bridge.ts`) est **silencieux
par conception** : un `type` inconnu rend un champ texte sans avertir. C'est vivable parce que le
vocabulaire est gaté en amont (A10/A17 côté schéma, `ATTR-10`/`ATTR-11` côté parité) — et c'est
précisément ce repli qui a écarté, à 7.2, l'idée de dériver le widget de saisie par une table en
dur : une correspondance manquante n'aurait rien fait rougir.

⚠️ **Deux plugins du dépôt la consomment** — `editor` et `studio`. Tous les autres l'ignorent, `offline-ui`
compris depuis le 06/08/2026 : le déplacement du piège de focus et du dialogue de confirmation vers
`@geoleaf/host-runtime` lui a retiré sa seule raison d'en dépendre. ⚠️ **Cette ligne a nommé
`table`, `print` et `measure` comme « les trois qui ne saisissent pas de données », et en concluait
que la frontière d'usage recoupait la frontière fonctionnelle.** Elle ne la recoupe plus : la
frontière réelle est « qui rend un formulaire », ce que font ces deux-là. Les deux comptes se mesurent :

```bash
ls packages/plugins/ | wc -l
grep -rn '"@geoleaf/field-renderer"' packages/*/*/package.json
```

---

## Écarts au CDC source

Le CDC `CDC_field-renderer.md` (v1.7.0, 23/07/2026) a été **consommé** en écrivant cette fiche, puis
**supprimé** du dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

**C'est un CDC bien tenu** : il porte le renommage depuis son nom d'origine et le déplacement sous
`packages/libs/`. Son annexe B liste même ses affirmations techniques comme **vérifiées**.

| Énoncé du CDC                                                      | Ce que dit le code                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §Résumé — les variantes de déploiement citées                      | Les variantes livrables réellement produites sont `deploy-core` et `deploy-full` — `deploy-addpoi` a disparu avec la fusion d'`addpoi` dans `editor` (`scripts/build-deploy.cjs`, en-tête : « 5.5: 3 variants → 2 ») —, plus `deploy-coverage` (instrumentée) et `deploy-local` (bootstrap de poste, non livrable). Le contenu se constate : `ls deploy/` |
| §Statut contractuel — hors contrat de plugin, quatre critères      | ✅ **Vérifiés exacts** tous les quatre : aucun `register()` en source, aucun `entry.ts` montant un namespace, sortie importable, point d'entrée en exports purs                                                                                                                                                                                           |
| §Résumé — 23 composants, modale responsive, pont, validateurs purs | ✅ **Vérifiés exacts**                                                                                                                                                                                                                                                                                                                                    |
| §Résumé — « ESM pur sans aucune dépendance externe runtime »       | ✅ **Vérifié exact** — ni `dependencies`, ni `peerDependencies`                                                                                                                                                                                                                                                                                           |
| §12 — contrats avec les plugins consommateurs                      | ✅ **Vérifié**, et complété ici par la mesure de ce que chacun importe réellement                                                                                                                                                                                                                                                                         |

⚠️ **Ce que le CDC ne dit pas, et que la fiche ajoute** : les deux aides publiques portent un préfixe
`_` alors qu'elles sont dans la surface publique, et **deux plugins du dépôt la consomment** —
ceux qui rendent des formulaires, `editor` et `studio`. ⚠️ Cette phrase a dit « trois plugins du dépôt ne la consomment
pas — ceux qui ne saisissent pas de données » : c'était vrai quand `addpoi`, `editor` et
`offline-ui` en dépendaient, et faux depuis le 06/08/2026. Le compte se mesure —
`grep -rn '"@geoleaf/field-renderer"' packages/*/*/package.json`.

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : l'origine de l'extraction (elle est
sortie du plugin d'édition), le positionnement produit, les audiences, les limites fonctionnelles
connues, et les alternatives écartées de la table §Décisions.
