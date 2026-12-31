---
type: spec-capacite
title: coordinates — le relevé en temps réel des coordonnées du curseur
capability_id: coordinates
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# coordinates — le relevé en temps réel des coordonnées du curseur

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/coordinates/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : la barre d'état de l'interface adopte le relevé, amarré ou autonome ; le décalage du relevé quand le panneau de filtre s'ouvrait est retiré de la feuille. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 01/10/2026 couvre.** `07a582e2b` touche `lifecycle.ts` : même
> désarmement à la couture de cycle de vie que `scale` (CO-18, écrite avec son commit). Le défaut
> est établi ici par lecture et par test unitaire, pas en navigateur. Relu et inchangé : le reste.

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

Elle affiche la **latitude et la longitude sous le curseur**, mises à jour en continu. Elle
s'**amarre à la barre d'échelle** quand celle-ci est présente, et retombe sinon sur un contrôle
autonome posé sur la carte.

### Ce qu'elle ne fait pas

- **Elle ne projette pas.** Les valeurs affichées sont celles que l'adaptateur fournit dans
  l'événement de déplacement — pas de conversion vers un autre système de référence, pas de format
  sexagésimal.
- **Elle ne réagit pas au clic** : c'est un relevé, pas un outil de saisie. Rien à copier, rien à
  épingler.
- **Elle n'appartient pas à la barre d'échelle**, même quand elle s'y greffe. Voir §Dépendances —
  c'est la particularité de cette capacité, et elle a deux conséquences mesurées.
- **Entre 768 et 1 099 px, la barre d'état ne la montre pas** : elle cède la place au crédit de la carte.
- **Son étiquette vient du dictionnaire** (`coordinates.display`, six langues) : « Lat : …,
  Long : … » en français. Voir §Décisions.

---

## Fonctionnalités

| ID    | Fonctionnalité                                   | Entrée                                                                                | Sortie observable                                                                                                                                                                                                                                                                                                                                                        | Code                                                            |
| ----- | ------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| CO-01 | Montage différé                                  | Événement `geoleaf:app:ready`                                                         | Le relevé apparaît une fois la carte **et** l'UI différée en place — abonnement par `whenAppReady()` : écouteur `{ once: true }` avant le dévoilement, montage immédiat après                                                                                                                                                                                            | `lifecycle.ts` → `init`, `_onAppReady`                          |
| CO-02 | Amarrage à la barre d'échelle                    | `.gl-scale-main-wrapper` présent                                                      | Un séparateur puis `.gl-scale-coordinates` insérés **dans le conteneur de l'échelle**                                                                                                                                                                                                                                                                                    | `coordinates.ts` → `_attachToScaleWrapper`                      |
| CO-03 | Attente de la barre d'échelle                    | Conteneur pas encore dans le DOM                                                      | Un `MutationObserver` sur `document.body` s'amarre dès qu'il apparaît, **puis se déconnecte**                                                                                                                                                                                                                                                                            | `coordinates.ts` → `_createControl`                             |
| CO-04 | Repli autonome après délai                       | Conteneur jamais apparu ; **ou `scale` absente du bundle ou éteinte** (introspection) | Avertissement journalisé puis `.gl-coordinates-display` posé via `addControl` à `position`, puis pris par la barre d'état de l'interface ; `scale` absente ou éteinte : repli **immédiat**, sans attente ni avertissement (3.20.6 ; jusqu'en 3.20.5, 5 s d'attente puis l'avertissement)                                                                                 | `coordinates.ts` → `_createControl`, `_createStandaloneControl` |
| CO-05 | Relevé initial neutre                            | Contrôle créé, curseur pas encore entré                                               | `coordinates.display` avec `--` — `Lat : --, Long : --` en français                                                                                                                                                                                                                                                                                                      | `coordinates.ts`                                                |
| CO-06 | Mise à jour du relevé                            | Déplacement du curseur sur la carte                                                   | `coordinates.display` avec les deux valeurs, arrondies à `decimals`                                                                                                                                                                                                                                                                                                      | `coordinates.ts` → `_onMouseMove`                               |
| CO-07 | **Coalescence sur une frame d'animation**        | Rafale de déplacements                                                                | **Une seule** écriture par frame peinte, sur la **dernière** position vue                                                                                                                                                                                                                                                                                                | `coordinates.ts` → `_onMouseMove`                               |
| CO-08 | Lecture immédiate des coordonnées                | idem                                                                                  | La position est copiée **au moment de l'événement**, jamais relue plus tard                                                                                                                                                                                                                                                                                              | `coordinates.ts` → `_onMouseMove`                               |
| CO-09 | Neutralisation de la propagation (mode autonome) | Interaction sur le contrôle                                                           | Ni pan ni zoom parasite de la carte dessous                                                                                                                                                                                                                                                                                                                              | `coordinates.ts` → `blockMapPropagation`                        |
| CO-10 | Démontage — la frame en attente est annulée      | `destroy()` avec une frame en vol                                                     | Aucune écriture dans un élément déjà retiré                                                                                                                                                                                                                                                                                                                              | `coordinates.ts` → `destroy`                                    |
| CO-11 | Démontage — le délai d'attente est annulé        | `destroy()` avant l'expiration du délai                                               | Le contrôle **n'est pas reconstruit** sur une instance détruite                                                                                                                                                                                                                                                                                                          | `coordinates.ts` → `destroy`                                    |
| CO-12 | Démontage — l'observateur est déconnecté         | `destroy()` pendant l'observation                                                     | Plus aucune tentative d'amarrage                                                                                                                                                                                                                                                                                                                                         | `coordinates.ts` → `destroy`                                    |
| CO-13 | Démontage — écouteur de carte détaché            | `destroy()`                                                                           | `off("mousemove", …)` sur la **même référence liée** que celle passée à `on`                                                                                                                                                                                                                                                                                             | `coordinates.ts` → `destroy`                                    |
| CO-14 | Aucune exception ne remonte                      | Carte absente, DOM indisponible                                                       | Message dans `Log.error`, la méthode rend la main — chaque méthode publique est enveloppée d'un `try/catch`                                                                                                                                                                                                                                                              | `coordinates.ts`                                                |
| CO-15 | Déclaration introspectable                       | —                                                                                     | `getAllCapabilities()` la liste, `getCapabilitySchema("coordinates")` rend son schéma sans `loader`                                                                                                                                                                                                                                                                      | `coordinates-capability.ts`                                     |
| CO-16 | Démontage — le séparateur est retiré             | `destroy()` après un amarrage                                                         | Aucun `div.gl-scale-separator` orphelin ne subsiste dans le conteneur de l'échelle                                                                                                                                                                                                                                                                                       | `coordinates.ts` → `_attachToScaleWrapper`, `destroy`           |
| CO-17 | Montage idempotent                               | Deux `init()` consécutifs                                                             | Un seul séparateur et un seul relevé — `init()` démonte avant de remonter                                                                                                                                                                                                                                                                                                | `coordinates.ts` → `init`                                       |
| CO-18 | **Désarmé au `Core.destroy()`**                  | `Core.destroy()` avant `geoleaf:app:ready`                                            | L'abonnement est retiré par la couture de cycle de vie et la carte oubliée : le relevé ne se monte pas sur une carte détruite, et un nouvel `init()` réarme. Seulement désarmé : l'adaptateur est déjà détruit quand la couture joue (3.13.1). ⚠️ Même forme que l'échelle, où le défaut a été mesuré en navigateur ; ici il est établi par lecture et par test unitaire | `lifecycle.ts` → `_disarmOnDestroy`                             |

⚠️ **CO-07 et CO-11 sont les deux lignes à ne pas simplifier.** La première est une optimisation
dont le mécanisme est contre-intuitif (voir §Décisions) ; la seconde répare un défaut réel — le délai
de repli, s'il n'était pas annulé, se déclenchait **après** le démontage, constatait l'absence
d'élément que le démontage venait de provoquer, et **reconstruisait le contrôle sur une instance
morte**. Deux tests visent nommément ce scénario.

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/coordinates/`.

---

## Configuration

Bloc `modules.coordinates` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre  | Type      | Défaut         | Où c'est lu                                                                                                       |
| ---------- | --------- | -------------- | ----------------------------------------------------------------------------------------------------------------- |
| `enabled`  | `boolean` | `true`         | `config.ts` → `getCoordinatesConfig()`, **résolu selon le pointeur** ; gate opt-out, revérifié par `lifecycle.ts` |
| `position` | `string`  | `"bottomleft"` | `coordinates.ts` → `_createStandaloneControl`. **N'a d'effet qu'en mode autonome** — voir ci-dessous              |
| `decimals` | `number`  | `6`            | `constants.ts` → `DEFAULT_COORDINATES_DECIMALS`, appliqué par `_onMouseMove`                                      |

### `position` ne s'applique qu'au repli

C'est le piège de configuration de cette capacité : lorsqu'elle s'amarre à la barre d'échelle — le
cas normal —, **`position` est ignorée**, puisque l'emplacement est celui du conteneur d'accueil. Elle
l'est aussi dans l'interface, dont la barre d'état prend le relevé où qu'il soit posé.
Elle ne gouverne que le contrôle autonome (CO-04). Le schéma le dit par « standalone fallback », et
c'est à lire littéralement.

### Gate opt-out, vérifié deux fois

`enableWhenAbsent: true` — la capacité est **active par défaut**, ce qui préserve le comportement
d'avant la migration de l'ancien drapeau `ui.showCoordinates`. Contrairement à
[`theme-toggle`](theme-toggle.md), les deux étages **disent la même chose** ici : le gate de
déclaration et le gate du cycle de vie lisent tous deux la configuration fusionnée. Le second n'est
pas redondant : il revérifie `enabled !== false` sur la configuration résolue selon le pointeur
(ci-dessous), que le gate de déclaration ne résout pas.

### Au doigt, un `enabled` absent ne monte rien

Le relevé ne suit que `mousemove` : sous `(pointer: coarse)`, il affichait « Lat : --, Lng : -- »
en permanence, sur la cible déclarée du produit. Depuis 3.4.0 (décidé le 13/09/2026),
`getCoordinatesConfig()` résout `enabled` : **absent**, il vaut `true` sur un pointeur fin et
`false` sous un pointeur grossier ; `true` monte le relevé partout ; `false` le retire partout. Sans
`matchMedia`, l'absent reste `true`. Cela ne tient que parce que le `configSchema` n'injecte aucun
défaut dans la configuration courante : le bloc brut distingue encore une clé absente d'un `true`.

⚠️ Le gate de déclaration, lui, ne regarde que la clé brute : la capacité reste **enregistrée** au
doigt, et l'introspection la dit active. C'est le montage que la résolution retient.

### Les trois copies du nombre de décimales

`constants.ts` existe pour la même raison que chez [`branding`](branding.md) et
[`cluster`](cluster.md) : le nombre de décimales vivait en littéral nu à **trois** endroits qui
doivent s'accorder — les options du contrôle, les défauts du lecteur, et le schéma d'introspection.
Il est désormais importé par les trois, donc la valeur **annoncée** et la valeur **appliquée** sont
identiques par construction.

---

## Contrat exposé

### API publique

`GeoLeaf.Coordinates`, construit par `public-api.ts` → `buildPublicApi()`, monté par `install.ts` →
`registerGlobals(gl)`, re-exporté par la façade ESM `src/api/geoleaf.coordinates.ts`.

Sa forme est **le contrôle runtime augmenté** (`Object.assign`), comme [`branding`](branding.md) :
`CoordinatesPublicApi = CoordinatesControl & CoordinatesReadApi`.

| Membre               | Origine            | Rend / fait                                                              |
| -------------------- | ------------------ | ------------------------------------------------------------------------ |
| `init(map, options)` | contrôle           | Monte le relevé (appelé par le cycle de vie, pas par l'intégrateur)      |
| `destroy()`          | contrôle           | Démonte et annule tout ce qui est en vol                                 |
| `isEnabled()`        | helper de capacité | `true` quand `enabled`, résolu selon le pointeur, n'est pas `false`      |
| `getConfig()`        | helper de capacité | Le bloc `modules.coordinates` fusionné sur les défauts, `enabled` résolu |

⚠️ **`isEnabled()` teste `!== false`**, comme [`cluster`](cluster.md) : c'est la traduction fidèle
d'un gate opt-out. Les capacités opt-in de ce palier testent `=== true`. Ne pas aligner les deux
formes.

Les membres internes du contrôle (`_map`, `_frameHandle`, `_wrapperObserver`…) sont dans le type
parce que le contrôle est un objet littéral qui y accède par `this` — ils ne sont pas une surface
d'intégrateur.

Typage publié : `src/global.d.ts`, section des capacités (`Coordinates?:` →
`CoordinatesPublicApi`). Ne pas citer de numéro de ligne pour ce fichier.

### Événements

| Événement           | Sens                             | Rôle                                                                                                                                                        |
| ------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:app:ready` | **écouté**, par `whenAppReady()` | Déclenche le montage — préserve le moment historique du montage différé. `{ once: true }` avant le dévoilement, montage immédiat si l'`init()` arrive après |
| `mousemove`         | **écouté sur l'adaptateur**      | La source du relevé. Détaché au démontage sur la même référence liée                                                                                        |

La capacité **n'émet aucun événement du bus**.

---

## Décisions de conception

| Décision                                                        | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Alternative écartée                                                                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Coalescence sur une frame, en gardant la DERNIÈRE position**  | Le moteur émet les déplacements aussi vite que le pointeur les rapporte, mais l'affichage ne peut changer qu'une fois par frame peinte : les écritures supplémentaires sont **invisibles par construction**. Garder la dernière position est ce qui laisse le relevé sur le curseur réel                                                                                                                                                                                                              | Une limitation « au premier événement » — elle figerait le relevé sur une position périmée jusqu'à la frame suivante |
| **Copier les coordonnées au moment de l'événement**             | L'objet d'événement est **recyclé** par le moteur : le relire dans la frame donnerait une autre position que celle qui a déclenché l'écriture                                                                                                                                                                                                                                                                                                                                                         | Conserver la référence à l'événement                                                                                 |
| **Amarrage à la barre d'échelle plutôt qu'un contrôle propre**  | Les deux relevés occupent le même coin et se lisent ensemble ; deux contrôles empilés se disputeraient la place                                                                                                                                                                                                                                                                                                                                                                                       | Un contrôle indépendant systématique                                                                                 |
| **Observateur de mutations plutôt qu'un délai fixe**            | L'ordre de construction n'est pas garanti : un délai arbitraire serait soit trop court, soit inutilement lent                                                                                                                                                                                                                                                                                                                                                                                         | Un `setTimeout` d'attente                                                                                            |
| **Un délai de sécurité malgré l'observateur**                   | Si la barre d'échelle n'est **jamais** montée (capacité absente du preset), l'observateur attendrait indéfiniment et le relevé n'apparaîtrait pas du tout                                                                                                                                                                                                                                                                                                                                             | Attendre sans limite                                                                                                 |
| **Le délai et l'observateur sont mémorisés pour être annulés**  | Sans cela, le délai se déclenche **après** le démontage, voit l'élément que le démontage vient de retirer, et **reconstruit le contrôle sur une instance morte**. Le défaut a existé ; deux tests le verrouillent                                                                                                                                                                                                                                                                                     | Ne garder aucune poignée                                                                                             |
| **Montage sur `geoleaf:app:ready`, pas à l'`init()` du module** | Le relevé a besoin de l'UI différée — dont la barre d'échelle. L'abonnement passe par `whenAppReady()` : il capte l'événement encore à venir, et monte aussitôt s'il est passé. 🛑 Cette case disait « l'événement est asynchrone par rapport à l'initialisation des modules, donc s'abonner pendant l'`init()` suffit à le capter » — faux sur un profil **sans thème par défaut**, où il partait de l'`init()` de `ui`, dépilé avant ce module, et le relevé ne montait jamais (signalé sur 3.10.3) | Monter directement — l'amarrage échouerait presque toujours et le repli s'appliquerait par défaut                    |
| **Dépendance sur `geojson`, pas sur `ui`**                      | Le rang place le module dans la vague tardive, avant `theme-engine`, qui émet l'événement sur le chemin thémé ; c'est le même choix que `labels` et `theme-selector`. Ce rang ne suffisait pas sur un profil sans thème par défaut (ligne précédente) ; `whenAppReady()` ne dépend plus de lui                                                                                                                                                                                                        | Dépendre de l'UI — l'abonnement arriverait après le tir                                                              |
| **Étiquette tirée du dictionnaire**                             | `coordinates.display`, à deux positions (`{0}` latitude, `{1}` longitude), dans les six langues. Elle était écrite en dur (`Lat: …, Lng: …`), au motif que les abréviations se lisent pareil partout : c'était faux en français (« Lng » n'y est pas une abréviation) et un lecteur d'écran lisait l'anglais sous toute langue. Changé en 3.23.0, avec l'exigence de l'i18n de toute chaîne d'interface                                                                                               | Garder les abréviations anglaises en dur — un seul site hors du dictionnaire, lu faux en cinq langues                |
| **Chaque méthode publique enveloppée d'un `try/catch`**         | Un relevé informatif ne doit jamais empêcher la carte de fonctionner                                                                                                                                                                                                                                                                                                                                                                                                                                  | Laisser remonter                                                                                                     |
| Pas de `loader`                                                 | Inline avec le bundle UI ; le gate de configuration décide                                                                                                                                                                                                                                                                                                                                                                                                                                            | Un `import()` paresseux                                                                                              |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `CoordinatesModule` : `id = "coordinates"`, `dependencies = ["geojson"]`.
L'adaptateur reçu à l'`init()` est **capturé** puis utilisé au moment du montage, pas
immédiatement — c'est ce qui permet de différer sans perdre la poignée de carte.

Sa position dans `presets/manifest.full.ts` est celle du lot des contrôles de carte simples.

### ⚠️ Le couplage avec `scale` — et il va dans les deux sens

C'est la particularité de cette capacité, et elle n'est déclarée dans aucun `dependencies` :

| Sens                                           | Fait mesuré                                                                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `coordinates` **écrit dans** le DOM de `scale` | Elle insère un séparateur et son élément de relevé **dans `.gl-scale-main-wrapper`**, un conteneur qu'elle ne possède pas       |
| `coordinates` **dépend du CSS de** `scale`     | La classe `gl-scale-separator` qu'elle crée est **stylée par `capabilities/scale/css/scale.css`**, jamais par sa propre feuille |

Conséquence : une entrée qui embarque `coordinates` **sans** [`scale`](scale.md) obtient le repli
autonome (CO-04) tout de suite — l'introspection dit `scale` absente, rien ne s'attend —, mais si l'amarrage a lieu, le
séparateur n'a pas de style. Le couplage est **implicite** : rien ne le déclare, aucune gate ne le
vérifie.

✅ **Le séparateur est retiré au démontage depuis le 17/08/2026**. `destroy()`
retire l'élément de relevé, son `div.gl-scale-separator`, et détache tout ce qui est en vol.
La référence du séparateur est tenue par une variable de **portée module** — pas un champ de
l'objet, qui ferait bouger la surface publique gelée pour un détail d'implémentation.

⚠️ **Ce paragraphe décrivait le défaut au présent, et il était exact** : `destroy()` ne retirait
pas le séparateur, et un cycle démontage → remontage en accumulait un de plus à chaque passage.

✅ **Une fuite JUMELLE a été trouvée en corrigeant celle-ci, et elle était pire** : `init()`
n'avait **aucun garde de ré-entrance**. Deux `init()` consécutifs empilaient deux séparateurs
**et** deux éléments de coordonnées, dont les premiers devenaient **inatteignables** —
`_coordsElement` était écrasé, donc `destroy()` ne pouvait plus les retirer du tout. `init()`
démonte désormais avant de remonter.

📌 **Onze tests de la capacité passaient sans une seule assertion sur le séparateur** : le
comportement fautif n'était attesté par rien, ce qui est exactement la configuration où un
défaut survit à toutes les relectures. Deux tests le tiennent maintenant, écrits AVANT le
correctif et vus rouges (2 séparateurs orphelins, 2 contrôles empilés).

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

Deux accès kernel : `kernel/config/config-primitives.js`, **exception nommée par la règle**, et le
baril de médiation `kernel/shared/index.js` (`whenAppReady`, depuis le 26/09/2026). Le
reste passe par `utils/` : `utils/log`, `utils/general/dom-helpers` (`domCreate`),
`utils/general/helpers-namespace` (les enveloppes de frame d'animation, qui retombent sur un
délai quand l'environnement n'a pas de `requestAnimationFrame`), et
`utils/controls/propagation-blocker`.

⚠️ **Deux fichiers d'aides, aux noms voisins** : `utils/general/dom-helpers` fournit `domCreate`,
`utils/general/helpers-namespace` fournit `Helpers` et ses enveloppes de frame. Le code le signale
sur place, parce que la confusion est facile.

### Contrats

`contracts/map-adapter.contract.js` — `GeoLeafControl`, `GeoLeafLatLng`. Comme
[`branding`](branding.md), la capacité ne consomme du contrat que ce dont elle a besoin, via un type
**structurel** local (`types.ts` → `CoordinatesMapLike` : `on`, `off`, `addControl`). Elle ne touche
jamais MapLibre directement.

**Aucun seam**, et **aucune référence à un plugin** — règle `no-plugin-in-core`, vérifiée par
`scripts/verify-core-standalone.cjs`.

### Frontière côté CSS

`css/coordinates.css`, sous `@layer gl.capabilities`, tirée par `install.ts` — donc elle se
tree-shake avec le code. Elle ne style **que** le mode autonome (`.gl-coordinates-display`,
`.gl-coordinates__content`) ; le mode amarré est habillé par la feuille de `scale`, comme dit
ci-dessus. Les variables de thème viennent de `css/geoleaf-theme.css`, chargée plus tôt dans la
cascade — la feuille ne les réimporte pas.

⚠️ **Et il y a un SECOND couplage CSS, avec `branding`.** En mode autonome, sur une page sans
l'interface, le relevé est un enfant direct de `.maplibregl-ctrl-bottom-left`, un conteneur partagé dont
`packages/core/src/capabilities/branding/css/branding.css` **possède la mise en page** : son en-tête
le dit sur place (« owns the LAYOUT of `.maplibregl-ctrl-bottom-left`, a container it SHARES with
legend, scale and coordinates »). Dans l'interface, la barre d'état adopte l'échelle et son relevé, ou
le relevé autonome (`kernel/ui/shell/status-bar.ts`) ; sur téléphone, elle les montre dans les
réglages.
