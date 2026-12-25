---
type: spec-capacite
title: feature-info — le rendu attributaire, et ses trois surfaces
capability_id: feature-info
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: cff12675d
date: 25 décembre 2026
---

# feature-info — le rendu attributaire, et ses trois surfaces

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/feature-info/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`. — ⚠️ cette ligne portait `6238592c` (02/08/2026)
alors que le frontmatter était passé à `817af7a0` : la re-vérification avait mis à jour l'en-tête
YAML seul. Un lecteur y lisait la fiche pour **plus périmée qu'elle n'est**.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Corrigé ici aussi : ce que `canOpen` compte comme quelque chose à montrer. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (104b3d39d, f7b104e2b).** La bulle se place sous ce qui couvre le haut de la carte ; note et prix dans la langue de l'interface ; « Voir plus » seulement quand le panneau en dit plus (FE-21, FE-33). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (a17909381).** `canOpen` entre à la façade ; le popup se replace quand son contenu change de taille. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (eda058b0a).** Commentaires seulement : des renvois à des questions numérotées, sans définition publique, retirés du code et de cette fiche. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion de main).** `9a94909a1` est une fusion : elle réunit, sans rien y ajouter, les commits des deux branches, chacun déjà couvert par une estampille ci-dessous. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (cbdee049d).** La chaîne de la bulle de survol est typée `SafeHtml` de bout en bout et s'écrit par `setSafeHtml` ; plus d'affectation à `innerHTML`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (contre-recette des profils de démonstration).** `fc9fa171e` : une date sans heure s'affiche au jour qu'elle nomme, un instant dans le fuseau du lecteur (FE-33). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (valeur mal formée, core 3.32.0).** `2a12e1883` : un élément mal formé d'un tableau est passé par `table`, `reviews` et `hours`, et un widget qui lève ne coûte que son champ — FE-35. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (date dans la langue active, core 3.32.0).** `67afb4e41` : une date dont le champ ne déclare pas de `locale` se formate dans la langue active, plus dans celle du navigateur (`render/widget-dispatch.ts`) — FE-33. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (recette finale, core 3.31.0).** `f7cc3010f` : un nombre de `metric` s'écrit dans la langue active, suffixe compris — FE-33 ; au téléphone, la bulle touche sa pointe. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (core 3.31.0).** `483f98b4d` : un clic dans un panneau du bas de l'écran ne ferme plus le panneau latéral — FE-12. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 08/12/2026 couvre (jointure, core 3.25.0).** `79af5bec5` : un champ sans valeur peut se dire, sur déclaration — FE-32. Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (borne de la bulle).** `46d0013d1` : la borne de FE-31 s'applique à la boîte entière, rembourrage compris — sans quoi la bulle dépassait encore la carte de 26 px.
>
> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (non-régression, E2E entière).** `f0f04d0d3` : la bulle est bornée à la moitié de la hauteur de la carte et défile au-delà — FE-31.
>
> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (non-régression).** `837afc7e6` : capacité `feature-info`, l'exemple du commentaire de l'alternative de galerie (`render/media.ts`) passe en anglais ; aucun comportement ne change, la fiche, relue, reste vraie.
>
> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (contre-recette).** `e4d6b1e39` : le titre de la bulle est un `h2`, plus un `h3` sous le `h1` de la page — FE-30.

> ⚠️ **Ce que l'estampille du 18/12/2026 couvre.** `564286faf` : le lien d'un champ (`renderLink`) passe par `safeLinkUrl` — http ou https, jamais `data:` — FE-34. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `73e34ef23` : fond de bulle opaque, panneau titré et nommé, photos de galerie nommées par leur entité, chevrons de « Voir plus » muets — FE-26 à FE-29. `ed1ea0100` : marge des chevrons, le lien étant en flex.

> ⚠️ **L'estampille du 30/11/2026 est collatérale.** `13bfe26b1` met en anglais les messages d'erreur et de journal de deux modules de rendu ; rien de ce que la fiche décrit n'en dépend. Relu : inchangé.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Son CDC source s'appelle `CDC_plugin-feature-info.md`, et ce nom est trompeur.**
> `feature-info` **est une capacité in-core** depuis sa reclassification : le paquet
> `@geoleaf-plugins/feature-info` est supprimé, il n'y a ni `entry.ts`, ni manifeste, ni
> `package.json`. La fiche vit donc ici et non dans `specs/plugins/`.

---

## Périmètre

### Ce que la capacité fait

Elle est la **source unique** du rendu de données attributaires. Elle écoute deux signaux du kernel —
survol et clic sur une entité — et peint les propriétés de cette entité sur **trois surfaces** :
une infobulle qui suit le curseur, une bulle ancrée à la coordonnée, et un panneau latéral. Ce qui
s'affiche est déclaré **par couche**, sans code.

### Ce qu'elle ne fait pas

- **Elle ne détecte pas les entités.** Le kernel émet les deux signaux ; la capacité s'y abonne. Elle
  n'installe aucun écouteur sur la carte.
- **Elle émet TROIS signaux, et cette ligne n'en annonçait qu'un.** `geoleaf:popup:action` au clic
  d'un bouton d'action déclaré, plus `geoleaf:poi:panel:open` et `geoleaf:poi:panel:close` depuis le
  13/08/2026 — la paire du panneau latéral était **typée sans émetteur** depuis l'origine, et c'est
  l'émetteur qui a été branché, pas la clé qui a été retirée. Détail et canaux : §Événements.
- **Elle ne dépend pas de `@geoleaf/field-renderer`.** Le moteur de rendu a été réécrit autonome ;
  la lib n'est plus une dépendance du core.
- **Elle n'importe pas MapLibre.** La bulle est une `maplibregl.Popup` atteinte **par le global
  runtime**, jamais par un import statique.

---

## Fonctionnalités

| ID    | Fonctionnalité                                        | Entrée                                                                         | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Code                                                                                                                                                 |
| ----- | ----------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| FE-01 | Abonnement aux deux signaux du kernel                 | `geoleaf:feature:click` · `:hover`                                             | Écouteurs **persistants** (pas `{ once }`), attachés à `init()` et détachés au démontage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `lifecycle.ts`                                                                                                                                       |
| FE-02 | Gate tardif **par événement**                         | Chaque clic, chaque survol                                                     | La configuration est relue **à chaque événement** ; éteindre la capacité en cours de session prend effet au geste suivant, et le survol suivant retire l'infobulle restée à l'écran (3.23.0 : sa sortie était ignorée comme le reste, elle restait collée)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `lifecycle.ts` → `onFeatureClick` / `onFeatureHover`                                                                                                 |
| FE-03 | Charge utile validée avant tout rendu                 | Événement forgé ou incomplet                                                   | Sans `layerId` de type chaîne, l'événement est ignoré — avant toute lecture de configuration de couche                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `lifecycle.ts`                                                                                                                                       |
| FE-04 | Résolution de la déclaration **par couche**           | `layerId`                                                                      | Lecture du bloc racine `attributes` par le seam runtime du kernel. ⚠️ Les **quatre** raisons de ne rien peindre sont distinctes et NOMMÉES — seam absent, couche inconnue, aucune déclaration, surface éteinte —, là où c'était **un seul `null` muet** jusqu'au 02/08. 🛑 Mais **aucune n'est journalisée** : le type `BindingAbsence` les rend distinguables et `convert.test.ts` les asserte une par une, tandis que les trois surfaces se contentent de ne rien peindre. Le TSDoc de `convert.ts` dit « so the runtime log CAN say which one happened » — la possibilité, pas le geste                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `layer-config-seam.ts`, `convert.ts`                                                                                                                 |
| FE-05 | Normalisation du modèle d'entité                      | Sac de propriétés MapLibre                                                     | Un modèle `{ properties, attributes }` construit que le sac arrive **plat**, **niché**, ou avec les attributs en **chaîne JSON**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `resolve.ts`                                                                                                                                         |
| FE-06 | Chemins pointés résolus, avec repli plat              | `properties.Name`, `attributes.photo`                                          | La déclaration écrite avant l'extraction rend à l'identique quelle que soit la forme d'arrivée du sac                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `resolve.ts` → `resolvePath`                                                                                                                         |
| FE-07 | Infobulle en mode **sûr**                             | Survol, phase de déplacement                                                   | Aucun `<a>`, aucun `<button>`, aucune galerie interactive. Les types interactifs sont **dégradés en texte**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `surfaces/tooltip.ts`, `render/popup-content.ts`                                                                                                     |
| FE-08 | Une seule infobulle, celle du dessus                  | Couches superposées                                                            | La couche au plus haut rang l'emporte ; les autres ne peignent pas ; près d'un bord de la carte, l'infobulle est rentrée pour rester entière (3.23.0 : centrée sur le pointeur, elle débordait — « ur Nord » au bord gauche d'un téléphone)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `surfaces/tooltip.ts`                                                                                                                                |
| FE-09 | Bulle ancrée à la **coordonnée**                      | Clic                                                                           | Elle suit la carte au déplacement et au zoom, et se retourne pour rester visible — parce que c'est une bulle **native**, pas un `div` positionné                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `surfaces/popup.ts`                                                                                                                                  |
| FE-10 | Panneau latéral autonome                              | « Voir plus », ou appel direct                                                 | Un tiroir ajouté au corps du document, sans aucune dépendance de namespace ; au bureau, il s'arrête au bord de la colonne d'outils de droite, et les coins de droite du moteur — le crédit du fond — se décalent de sa largeur (3.23.0 : il couvrait la colonne et tranchait le crédit) ; fermé, il n'est plus peint (`visibility: hidden` une fois son glissement fini) : glissé seulement, une bande restait dessinée sur la colonne d'outils                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `surfaces/sidepanel.ts`                                                                                                                              |
| FE-11 | Piège de focus dans le panneau                        | Tabulation                                                                     | Le focus reste dans le tiroir tant qu'il est ouvert ; un glyphe SVG du titre (`<use href>` de `taxonomy`) n'entre pas dans le cycle, et un focus perdu (retombé sur `body`) est ramené — jusqu'en 3.20.5 le glyphe devenait le dernier focusable et la tabulation sortait du panneau sur le bundle livré                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `surfaces/sidepanel.ts`, `utils/controls/focus-trap.ts`                                                                                              |
| FE-12 | Fermeture au clavier et au clic extérieur             | Échappement, clic hors panneau                                                 | Les deux écouteurs sont posés à l'ouverture et **retirés** à la fermeture ; un clic dans un panneau du bas de l'écran (`data-gl-bottom-panel`) ne ferme pas : il montre la même entité (3.31.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `surfaces/sidepanel.ts`                                                                                                                              |
| FE-13 | **Une** liste de champs, chacun nommant ses surfaces  | `attributes.fields[].display.surfaces`                                         | Un champ apparaît sur une surface **si et seulement si** il la déclare. ⚠️ **Il n'y a plus ni mode `"all"` ni repli implicite** : une couche qui ne déclare rien ne peint rien. Une couche sans champ de bulle n'ouvre pas de bulle : le clic ouvre le panneau, s'il a quelque chose à montrer pour l'entité (décidé le 02/12/2026 ; jusqu'en 3.22, une bulle réduite à « Voir plus »). Les trois surfaces portaient chacune leur PROPRE repli, tous différents — voir §Ce qui a été retiré                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `attributes-binding.ts`, `convert.ts`                                                                                                                |
| FE-14 | **Tous** les widgets déclarés sont rendus             | `attributes.fields[].widget`                                                   | ✅ **Aucun muet.** Le contrat en déclare 24, le moteur en rend 24, et une **gate de parité** confronte les trois déclarations — contrat TS, schéma JSON, table de rendu. `date`, `url` et `email` ROUTENT ; `action` rend sur les **deux** surfaces interactives, sans donnée comprise — le panneau l'écartait quand le champ était vide sur l'entité (3.23.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `render/widget-dispatch.ts` → `WIDGET_RENDERERS`                                                                                                     |
| FE-15 | Variantes héritées normalisées                        | `variant: hero \| title \| multiline`                                          | Traduites en couple type/style par le moteur, pour que les déclarations d'avant l'extraction rendent à l'identique                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `render/fields.ts`                                                                                                                                   |
| FE-16 | Image d'en-tête hors du corps                         | `display.presentation.hero`                                                    | Le corps courant est vidé et refermé avant d'insérer l'image — sinon elle serait imbriquée dans le flux des champs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `render/popup-content.ts`                                                                                                                            |
| FE-17 | Badges regroupés                                      | Plusieurs `type: "badge"` **consécutifs**                                      | Rassemblés dans une rangée (`gl-poi-popup__badges`) plutôt qu'empilés ; un autre champ entre deux badges ouvre une nouvelle rangée. Les `type: "action"` consécutifs suivent la même règle (`gl-poi-popup__actions`), sur la bulle comme dans le panneau latéral, et une rangée vide n'est pas posée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `render/popup-content.ts`                                                                                                                            |
| FE-18 | Glyphe de catégorie **avant le titre**                | Options de rendu de `taxonomy`                                                 | Le glyphe est injecté avant le titre des trois surfaces, **opt-in**, par seam runtime. Sans les options, rien ne change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `render/dom.ts` → `resolveTitleIcon`                                                                                                                 |
| FE-19 | Visionneuse d'images, annoncée comme **modale**       | `type: "gallery"`                                                              | Ouverture au clic, sur la surface panneau. Depuis le 17/08/2026 elle porte `role="dialog"`, `aria-modal="true"` et un `aria-label` localisé (`aria.lightbox.title`, déjà présent dans les six dictionnaires), et elle **rend le focus** au déclencheur à la fermeture. ⚠️ Elle se COMPORTAIT en modale — piège de focus, fermeture à l'échappement — sans jamais l'annoncer, et la restitution du focus s'annulait elle-même : le déclencheur était mémorisé PUIS `close()` l'effaçait, à la ligne suivante. Gardé par `__tests__/capabilities/feature-info/lightbox-a11y.guard.test.ts` ; ses touches (Échap, flèches, Tab) sont prises en phase de capture et s'arrêtent là : un Échap ne ferme que la visionneuse, plus le panneau dessous (3.20.6). Une galerie d'**une seule photo** l'ouvre aussi, « 1 / 1 » et sans navigation (3.20.6 ; jusqu'en 3.20.5, sans vignette, le clic n'était pas armé : la loupe s'affichait et rien ne s'ouvrait)                                                                                                                                                                                                                                                                                                                                                                                                                                         | `render/lightbox.ts`                                                                                                                                 |
| FE-20 | Sections repliables du panneau                        | `presentation.accordion` / `defaultOpen`                                       | Un `<details>` par champ marqué, ouvert ou non selon la déclaration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `render/sidepanel-content.ts`                                                                                                                        |
| FE-21 | Ouvrir le panneau ferme la bulle                      | « Voir plus »                                                                  | Les deux ne coexistent pas. Le lien n'est rendu que si le panneau aurait **au moins un champ** : une liste déclarée mais vide (aucun champ d'`attributes` nommant `sidepanel`, liste héritée vide ou toute `hidden`, surcharge `layout` sans champ) n'en reçoit pas — il ouvrait un tiroir vide. Le panneau est jugé pour l'entité cliquée : des champs tous vides sur elle ne donnent pas de lien (3.23.0), ni des champs que la bulle montre déjà de la même façon — même chemin, même widget, même variante (3.33.0) : le lien menait aux mêmes lignes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `surfaces/popup.ts`                                                                                                                                  |
| FE-22 | Démontage des **trois** surfaces                      | `FeatureInfoModule.destroy()`                                                  | Écouteurs détachés, puis infobulle, bulle et panneau détruits — les trois, pas seulement celui qui est ouvert                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `lifecycle.ts` → `_reset`                                                                                                                            |
| FE-23 | La fermeture **rend le focus**                        | `returnFocusTo` à l'ouverture (3.23.0)                                         | La bulle prend le focus à l'ouverture si elle ne l'a pas ; bulle ou panneau fermés, le focus revient à l'élément nommé — l'entrée de liste ou la ligne de tableau activée — seulement s'il a été perdu (retombé sur `body` ou resté dans la surface) et si l'élément est encore dans la page. Le passage bulle → panneau par « Voir plus » le garde. Un clic sur la carte efface la cible. Une bulle ouverte au pointeur sans cible nommée ne prend pas le focus, et sa fermeture le rend au canevas de la carte au lieu de `body` (3.23.0) ; un panneau ouvert sans cible nommée (par `FeatureInfo.openSidePanel`) le rend aussi au canevas en se fermant, et sans carte le focus quitte seulement le panneau masqué. Jusqu'en 3.22, la fermeture du panneau faisait un `blur()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `surfaces/return-focus.ts`                                                                                                                           |
| FE-24 | Infobulle **survolable et refermable** (WCAG 1.4.13)  | Survol, sortie, Échap (3.23.0)                                                 | Une sortie la cache après un court délai, annulé tant que le pointeur est sur l'infobulle ; Échap la cache sans déplacer pointeur ni focus, et elle le reste jusqu'à la fin de ce survol. Elle s'affiche aussi pour une entrée de la liste des entités qui prend le focus (`map-access`, même événement `geoleaf:feature:hover`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `surfaces/tooltip.ts`                                                                                                                                |
| FE-23 | Lignes affichées confrontées à la donnée              | Couche portant un bloc `attributes`, au chargement                             | Chaque `attributes.fields[].field` qui déclare `display.surfaces`, jugé par `resolvePath` sur le modèle normalisé — la règle du rendu. Le kernel nomme en `Log.warn` celui qu'aucune entité échantillonnée ne porte ; une ligne de saisie seule (sans `display`) n'est pas jugée, `titleField` non plus (il nomme une ligne, pas une donnée)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `declared-fields.ts` → `attributeDeclaredFields`                                                                                                     |
| FE-24 | Un nom long se lit en entier                          | Titre du panneau latéral (`variant: "title"`)                                  | Le titre passe à la ligne, jamais coupé (3.20.6 ; jusqu'en 3.20.5, une ligne terminée par une ellipse : au téléphone le nom complet n'était lisible nulle part, et un `title` au survol n'existe pas sur un écran tactile)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `css/feature-info-sidepanel.css`                                                                                                                     |
| FE-25 | Galerie atteignable au clavier                        | `type: "gallery"` sur le panneau (3.23.0)                                      | L'image principale et chaque vignette sont des `<button type="button">` : Tab les atteint, Entrée et Espace les activent ; la vignette affichée porte `aria-current="true"` ; les textes alternatifs disent la position (« Image 2 sur 3 », `aria.lightbox.counter`), une photo seule prend le libellé du champ ou « Photo » ; la loupe dessinée sur l'image principale a un texte de remplacement vide (`content: "🔍" / ""`) et n'entre pas dans son nom. La visionneuse rend le focus au bouton qui l'a ouverte. Jusqu'en 3.22, des `<div>` cliquables, sans arrêt de tabulation : la visionneuse ne s'ouvrait qu'à la souris                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `render/media.ts`, `render/lightbox.ts`                                                                                                              |
| FE-26 | Photos de galerie nommées par leur entité             | `type: "gallery"`, `attributes.titleField`                                     | L'alternative de chaque photo dit sa position puis l'entité : « Image 1 sur 2 — <titre> », sur l'image principale, les vignettes et la visionneuse ; une couche sans `titleField` garde la position seule (RGAA 1.3 ; jusqu'en 3.22, la position seule)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `render/media.ts`, `render/lightbox.ts`, `render/widget-dispatch.ts`                                                                                 |
| FE-27 | Panneau titré et nommé                                | Ouverture du panneau                                                           | Une liste de panneau sans titre reçoit en tête le champ `titleField` de la couche (ou de la surcharge `layout`), quand l'entité y porte une valeur ; le panneau est nommé par ce titre (`aria-labelledby`), à défaut par « Panneau de détails » (RGAA 9.1, 12.6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `surfaces/sidepanel.ts`, `convert.ts` → `resolveTitleField`                                                                                          |
| FE-28 | Fond de bulle opaque                                  | Thème sombre                                                                   | La teinte de la bulle est posée sur la surface opaque du thème (`!important` en couche, la feuille du moteur étant hors couche) : en sombre, le texte de la bulle tombait sous 4,5:1 sur le fond translucide (RGAA 3.2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `css/feature-info-popup.css`                                                                                                                         |
| FE-29 | « Voir plus » sans chevrons lus                       | Lien « Voir plus » de la bulle                                                 | Les chevrons `>>>` sont dans un `<span aria-hidden="true">` : le lien se lit « Voir plus » (RGAA 13.5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `render/popup-content.ts`                                                                                                                            |
| FE-30 | Titre de bulle au bon niveau                          | Titre de l'entité dans la bulle                                                | Le titre est un `h2`, comme celui du panneau latéral : la page a un seul `h1` et chaque panneau s'ouvre un niveau en dessous ; un `h3` sautait un niveau (RGAA 9.1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `render/widget-dispatch.ts`                                                                                                                          |
| FE-31 | Bulle tenue dans une carte basse                      | Carte de faible hauteur (zoom à 400 %, 320 × 256)                              | La bulle est bornée à la moitié de la hauteur de la carte et défile au-delà ; la borne suit chaque redimensionnement de la carte tant que la bulle est ouverte. Mesuré à 320 × 256 avant : l'adresse, le badge et « Voir plus » passaient sous le bord de la carte, sans rien pour les ramener (RGAA 10.11)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `surfaces/popup.ts`, `css/feature-info-overrides.css`                                                                                                |
| FE-32 | Champ vide dit, sur déclaration (3.25.0)              | `display.emptyText` sur un champ                                               | Un champ sans valeur (`null`, absent, chaîne vide) n'est plus omis : la bulle et le panneau rendent le texte déclaré, en texte (`textContent` ; échappé dans l'infobulle), classe `gl-poi-field--empty`. Motif : MapLibre retire les `null` des propriétés, et un champ joint sans ligne disparaissait de la fiche sans un mot. Sans déclaration, le champ vide reste omis — aucun profil livré ne change. Un champ titre ne l'applique pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `attributes-binding.ts` ; `render/widget-dispatch.ts` → `emptyTextOf`, `renderFieldNode` ; `render/sidepanel-content.ts` ; `render/popup-content.ts` |
| FE-33 | Mesure lisible : libellé et nombre local (3.25.0)     | `display.presentation.label` ; `widget: "number"`, ou `"metric"` depuis 3.31.0 | Un nombre s'écrit dans la langue active (« 16,8 » en français), comme la légende et la table — la note (« 4,5/5 ») et le prix aussi, qui suivaient le point ou la langue du navigateur (3.33.0) ; une chaîne reste telle quelle. Sur déclaration, le libellé du champ précède sa valeur — au-dessus dans la bulle et le panneau, « libellé : valeur » échappé dans l'infobulle —, valeur vide comprise. Omis, rien ne change. Une date (`widget: "date"`) suit la langue active elle aussi quand son champ ne déclare pas de `locale` — fiche, infobulle et bulle —, et non plus celle du navigateur ; un `locale` déclaré l'emporte. Une date **sans heure** (`2025-01-09`) s'affiche comme le jour qu'elle nomme, quel que soit le fuseau du lecteur : le moteur la lit comme minuit UTC, elle est donc formatée en UTC — en heure locale, elle se lisait la veille à l'ouest de Greenwich. Une valeur qui porte une heure (un texte avec ses heures, un horodatage, un `Date`) s'affiche avec elle, à la minute, dans le fuseau de l'appareil (3.33.0) ; aucune option ne la demande ni ne la retire. Un minuit écrit sans fuseau (`2025-01-09T00:00:00`) vaut une date sans heure ; une année ou un mois seuls s'écrivent seuls (« 2025 », « mai 2025 »), sans jour inventé. Le tableau, lui, n'affiche que le jour. Tenu par `__tests__/capabilities/feature-info/date-day-only.test.ts` | `render/field-label.ts`, `render/widget-dispatch.ts` → `formatDate`                                                                                  |
| FE-34 | Un lien ne vise que http ou https (3.29.0)            | `widget: "url"`, lien d'un champ                                               | `renderLink` valide l'adresse par `safeLinkUrl` : `http:` ou `https:` résolus contre le document, `mailto:` seulement si le seam de sécurité l'accepte ; une adresse `data:`, même image, n'est pas rendue en lien. Une image garde `safeUrl`, qui admet `data:` image                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `render/dom.ts`, `render/fields.ts`                                                                                                                  |
| FE-35 | Une valeur mal formée ne coûte que son champ (3.32.0) | tout champ dont la valeur vient d'une couche tierce                            | Un élément `null`, nombre ou chaîne dans un tableau attendu d'objets est passé : ligne de `table` vide, avis de `reviews` omis, créneau de `hours` ignoré (`isRecordElement`). Un widget qui lève malgré cela est rattrapé par `renderFieldNode` : le champ est omis, le reste de la surface est rendu, un avertissement par couche et par champ nomme la cause. Tests : `__tests__/capabilities/feature-info/malformed-remote-values.test.ts` ; `e2e/154-malformed-property-opens-popup.spec.ts` sur les deux livrables                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| FE-36 | Bulle hors de ce qui couvre le haut de la carte       | Barre posée sur la carte (thèmes, recherche), petit écran                      | La hauteur couverte est mesurée dans la page, sans nommer de composant, puis passée au moteur (`setPadding`) : la bulle se place dessous, et sa hauteur se borne à la moitié de ce qui reste. Ce qui dépasse le premier quart (barre d'outils latérale, panneau plein) n'est pas une barre haute                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `surfaces/popup.ts` → `_coveredTop`                                                                                                                  |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/feature-info/`, plus un
test-garde de structure sous `__tests__/guards/`.

⚠️ **Il n'y a PAS de `feature-info-capability.test.js`**, contrairement à [`legend`](legend.md) et
[`filter`](filter.md) qui en ont un. La déclaration et son `configSchema` ne sont donc assertés que
par les gardes transverses — dont celui de cette fiche.

---

## Configuration

Bloc `modules.feature-info` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre | Type      | Défaut | Où c'est lu                                                                                                                                                                                                                                                                    |
| --------- | --------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `enabled` | `boolean` | `true` | `config.ts` → `getFeatureInfoConfig()`, relu **à chaque événement** par `lifecycle.ts` et par l'API publique. Opt-out                                                                                                                                                          |
| `popup`   | `object`  | —      | `surfaces/popup.ts` → `getFeatureInfoConfig()`, relu **à chaque ouverture**. Une seule clé, `closeButton` (défaut **`false`**) : la croix de fermeture de MapLibre. Allumée par `true` exact et par rien d'autre — `Échap` et le clic carte ferment la bulle dans tous les cas |

**Ce sont les deux seuls paramètres de niveau capacité, et c'est délibéré** : `popup` règle une
**surface**, que toutes les couches partagent ; ce qu'une couche montre est déclaré **par couche**,
pas globalement.

### La vraie surface de configuration est ailleurs — et elle est par couche

Le bloc racine **`attributes`** de la config de couche, lu par le seam
`GeoLeaf.GeoJSON.getLayerConfig(id)`. Types : `packages/core/src/contracts/attributes.contract.ts`.

⚠️ **Cette table n'est PAS gatée** par le garde de cette fiche : il ne lit que le `configSchema` de
la capacité, qui ne porte qu'`enabled` et `popup`. L'en-tête dit `Sous-clé` et non `Paramètre` pour cette raison
exacte — c'est ce mot qui décide quelle table est lue. La couverture de ces clés relève du schéma de
couche et de `scripts/check-config-coverage.cjs`, pas d'ici.

| Sous-clé     | Type                    | Rôle                                                                                                                                                                                                                                                                                                                        |
| ------------ | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `titleField` | `string`                | Nomme une entrée de `fields` : elle titre chaque surface où elle s'affiche, en texte quel que soit son widget (3.23.0 : un nombre, un lien ou un badge rendaient leur widget), sauf une `action`, qui ne lit aucune donnée et reste un bouton même ancrée sur ce champ — une surface qui ne la liste pas s'ouvre sans titre |
| `fields`     | tableau de descripteurs | La liste **unique** — chaque champ nomme lui-même ses surfaces                                                                                                                                                                                                                                                              |

Un descripteur porte `field`, `label`, le couple `primitive` + `widget`, un bloc `options` propre au
widget, et **deux** blocs : `display` (lecture) et `edit` (saisie). `display` porte `surfaces`,
`mode` et `presentation`.

⚠️ **Un troisième bloc `uses` a existé du 02/08 au 06/08/2026, puis a été RETIRÉ** — il liait le
champ aux cinq sous-systèmes secondaires (tableau, recherche, filtre, permalien, étiquette). Motif
du retrait : il **ajoutait** une 4ᵉ liste de noms de champs sans en remplacer aucune, et deux de
ses cinq cibles ne nomment aucun champ de couche. Décision **A3‴** de
la feuille de route de collecte hors ligne (interne).

⚠️ **La liste plate de tous les champs déclarés est un rapport GÉNÉRÉ** —
[`MODELE_ATTRIBUTAIRE.md`](../../reference/MODELE_ATTRIBUTAIRE.md), gaté par `ci:local`. Elle ne se
recopie pas ici : une vue dérivée ne peut pas diverger, une copie si.

#### ✅ Le bloc legacy est SUPPRIMÉ — bascule du 02/08/2026

`capabilities.feature-info` n'existe plus : ni dans les 48 configs, ni dans le schéma de couche, ni
dans le code hors du chemin de compatibilité que `getConfig` expose encore. **18 couches, 86 champs**
migrés en une bascule sèche — les 124 descripteurs d'origine dédupliqués par chemin, puisqu'un
même champ déclaré sur trois surfaces était trois entrées et n'en est plus qu'une.

| Bloc legacy                                                | Successeur                                             |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| `capabilities.feature-info.titleField`                     | `attributes.titleField` — et il est **enfin LU**       |
| `.tooltip` / `.popup` / `.sidepanel`                       | un seul `attributes.fields[]`, avec `display.surfaces` |
| descripteur `type`                                         | le **couple** `primitive` + `widget`, en liste blanche |
| descripteur `style` / `variant` / `accordion`              | `display.presentation`                                 |
| descripteur `format` / `listStyle` / `iconId` / `linkText` | rien — **aucun n'était lu**, tous supprimés            |

**Trois différences de fond**, pas de forme :

1. **Le bloc legacy n'était validé par rien** — il vivait sous `capabilities`, qui était
   `additionalProperties: true`. Une faute de frappe y passait en silence. `attributes` est strict.
2. **Une surface se déclare champ par champ**, au lieu de trois listes de formes différentes qu'il
   fallait tenir parallèles à la main.
3. **Le mode `"all"` a disparu** — voir ci-dessous.

#### ✅ Le mode `"all"` est RETIRÉ, et il en cachait TROIS autres

⚠️ **Ce n'était pas un mode parmi d'autres : c'était un contournement complet du contrat.** La
résolution traitait `"all"`, `undefined` **et** `null` par la même branche — donc une couche qui
**omettait** une surface exposait tout son GeoJSON, identifiants techniques et colonnes de travail
compris, sans que personne l'ait demandé. Un mode nommé qui se déclenche par le silence.

🛑 **Et les trois surfaces portaient chacune leur PROPRE repli, hors de cette branche et différent
des deux autres** : la bulle listait toutes les propriétés, l'infobulle prenait la **première clé**,
le panneau listait tout puis **écartait tout** plus bas — un champ sans widget était sauté avant le
dispatch. C'est pourquoi le seul profil du dépôt qui écrivait `"all"` explicitement, sur le panneau,
rendait **un corps vide**. Quatre implémentations d'une même idée, dont aucune ne s'accordait.

**Coût de migration MESURÉ avant de décider** :

| Situation                                             | Couches                                      | Traitement à la bascule                                                |
| ----------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| `"all"` écrit explicitement                           | **1** surface (`reference-points.sidepanel`) | déclarée en clair — et c'est une **correction** : elle ne rendait rien |
| Bloc présent, une surface **omise** (repli implicite) | **9** couches, **14** surfaces               | héritent de la surface déclarée la plus riche                          |
| **Aucun** bloc                                        | **30**                                       | **aucun** — elles n'entrent jamais dans le chemin de rendu             |

⚠️ **C'étaient donc 9 couches et 14 surfaces, pas 30.** Le chiffre a divisé le coût par trois, et
c'est lui qui a rendu la bascule sèche tenable en un commit.

### Le gate est opt-out, et il s'applique à trois endroits

| Étage                      | Ce qu'il commande                                  | Quand il s'évalue                                      |
| -------------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| Gate de la capacité        | Le passage de l'`init()` du module (`gatedModule`) | À l'`init()` du module, sur la configuration fusionnée |
| **Gate par événement**     | Le rendu d'un clic / d'un survol                   | **À chaque geste utilisateur**                         |
| **Gate de l'API publique** | `openPopup()` et `openSidePanel()`                 | À chaque appel programmatique                          |

⚠️ **Le second étage est une singularité du dépôt.** Ailleurs le gate tardif s'évalue **une fois**,
au montage. Ici il s'évalue à chaque événement, ce qui rend la capacité extinguible **à chaud**.
`close()`, en revanche, n'est **pas** gaté — fermer ce qui est ouvert reste possible quel que soit
l'état de la clé, et c'est le bon choix.

---

## Contrat exposé

### API publique — `GeoLeaf.FeatureInfo`

Construite par `public-api.ts` → `buildPublicApi()`, montée par `install.ts`, et **instanciée à
l'import** par la façade ESM.

| Membre                                     | Rend / fait                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isEnabled()`                              | Le gate                                                                                                                                                                                                                                                                                                                                                                                            |
| `close()`                                  | Ferme la bulle **et** le panneau. **Non gaté**                                                                                                                                                                                                                                                                                                                                                     |
| `openPopup(detail, layout?, options?)`     | Ouvre la bulle pour une entité ; `options.returnFocusTo` (FE-23). Gaté                                                                                                                                                                                                                                                                                                                             |
| `openSidePanel(detail, layout?, options?)` | Ouvre le panneau ; `options.returnFocusTo` (FE-23). Gaté                                                                                                                                                                                                                                                                                                                                           |
| `canOpen(layerId, properties)`             | `true` quand un clic sur une entité portant ces propriétés montrerait quelque chose : un popup qui déclare au moins un champ, même si l'entité n'en porte aucun, ou un panneau qui a quelque chose à montrer pour elle. Gaté comme l'ouverture (3.33.0)                                                                                                                                            |
| `getConfig(layerId)`                       | La déclaration **héritée** `capabilities.feature-info` de la couche, ou `null`. **Non gaté** — c'est une lecture. ⚠️ Elle ne lit **PAS** le bloc racine `attributes`, qui est la forme canonique : sur une couche migrée elle rend `null`, et plus aucune configuration de couche livrée ne porte le bloc hérité — `grep -rl '"capabilities"' $(find profiles -name '*_config.json')` ne rend rien |
| `getOpenFeature()`                         | `{ layerId, featureId }` de l'entité qu'une surface ouverte montre — le panneau s'il est ouvert, sinon la bulle —, ou `null` (aucune ouverte, ou entité sans identifiant). **Non gaté** — c'est une lecture. Lu par l'éditeur au moment de « Modifier l'entité affichée », quelle que soit la façon dont la surface s'est ouverte (3.23.0)                                                         |

⚠️ **Le nom de fichier de la façade est `packages/core/src/api/geoleaf.featureinfo.ts`, sans tiret**, alors que
l'identifiant de la capacité est `feature-info`. C'est la seule façade du dépôt dont le nom ne se
dérive pas de son identifiant ; le savoir évite de la chercher là où elle n'est pas.

### Événements

| Signal                  | Sens       | Rôle                                                                                         |
| ----------------------- | ---------- | -------------------------------------------------------------------------------------------- |
| `geoleaf:feature:click` | **écouté** | Ouvre la bulle. Écouteur **persistant**. ⚠️ **Un geste = un événement** — voir sous la table |
| `geoleaf:feature:hover` | **écouté** | Ouvre ou déplace l'infobulle. Écouteur **persistant**                                        |

**Trois signaux émis**, et ils ne partent pas par le même canal :

| Signal                    | Émis par                                                  | Canal                                                         |
| ------------------------- | --------------------------------------------------------- | ------------------------------------------------------------- |
| `geoleaf:popup:action`    | `render/widget-dispatch.ts`, au clic d'un bouton d'action | `CustomEvent` **brut** — la clé vit dans `GeoLeafRawEventMap` |
| `geoleaf:poi:panel:open`  | `surfaces/sidepanel.ts` → `openSidePanel()`               | `dispatchGeoLeafEvent`, bus assaini                           |
| `geoleaf:poi:panel:close` | `surfaces/sidepanel.ts` → `closeSidePanel()`              | `dispatchGeoLeafEvent`, bus assaini                           |

⚠️ **La paire du panneau était TYPÉE SANS ÉMETTEUR depuis l'origine** : un intégrateur qui s'y
abonnait écrivait du code qui compile et ne part jamais. L'arbitrage a été de **brancher l'émetteur**
plutôt que de retirer la clé — retirer une interface publiée est une rupture majeure, tandis que
brancher n'ajoute que de la surface. `poiName` se résout par le MÊME chemin que le titre affiché, donc
le nom porté par l'événement est par construction celui que l'utilisateur lit.

🛑 **Deux silences sont délibérés, et ils s'expliquent l'un l'autre.** ① Rien n'est émis quand
`featureId` est absent : `poiId` est déclaré `string` dans une interface publiée, et forger un
identifiant rendrait deux entités sans identifiant indiscernables chez l'abonné. ② `destroySidePanel()`
n'émet **pas** de fermeture : c'est un démontage, pas une fermeture, et il se produit pendant que les
abonnés sont eux-mêmes détachés — l'état `_openPoiId` est néanmoins remis à zéro, faute de quoi la
prochaine paire ouverture/fermeture nommerait une entité périmée.

### ✅ Un geste = UN événement — garanti par le kernel depuis le 13/08/2026

Le kernel garantit qu'**un clic sur une entité émet exactement un `geoleaf:feature:click`**,
quelle que soit la géométrie et quel que soit le nombre de sous-couches qui la rendent. Cette
capacité peut donc traiter chaque événement comme un geste.

⚠️ **Ce n'était pas vrai avant, et c'est cette capacité qui en portait le symptôme.** Le kernel
liait le clic à **toutes** les sous-couches d'une couche, une par une. Comme les sous-couches
s'empilent par géométrie et cumulativement, un seul clic émettait **2** événements sur un point à
icône, **2** sur une ligne à casing, **3** sur un polygone à casing et **4** sur une tuile
vectorielle. `surfaces/popup.ts` ferme puis rouvre la bulle à chaque événement : l'utilisateur la
voyait **clignoter**, et le second rendu écrasait le premier pour la même entité.

🛑 **Comment la garantie est tenue, depuis la 3.16.0.** Elle l'a d'abord été par une précédence
(`fill` → `circle` → `line` → toutes) : une seule famille liée, donc un seul événement. Cela
coûtait le geste lui-même à une couche **née vide** — bâtie avec les trois familles, elle
n'écoutait que son fond, et les points dont elle était remplie ensuite restaient muets : le clic
ouvrait la bulle du polygone d'une AUTRE couche, sous le point. Le kernel lie maintenant **toutes
les sous-couches qui dessinent des entités** (fond, extrusion, ligne, cercle, icône) à **un seul
écouteur par geste**, et c'est le moteur qui rend un appel par geste, l'entité du dessus en
premier. Trois effets que cette capacité voit : un point posé sur un polygone de la même couche
ouvre la bulle du **point** ; l'icône d'un point est cliquable sur toute sa boîte ; et le survol
ne dit plus `leave` puis `move` en passant du fond d'un polygone à son contour.

🛑 **Entre deux COUCHES sous le clic, seule celle du dessus émet (3.16.0).** Chaque couche a son
écouteur : toutes deux émettaient, dans l'ordre de leur création, et la bulle affichée était
celle de la dernière — un point posé sur le polygone d'une autre couche ouvrait la bulle du
polygone dès que la couche du polygone était la plus récente. Le kernel demande au moteur quelle
entité est dessinée au-dessus, toutes couches interactives confondues, et seule sa couche émet.
C'est l'ordre de DESSIN qui décide, donc le `zIndex`. Une couche non interactive ne couvre rien,
une grappe non plus. ⚠️ Le survol n'est pas arbitré là : chaque couche sous le pointeur émet son
`geoleaf:feature:hover`, avec le `zIndex` par lequel l'infobulle les départage déjà.

### ✅ `geoleaf:popup:action` — promis longtemps, émis depuis le 29/07/2026

Le signal est **typé** au contrat et enseigné à trois endroits publiés. Il n'était **jamais émis** :
la boucle de rendu **écartait** les champs `action`, avec le commentaire « les champs d'action sont
abandonnés ». Un intégrateur qui en déclarait un n'obtenait ni bouton, ni événement, ni
avertissement — soldé.

⚠️ **Ce n'est pas le rendu qui bloquait, c'était la charge utile.** Le contrat promet `featureId` et
`lngLat` ; le contexte de rendu ne portait que `layerId`. Les deux valeurs existaient pourtant dans
le détail du clic — il ne manquait que le fil. C'est ce qui explique un abandon qu'aucune décision
n'a jamais actée.

🛑 **Et le fil n'a été tiré que sur UNE des deux surfaces, ce qui ne s'est vu que le 14/08/2026.**
`surfaces/popup.ts` passait les trois champs ; `surfaces/sidepanel.ts` s'en tenait au `layerId`.
Le widget `action` vivant dans la table de dispatch **partagée**, il rend sur les deux : une action
cliquée dans le panneau a donc émis `featureId: null` et aucun `lngLat` pendant seize jours, sous
un paragraphe qui déclarait le point réglé. **Une réparation asymétrique se lit comme une
réparation** — et aucune gate ne distingue les deux, l'invariant « les deux surfaces reçoivent le
même contexte » n'ayant jamais été posé. Comblé depuis.

#### Le detail depuis le 14/08/2026 — il n'est plus sérialisable

Trois membres s'ajoutent aux cinq champs de données : **`button`** (le nœud cliqué),
**`setBusy(busy)`** (pose `disabled`, `aria-busy` et `gl-poi-popup__action--busy`) et
**`close()`** (ferme la surface du bouton, **jamais les deux**). Ce sont les trois que
`Popup.registerActionHandler` offrait avant qu'**ADR-07** ne le retire.

Conséquences, dans l'ordre où elles mordent :

- la clé vit dans **`GeoLeafRawEventMap`** et s'émet en `CustomEvent` nu — par le bus assaini,
  `button` arriverait en `{}` et les deux fonctions en `undefined`, **sans erreur** ;
- `JSON.stringify(e.detail)` **jette** désormais (référence circulaire), et `postMessage` rend un
  `DataCloneError`. C'est la seule rupture observable, et elle est au CHANGELOG en `Changed` ;
- **les abonnés typés ne bougent pas** : `Events.on/off/once` accepte les clés des deux cartes ;
- `close()` arrive par **injection** (`RenderContext.onClose`), jamais par import : le graphe est
  `surfaces/* → popup-content → widget-dispatch`, et c'est aussi la seule façon de fermer la
  **bonne** surface. `FeatureInfo.close()` ne pouvait pas servir — il ferme les deux et émet un
  `geoleaf:poi:panel:close` que personne n'a effectué ;
- **élargissement de surface d'attaque, assumé** : n'importe quel script de la page peut désormais
  appeler `close()` ou `setBusy()`. Acceptable — il peut déjà faire
  `document.querySelector(".gl-poi-popup__action").click()` — mais **dit**.

Deux demandes du CDC amont §4.1 sont **refusées** : `waitUntil` (il n'y a rien à prolonger —
`setBusy` + `close` couvrent le besoin, et la sémantique dépendrait de MapLibre, le popup se
fermant aussi sur clic carte et sur `Escape`) et `lngLat` en tuple `[number, number]` (le detail
porte `{lat, lng}`, comme `geoleaf:feature:click` — changer la forme sous la même clé serait une
rupture silencieuse).

| Champ de configuration   | Effet                                                                                                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `actionId`               | Identifiant **opaque au core**, émis tel quel                                                                                                                                           |
| `label`                  | Texte du bouton                                                                                                                                                                         |
| `labelKey`               | Clé i18n du texte du bouton, résolue dans la langue active ; `label` sert de repli quand aucun dictionnaire ne la porte                                                                 |
| `requiresPlugin`         | Le bouton **n'est pas rendu** si le plugin nommé n'est pas chargé                                                                                                                       |
| `confirm` / `confirmKey` | Confirmation avant émission                                                                                                                                                             |
| `payloadFields`          | **Liste blanche** des propriétés jointes                                                                                                                                                |
| `variant`                | Poids visuel : modificateur `gl-poi-popup__action--<variant>` et `data-gl-variant` (`primary`, `secondary`, `danger`). Toute autre valeur garde le style par défaut et avertit une fois |

⚠️ **Sans `payloadFields`, AUCUNE propriété n'est jointe.** Le défaut va vers la confidentialité,
pas vers la commodité : le contrat qualifie cette liste de « perf + privacy », et un défaut « tout
envoyer » ferait fuiter le sac de propriétés complet dans un événement de document que **n'importe
quel script de la page** peut écouter.

#### Poids visuel et rangée d'actions — rétablis le 11/09/2026

🛑 **`variant` n'avait aucun lecteur depuis l'extraction du popup.** Le cœur d'avant émettait
`gl-poi-popup__action--primary|secondary|danger` et groupait les actions consécutives dans
`.gl-poi-popup__actions` ; l'extraction a gardé les autres noms de classe du popup et perdu ces
deux-là. Une couche déclarant des actions de création et de consultation obtenait des boutons
identiques, empilés un par ligne — sans avertissement.

- **La variante** est lue par `render/action-variant.ts`, qu'appelle `renderActionButton` : sur **les
  deux surfaces**, puisque la table de rendu est partagée. Le vocabulaire vit une seule fois, au
  contrat (`ActionVariant`). La table d'exécution est un `Record` indexé par l'union, que TypeScript
  refuse incomplet comme augmenté, et le test rend chaque valeur de l'`enum` du schéma.
- **La rangée** vaut pour les **deux surfaces** depuis la 3.31.0 : la bulle
  (`render/popup-content.ts`, même tampon que les badges) et le panneau latéral
  (`render/sidepanel-content.ts`), où deux boutons consécutifs se touchaient. Un champ entre deux
  actions ouvre une rangée neuve ; une action en accordéon garde sa section. Une rangée où aucun
  bouton n'a rendu n'est pas posée.
- **Le style** : `--primary` redit le bouton plein par défaut, pour que la classe demandée ait
  toujours sa règle ; `--secondary` et `--danger` sont en contour, comme avant l'extraction.

### Stockage écrit

Aucun. Les trois surfaces sont éphémères et ne survivent pas au rechargement.

---

## Décisions de conception

| Décision                                                | Pourquoi                                                                                                                                                                                       | Alternative écartée                        |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| **Reclassée capacité in-core, depuis un plugin publié** | Le rendu attributaire est quasi universel : le rendre optionnel obligeait chaque profil à embarquer un paquet. Le lien devient typé, et le gate remplace la présence du paquet                 | Rester `@geoleaf-plugins/feature-info`     |
| **Source unique et exclusive du rendu attributaire**    | Le rendu vivait en double — au core pour les POI, au plugin pour le reste. La duplication a été supprimée du core, pas dépréciée : deux moteurs auraient divergé au premier correctif          | Garder un moteur de repli au core          |
| **Moteur de rendu autonome**                            | Il dépendait de `@geoleaf/field-renderer`. L'absorber a permis de retirer cette dépendance du core — et le rendu reste piloté par les variables de thème                                       | Consommer la lib                           |
| **Le clic POI passe par le seam GÉNÉRIQUE**             | Un marqueur POI est une entité GeoJSON comme une autre. Un routage POI-spécifique aurait maintenu la distinction que la dissolution supprimait                                                 | Un chemin POI dédié                        |
| **Bulle native ancrée à la coordonnée**                 | Un `div` positionné en pixels doit être repositionné à chaque déplacement et ne sait pas se retourner en bord de carte. La bulle native fait les deux                                          | Un conteneur positionné, comme l'infobulle |
| **Infobulle positionnée en pixels, elle**               | Elle **suit le curseur** : la coordonnée géographique n'est pas ce qu'on veut ancrer                                                                                                           | Une seconde bulle native                   |
| **MapLibre atteint par le global, jamais importé**      | La capacité reste dans le core, qui ne dépend pas du moteur ; l'import statique aurait créé l'arête que l'architecture interdit                                                                | `import maplibregl from …`                 |
| **Mode sûr sur l'infobulle**                            | Une infobulle disparaît peu après la sortie du survol : un lien ou un bouton n'y seraient pas fiables. Les rendre serait promettre une interaction impossible — ils sont **dégradés en texte** | Rendre les types interactifs partout       |
| **Le gate est relu à CHAQUE événement**                 | Les surfaces sont créées à la demande, pas montées une fois. Relire est aussi coûteux qu'un accès de configuration, et rend la capacité extinguible à chaud                                    | Un gate évalué au montage                  |
| **`close()` n'est pas gaté**                            | Fermer une surface ouverte doit rester possible même si la clé vient de passer à `false` — sinon on laisse un panneau orphelin qu'aucune API ne referme                                        | Gater les cinq membres                     |
| **Le modèle d'entité est normalisé avant résolution**   | Le sac de propriétés arrive **plat**, **niché**, ou avec les attributs sérialisés en JSON par la frontière de l'ouvrier web. Normaliser en amont a évité trois branches dans chaque renderer   | Traiter les formes au site de lecture      |
| **Le glyphe de catégorie est OPT-IN**                   | Les options de rendu de la taxonomie valent `false` par défaut : sans elles, le rendu est inchangé. Un défaut actif aurait modifié tous les profils livrés                                     | Un affichage par défaut                    |
| **Le dictionnaire i18n propre a été retiré**            | Il n'était pas lu. ⚠️ **Le motif écrit dans le code est aujourd'hui périmé** — voir §Écarts                                                                                                    | Le garder inerte                           |
| **Pas de `loader`**                                     | Le rendu attributaire est quasi universel ; un chargement paresseux se déclencherait au premier clic, donc trop tard pour être invisible                                                       | Un `import()` paresseux                    |

---

## Dépendances et frontières

### Le module

`FeatureInfoModule` déclare `id = "feature-info"`, `dependencies = ["geojson"]`, et **aucun créneau
d'interface** — la capacité n'a pas de bouton : elle réagit aux gestes sur la carte.

⚠️ **La question de rang des dépendances ne se pose PAS ici** : la
dépendance est **authentique**. Le module `geojson` est l'**émetteur** des deux signaux auxquels la
capacité s'abonne ; ce n'est pas une astuce d'ordonnancement, c'est la relation réelle.

Sa position dans `presets/manifest.full.ts` la place dans le même lot que `taxonomy` et `cluster`,
et le manifeste écrit que ce lot reproduit l'ordre de démarrage historique.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                             | Statut vis-à-vis de R.8                                                                                                                                                                                           |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kernel/config/config-primitives.js`               | **Exception** nommée par la règle                                                                                                                                                                                 |
| `kernel/events/index.js`                           | **Baril** — la route que la règle ouvre elle-même (`*/index.js`). `surfaces/sidepanel.ts` y prend `dispatchGeoLeafEvent` pour les deux signaux du panneau, sans jamais descendre sur `kernel/events/event-bus.js` |
| `kernel/shared/index.js` — `provideDeclaredFields` | **Baril** — l'emplacement des champs déclarés : `install.ts` y dépose les lignes affichées d'une couche, pour le diagnostic de chargement du kernel (FE-23)                                                       |
| `utils/controls/focus-trap.js`                     | Utilitaire partagé — hors `kernel/`, donc hors du périmètre                                                                                                                                                       |

**La configuration de couche ne passe PAS par un import.** Elle passe par
`layer-config-seam.ts`, qui lit `GeoLeaf.GeoJSON.getLayerConfig(id)` sur le namespace, avec un motif
écrit sur place : rester sur le seam runtime plutôt que d'importer le cœur GeoJSON préserve le
comportement d'avant la reclassification.

⚠️ Ce seam se distingue explicitement de son homonyme de la capacité `offline` — les deux sont des
lecteurs de configuration par seam, et le fichier de `feature-info` le note pour qu'on ne les
confonde pas.

### Frontière avec `taxonomy`

**La plus lâche des trois lectrices de taxonomie.** Aucun import — pas même de type : le module de
rendu déclare **localement** l'interface du seam qu'il attend, et lit `GeoLeaf.Taxonomy` sur le
global. C'est ce qui garde `render/` autonome.

⚠️ **Les trois capacités qui lisent la taxonomie le font de trois façons différentes** :
[`legend`](legend.md) code la référence en dur, [`filter`](filter.md) la rend configurable par champ,
et celle-ci canardise le seam. Le fait n'est consigné nulle part ailleurs.

### Frontière côté CSS

`install.ts` importe **cinq** feuilles. ⚠️ Celle de la galerie porte un motif inscrit dans
l'installeur : elle **était** livrée en double sous deux autres noms, dont le contenu était une
concaténation byte-identique de la sienne — chaque règle partait deux fois dans la feuille minifiée.
**Ni le détecteur de duplication** (il ne lit que le TypeScript et le JavaScript) **ni l'élagueur CSS**
(les deux copies étaient référencées) ne pouvaient le voir.

---

## Le partage lecture / saisie

**Le core possède la LECTURE, `field-renderer` possède la SAISIE.** Ce n'est pas une cible : c'est
le fonctionnement réel, ratifié le 01/08/2026.

| Rôle                                    | Propriétaire            | Mesure                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lecture — infobulle, bulle, panneau     | **core `feature-info`** | ses fichiers de rendu portent « zero dependency on … the field-renderer package » — la phrase se compte à la commande, jamais ici : `grep -rl "field-renderer package" packages/core/src/capabilities/feature-info/render/`. ⚠️ Cette cellule disait « ses **quatre** fichiers de rendu » : `render/` en compte sept, et trois portent la phrase |
| Saisie — modale d'édition               | **`field-renderer`**    | son seul point d'entrée n'appelle que `formRender`                                                                                                                                                                                                                                                                                               |
| Plomberie UI — dialogue, piège de focus | **`host-runtime`**      | à arbitrer (le paquet est privé)                                                                                                                                                                                                                                                                                                                 |

⚠️ **La capacité ne consomme PAS `field-renderer`, et ne doit pas commencer.** Router la lecture vers
cette bibliothèque ferait payer au core le poids d'un paquet entier pour la moitié qu'il sait déjà
faire. ⚠️ **Cette phrase chiffrait ce poids à « 30 Ko gz » et l'expliquait par un contrat de composant
« bi-mode » : les deux sont périmés, et le second l'était déjà à la re-vérification.** Le contrat n'a
plus qu'un mode — `sidepanelRender` en a été **retiré**, `formRender` reste seul obligatoire —, et le
poids se mesure : `gzip -c packages/libs/field-renderer/dist/geoleaf-field-renderer.js | wc -c` (après
build du paquet). Un chiffre recopié dans une fiche qui interdit d'en recopier un se périme comme les
autres. Une version antérieure de la décision voulait précisément
cela ; la mesure l'a renversée.

🛑 **Conséquence mesurée : les 23 rendus de lecture de `field-renderer` sont DÉJÀ morts.** Aucun
appelant de production dans le dépôt — contre 2 pour le rendu de saisie. La décision ne crée donc pas
du code mort, **elle ratifie ce qui l'est**.

---

## Ce qui divergeait, et qui ne diverge plus

Cette section décrivait cinq vocabulaires de types parallèles, trois disparitions silencieuses et
six clés déclarées-jamais-lues. **Soldés le 02/08/2026.** Elle garde ce qu'ils
étaient, parce que c'est la seule façon de reconnaître la classe si elle revient.

### Les vocabulaires de types : de CINQ à DEUX

| Source                            | Avant  | Après                                            |
| --------------------------------- | ------ | ------------------------------------------------ |
| Union `FieldType` déclarée        | **17** | **supprimée** — le descripteur pointe le contrat |
| Table de dispatch de la **bulle** | **17** | **supprimée**                                    |
| Table de dispatch du **panneau**  | **19** | **supprimée**                                    |
| Fragment de schéma orphelin       | **15** | **supprimé** — aucun `$ref` ne le visait         |
| Catalogue de saisie               | **23** | conservé, et **confronté** au contrat            |

Il reste le **contrat** (24 widgets) et la **table unique du moteur**. Une gate de parité les
confronte, plus le schéma JSON — trois déclarations, une seule vérité, et une garde vue rougir sur
quatre mutations distinctes.

⚠️ **La divergence allait dans les DEUX sens, et c'est ce qui la rendait difficile à voir** : quatre
types déclarés que rien ne rendait — `date`, `url`, `email` et `hero` —, et huit rendus que rien ne
déclarait, ceux-là **bien utilisés par les profils**. Les quatre premiers étaient un piège
**latent** : aucun profil ne les employait, donc rien ne rougissait. `hero` était un cas à part — le
code le traitait comme la **variante** d'une image, donc aucune branche ne testait `type === "hero"`
et le membre de l'union ne servait à rien. Il est désormais `display.presentation.hero`.

### Les trois disparitions silencieuses : fermées

🛑 **Trou fonctionnel ④ — fermé.** Un champ `action` déclaré sur le panneau latéral n'était **ni
rendu, ni signalé** : la branche n'existait que dans la bulle. ⚠️ **Et sa cause n'était pas la
branche manquante** — c'était la **charge utile** : `openSidePanel` ne passait que le `layerId`,
alors que le contrat de `geoleaf:popup:action` promet `featureId` et `lngLat`. Une branche ajoutée
sans le fil aurait produit un bouton qui émet un événement incomplet.

Symétriquement, `coordinates` et `hours` — les deux entrées qui faisaient l'écart 17 / 19 — étaient
rendus par le **panneau seul** et disparaissaient de la bulle. Les trois sont sur les deux surfaces.

🛑 **Trou fonctionnel ② — fermé.** Un `price` rendait un montant formaté au panneau et
`[object Object]` dans la bulle, parce que les deux surfaces avaient **deux corps différents derrière
la même clé**. Une projection texte unique les sert désormais toutes les trois — y compris
l'infobulle, qui stringifiait tout et portait donc le même défaut sur plus de widgets.

⚠️ **Un type inconnu n'est plus muet** : il n'est pas rendu, il est **journalisé**, et il n'est
jamais fatal. Les deux moteurs échouaient auparavant en sens opposé — l'affichage faisait
disparaître le champ, la saisie le dégradait en champ texte.

### Les clés déclarées et jamais lues : toutes retirées

| Clé          | Écrite par                             | Lue par | Devenue                                         |
| ------------ | -------------------------------------- | ------- | ----------------------------------------------- |
| `titleField` | **les 18 couches** qui portent le bloc | **0**   | `attributes.titleField`, et il est **enfin lu** |
| `format`     | —                                      | **0**   | rien                                            |
| `listStyle`  | 6 champs                               | **0**   | rien — le code lisait `variant`                 |
| `iconId`     | 5 champs                               | **0**   | rien — l'icône vient du seam taxonomy           |
| `linkText`   | —                                      | **0**   | rien — le code lisait `label`                   |
| `FieldStyle` | 29 valeurs                             | **3**   | `presentation.emphasis`, à **3** valeurs        |

⚠️ **Il n'y avait pas non plus de repli CSS** : 2 modifieurs sur toute la feuille, tous deux de
badge. Les 26 autres valeurs de `FieldStyle` ne produisaient **rien**, ni branche ni classe — c'est
la mesure qui a décidé lesquelles trois survivaient.

⚠️ `titleField` était le cas le plus net : **18 couches sur 18 l'écrivaient**, et il était déclaré
**trois fois** dans les types du core. Le correctif solde la triplication **et** fait lire la clé —
déplacer une clé morte sans lui donner un lecteur n'aurait rien réglé.

---

## Écarts au CDC source

Le CDC `CDC_plugin-feature-info.md` (v2.2.0, 03/07/2026) a été **consommé** en écrivant cette fiche,
puis **supprimé** du dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                                                 | Ce que dit le code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titre et corps — « Plugin `@geoleaf-plugins/feature-info` »                   | **Capacité in-core.** Le CDC le dit lui-même dans son bandeau de tête, et garde le titre. C'est cette contradiction qui a failli ranger la fiche dans `specs/plugins/`                                                                                                                                                                                                                                                                                                                                                                                                     |
| §3.3 — « Action buttons → dispatch `geoleaf:popup:action` »                   | ✅ **SOLDÉ le 29/07/2026** — le bouton est produit et le signal émis par `renderActionButton()`, dans `render/widget-dispatch.ts`. ⚠️ Cette ligne disait encore « écartés, zéro émission » le 02/08 : **elle contredisait le §Contrat exposé du même fichier**, qui annonce l'émission depuis juillet. Corrigée. ⚠️ Elle a ensuite renvoyé à `render/popup-content.ts:283` jusqu'au 11/08 — **mauvais fichier ET ligne hors bornes**, ce fichier n'en ayant que 197 : le rendu des widgets en avait été extrait. Ancrée sur la fonction, elle ne se périme plus en silence |
| §4.1 — « tableau complet des **14** types »                                   | ✅ **SOLDÉ le 02/08/2026** — le contrat en déclare **24** et le moteur en rend 24, confrontés par une gate de parité. ⚠️ Cette ligne a porté **trois** comptes faux avant d'être résolue : « 16 rendent, `action` écarté » (périmé depuis le bouton d'action), « 14 rendent » (oubliait `hero`), puis « 13 rendent / 4 muets ». Un compteur qu'aucune machine ne confronte se trompe à chaque relecture — c'est l'argument même de la gate                                                                                                                                 |
| §1.1bis — CSS « via `@import` dans `packages/core/src/css/geoleaf-main.css` » | Les cinq feuilles sont importées **par l'installeur**, ce qui les rend élaguables avec la capacité                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| §1.3 — `public-api.ts` « 5 méthodes »                                         | ✅ **Vérifié exact** — `isEnabled`, `close`, `openPopup`, `openSidePanel`, `getConfig` ; `canOpen` s'y ajoute en 3.33.0                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| §2 — le seam kernel et ses deux charges utiles                                | ✅ **Vérifié exact**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| §3.4 — panneau latéral **autonome**, aucune dépendance à `GeoLeaf.POI`        | ✅ **Vérifié exact**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| §1.1bis — glyphe de catégorie avant le titre, opt-in, par seam runtime        | ✅ **Vérifié exact**, sur les trois surfaces                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| §1.1bis — migration cassante des clés héritées de couche                      | ⚠️ **Périmé, et à l'envers.** Le CDC décrivait la migration VERS `capabilities.feature-info` ; c'est ce bloc-là qui est aujourd'hui l'HÉRITÉ. La forme canonique est le bloc **racine** `attributes` (§Configuration), et plus aucune configuration de couche livrée ne porte `capabilities` — `grep -rl '"capabilities"' $(find profiles -name '*_config.json')` ne rend rien. `convert.ts` garde une lecture de repli sur le bloc hérité, et `getConfig` est le seul membre public qui l'expose encore                                                                   |

⚠️ **Et un en-tête du code est périmé, pas le CDC.** `module.ts` explique que le dictionnaire i18n de
l'ancien plugin a été retiré parce que « le seam de lecture `GeoLeaf.I18n.t` n'a jamais été monté
(`packages/core/src/globals/globals.core.ts` n'expose que `{ registerDict, getLabel }`) ». **La parenthèse est au présent et
elle est fausse** : `packages/core/src/globals/globals.core.ts` monte aujourd'hui quatre membres, `t` compris. Mesuré aussi :
les deux clés que le panneau latéral demande **existent dans les six dictionnaires** du core, donc
les libellés **sont** localisés — le repli en dur n'est plus le chemin nominal. Le comportement est
bon, c'est l'explication qui a vieilli.

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le motif de la reclassification, le
détail de ce qui a été **supprimé du core** en absorbant le rendu — dont plusieurs répertoires de
rendu POI découverts morts en tirant le fil —, la raison du passage au seam générique pour le clic
POI, et les alternatives écartées de la table §Décisions.
