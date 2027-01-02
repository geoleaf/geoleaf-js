---
type: spec-plugin
title: timeline — la frise temporelle
plugin_id: timeline
package: "@geoleaf-plugins/timeline"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 46e4487ac
date: 2 janvier 2027
---

# timeline — la frise temporelle

**Type :** plugin · **Paquet :** `@geoleaf-plugins/timeline` ·
**Code :** `packages/plugins/timeline/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : la barre est le bandeau du volet du bas, déclaré par la fonction `timeline.bar`, et ses réglages sont un volet de l'interface, avec la boucle et le retour à maintenant (§La barre). Elle ne pose plus rien au-dessus de la carte. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 27/12/2026 couvre (880749176).** La barre lit dans `--gl-map-right-cover` où finit la carte visible, au lieu de recopier les largeurs du noyau : même place, et toute la carte quand le panneau de droite est épinglé. Non relu : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**.

---

## Périmètre

### Ce que le plugin fait

Une date unique pour toute la carte. Les couches et les fonds déclarent leurs dates dans un bloc `time` ;
une barre, en bas de la carte, va de l'une à l'autre et les joue, avec un fondu. La date se comporte comme
un filtre de plus : elle compose avec ceux de l'utilisateur et n'en écarte aucun.

### Ce qu'il ne fait pas

- **Aucun texte par date** : un clic sur une entité ouvre sa fiche habituelle.
- **Il ne date ni l'adresse d'un GeoJSON, ni un style vectoriel** : la déclaration est refusée, et dite.
- **Il n'enregistre rien** : ni vidéo, ni date dans le lien partagé.
- **Il ne fond ni les étiquettes, ni un cercle dont l'opacité dépend d'une propriété** : ils changent d'un coup.

### Pourquoi un greffon

Une carte sans date n'en paie rien : l'application ne le charge que si une couche ou un fond porte un bloc
`time`. Le cœur a reçu ce qu'un greffon ne peut pas faire seul (§Ce que le noyau apporte).

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                      |
| ------------ | --------------------------- |
| `name`       | `timeline`                  |
| `label`      | `GeoLeaf Timeline`          |
| `requires`   | `[]`                        |
| `optional`   | `[]`                        |
| `namespace`  | `GeoLeaf.Timeline`          |
| `paquet npm` | `@geoleaf-plugins/timeline` |

**Chargé à la demande** par l'application, avant le démarrage, quand le profil déclare une date.

---

## API publique — `GeoLeaf.Timeline`

| Méthode              | Rôle                                                                             |
| -------------------- | -------------------------------------------------------------------------------- |
| `getState()`         | Date montrée, rang, nombre de dates, lecture en cours, vitesse, boucle           |
| `getDates()`         | Toutes les dates, dans l'ordre                                                   |
| `getAxis()`          | Échelle et bornes : `step`, `start`, `end` ; `null` pour ce qui suit les données |
| `setAxis(axis)`      | Les change ; `false` si c'est impossible, et rien ne bouge                       |
| `goTo(date)`         | Va à la date qui contient l'instant ; `false` si c'est impossible ou interrompu  |
| `play()`             | Lance la lecture ; `false` avec moins de deux dates                              |
| `pause()`            | S'arrête sur la date montrée                                                     |
| `setSpeed(speed)`    | 1, 2, 3 ou 4                                                                     |
| `setLoop(isLooping)` | `true` : reprend après la dernière date ; `false` : s'y arrête                   |

La surface publiée fait foi dans `docs/reference/API_SURFACE.txt`, générée. `geoleaf:timeline:change`
annonce chaque changement de date, de nombre de dates ou de lecture, une seule fois.

---

## Dater une couche

`declaration.ts` lit le bloc `time` et refuse, avec sa cause, ce qu'il ne comprend pas ; la couche est alors
dessinée entière. Les mêmes refus sont dans les schémas (`profiles/schemas/`).

| Forme             | Piste                                | À une date                                               |
| ----------------- | ------------------------------------ | -------------------------------------------------------- |
| `field`           | `feature-track.ts`                   | Filtre sur les entités de la date                        |
| `start` et `end`  | `feature-track.ts`                   | Filtre sur les entités présentes                         |
| `from` et `to`    | `period-track.ts`, `image-track.ts`  | Entités : tout ou rien. Images : couche mise en sourdine |
| `columns` et `as` | `column-track.ts`, `column-style.ts` | Le style lit la colonne de la date                       |
| `dates`           | `image-track.ts`                     | L'adresse porte la date, par `{time}` ou par `param`     |
| fonds à période   | `basemap-series.ts`                  | Le fond actif devient celui de la date                   |

**Une date vaut pour toute la période qu'elle nomme** (`time-value.ts`) : `2010` est l'année. Le début d'un
pas de l'axe tombe dans la période d'une entité, ou l'inverse : des couches annuelles et mensuelles
s'accordent. Une date sans fuseau est en temps universel.

**Une entité sans date lisible n'est pas montrée**, et la console en donne le nombre avec un exemple. Une valeur
qui n'est ni un texte ni un nombre en fait partie : elle n'arrête ni sa couche, ni la frise.

**Une date peut s'écrire à partir de maintenant** : `now`, `now-P7D`, `now+PT6H`, dans tout bloc `time` et dans
`start`, `end` et `initialDate`. Elle se lit une fois, à l'ouverture, et tombe au début du pas en temps universel.
Le calcul est dans le cœur (`utils/general/date-from-now.ts`) et le greffon l'appelle (`host.ts`, `fromNow`) :
le cœur écrit la première date d'une adresse, et les deux doivent lire pareil. Le retard d'un service se déclare ; lire
ses dates à chaque ouverture a été écarté, certains catalogues pesant plusieurs mégaoctets.

**Une suite de dates part de l'instant écrit** et en garde l'heure : un pas d'un jour depuis 18 h tombe à 18 h
chaque jour. L'axe commun, lui, suit le calendrier.

**L'axe** (`axis.ts`) réunit les dates des couches **allumées**. `modules.timeline.step` lui donne un pas
régulier ; au-delà d'un plafond de dates, il est exigé. Une couche allumée ou éteinte refait l'axe, et la
date montrée reste.

**Une couche groupée** ne se filtre pas : ses compteurs seraient faux. Sa source reçoit les seules entités
de la date, prises dans celles que le cœur lui a données.

**Une colonne par date** : tant que la date bouge, seul le style change de colonne ; renvoyer les entités
tiendrait la page sur une couche lourde. Au repos, la valeur est écrite sous le nom `as` dans des copies des
entités, pour la table et l'export. La fiche et l'infobulle, elles, sont complétées au clic et au survol,
avant qu'elles ne lisent. L'écriture passe par `GeoLeaf.GeoJSON.updateLayerData` : `Layers.setData`
rejouerait la jointure de la couche à chaque date, sur des entités qui portent déjà ses valeurs.

**Une couche est annoncée avant de tenir ses entités** (`geoleaf:layer:added`), et le cœur ne dit rien
ensuite. Le greffon la relit donc à intervalles croissants, quelques secondes au plus : sans cela, une
couche jointe d'un profil sans thème n'avait pas de frise. Une couche d'images, elle, n'est jamais
annoncée : dans un profil sans thème, la carte dit seulement la fin du chargement différé
(`geoleaf:geojson:deferred-layers-loaded`), et le greffon l'écoute sur elle. De même pour le premier fond : seul un
changement ultérieur est annoncé, et le greffon attend donc sa source (`sourcedata`), une fois.

---

## Configuration

Le greffon lit **une seule branche** du profil, `modules.timeline`, par `src/config.ts`.

| Clé              | Type    | Défaut    | Règle                                                                             |
| ---------------- | ------- | --------- | --------------------------------------------------------------------------------- |
| `enabled`        | booléen | `true`    | `false` : ni barre, ni filtre ; chaque couche est dessinée entière                |
| `initialDate`    | texte   | `"first"` | `first`, `last`, ou une date ; `now` ouvre sur le présent                         |
| `step`           | texte   | `null`    | Durée ISO 8601 d'une seule unité ; sans elle, les dates des couches               |
| `start`          | texte   | `null`    | Première date de l'axe, comprise ; sans elle, celle des couches                   |
| `end`            | texte   | `null`    | Dernière date de l'axe, comprise ; sans elle, celle des couches                   |
| `showSettings`   | booléen | `false`   | Affiche le bouton qui laisse le visiteur changer l'échelle et les bornes          |
| `showNow`        | booléen | `true`    | Marque le présent et dit « Prévision » sur une date à venir, quand l'axe en a une |
| `stepSeconds`    | nombre  | `2`       | Temps passé sur une date à ×1, fondu non compris ; ramené entre 0,5 et 60         |
| `fadeSeconds`    | nombre  | `0.5`     | Au plus la moitié du temps passé sur une date ; ramené entre 0 et 5               |
| `maxWaitSeconds` | nombre  | `10`      | Attente la plus longue d'une source ; ramenée entre 1 et 60                       |
| `loop`           | booléen | `false`   | État du bouton de boucle à l'ouverture                                            |

---

## Le changement de date

`transition.ts` et `plane.ts`. Quatre temps :

1. **Préparer** : les couches qui changent sont copiées sur un second plan, chacune juste au-dessus de son
   original, à une opacité que nul pixel ne montre. Pas à zéro : le moteur sauterait la copie, et la carte
   graphique la découvrirait à la première image du fondu.
2. **Attendre** que tout soit chargé, au plus `maxWaitSeconds`.
3. **Fondre** (`fade.ts`) : la nouvelle date monte, l'ancienne descend de façon que la somme garde l'opacité
   de la couche. Sans cela, une surface translucide s'éclaircirait à mi-chemin.
4. **Échanger** : les couches elles-mêmes sont amenées à la date sous le second plan, qui est retiré dans la
   même image.

- **Seul ce qui change est copié** : un contour d'une seule couleur, coûteux à dessiner, ne l'est pas.
- **En lecture, la date suivante se prépare d'avance.** Tout le reste — filtre, thème, couche allumée — jette
  cette préparation.
- **Le glissement du curseur ne fond pas** : il amène les couches directement.
- **Une carte trop lente coupe le fondu** après quelques images tardives, plutôt que de le montrer haché.
- **Animations réduites** : aucun fondu.

L'horloge (`clock.ts`) demande la date suivante et attend la réponse avant de compter de nouveau : une source
lente allonge une étape et n'en empile aucune. La lecture s'arrête au clic sur une entité et quand l'onglet
est caché.

**La date choisie est gardée** quand toutes les couches datées s'éteignent puis se rallument, ce que fait un
changement de thème. La barre attend 300 ms avant de partir, pour ne pas clignoter.

---

## La barre

`bar.ts`, déclarée à l'interface par `registerPane` avec `isBand` : c'est un bandeau, au pied du volet du
bas. Un autre panneau du bas s'ouvre au-dessus d'elle ; le bouton de fermeture de l'interface la retire. Fermée, elle met la lecture en pause. Au téléphone, elle laisse sa place à une feuille
ouverte et à un outil en cours.

| Fonction       | Genre                 | Onglet sans fichier de menu | Proposée si                                      |
| -------------- | --------------------- | --------------------------- | ------------------------------------------------ |
| `timeline.bar` | Volet du bas, bandeau | Rangée du bas (`bottom`)    | `enabled`, et une couche ou un fond porte `time` |

La barre se montre **une fois**, quand une première couche datée s'allume : refermée par le visiteur, elle ne
revient pas à chaque couche, et le bouton du menu la rouvre. Sans interface, elle reste hors de vue et l'API seule
conduit la date.

Le curseur est un champ `range` : clavier, lecteur d'écran et doigt sans code propre. Son rang est celui de la
date dans l'axe, à intervalles égaux ; `aria-valuetext` dit la date en toutes lettres. Sur un écran étroit, le
curseur passe sous les boutons.

**La boucle** est un bouton à bascule, à côté de la vitesse. Avec `showSettings`, elle passe dans les réglages. Le visiteur l'enfonce ou le relâche
pendant la lecture ; `loop` dit son état à l'ouverture. Sur la dernière date, la suivante préparée d'avance est
jetée ou refaite.

**Le présent** (`presentOn`, dans `axis.ts`) se marque d'un trait dès qu'une date est encore à venir. Ce qui suit est
en tirets, et « Prévision » s'écrit sous la date et se lit dans `aria-valuetext` : jamais par la couleur seule. La date
seule en décide, sans déclaration par couche ; `showNow: false` masque le tout. La ligne de la mention est toujours
là quand l'axe a un avenir : la barre garde sa hauteur pendant la lecture.

**L'échelle et la période** appartiennent au profil. Avec `showSettings`, masqué par défaut, un bouton au calendrier
ouvre ou ferme leur panneau (`axis-panel.ts`, volet `timeline-settings`) : boucle, retour à maintenant quand l'axe a
un avenir, et l'échelle : dates des données, jour,
semaine, mois, trimestre, semestre, année ; début et fin, compris. Le choix s'applique aussitôt, vaut pour la
visite, et « Rétablir » rend les réglages du profil. Un choix impossible (aucune date, fin avant le début, trop de
dates) est refusé avec sa cause, et la carte ne bouge pas. Trimestres et semestres suivent l'année civile, les
semaines commencent le lundi. Un pas montre tout ce que sa période touche : à l'année, douze mois d'événements.
Avec un pas régulier, une borne au-delà des données allonge l'axe ; sans lui, l'axe ne
porte que des dates réelles. Quand les couches d'un thème n'ont aucune date entre les bornes, la frise les montre
toutes et le dit en console.

La vitesse tient en un seul bouton : chaque appui passe à la suivante, et
après ×4 revient à ×1. Six langues.

Une date que rien n'a servie se dit : `watchFailures` suit les sources du second plan, et un message nomme la
couche et la date, une fois par couche. Le guet du cœur ne juge qu'une source entièrement vide.

---

## Ce que le noyau apporte

| Apport                       | Fichier                                          | Pourquoi dans le cœur                                                    |
| ---------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------ |
| Bloc `time` dans les schémas | `profiles/schemas/`                              | Contrat du profil                                                        |
| Adresse à sa première date   | `kernel/basemaps/dated-address.ts`               | Sans le greffon, `{time}` partirait tel quel                             |
| Date à partir de maintenant  | `utils/general/date-from-now.ts`                 | Aucun service ne comprend `now`, avec ou sans le greffon                 |
| Bornes sur toutes les dates  | `kernel/shared/dated-fields.ts`                  | Une couleur doit garder son sens d'une date à l'autre                    |
| `Baselayers.resolveSource`   | `kernel/basemaps/basemap-source.ts`              | Préparer un fond sans le dessiner                                        |
| `setLayerMuted`              | `adapters/maplibre/maplibre-layer-visibility.ts` | Taire une couche sans toucher à son interrupteur, même avant son arrivée |
| `Legend.setLayerMuted`       | `capabilities/legend/legend.ts`                  | La légende ne liste que les couches de la date montrée                   |
| `geoleaf:timeline:change`    | `contracts/event-bus.contract.ts`                | Carte typée des événements                                               |

---

## Démonstrations

| Thème                                         | Forme                           |
| --------------------------------------------- | ------------------------------- |
| `climat-feux-historique` (`profiles/europe/`) | `field`, au mois                |
| `climat-foret` (`profiles/monde/`)            | `columns` et `as`               |
| `climat-crues-paraguay` (`profiles/monde/`)   | `dates`, fixes                  |
| `climat-pluie` (`profiles/monde/`)            | `dates`, à partir de maintenant |
| `territoires-ciel` (`profiles/metropole/`)    | `from` et `to`                  |

---

## Diagrammes

### Architecture

```mermaid
flowchart LR
    P[Profil : bloc time des couches] --> C[Lecture des déclarations]
    C --> A[Axe commun]
    A --> B[Barre]
    A --> H[Horloge de lecture]
    B --> D[Date courante]
    H --> D
    D --> T[Changement de date]
    T --> E[Entités : filtre]
    T --> V[Valeurs : couleur]
    T --> R[Images et fonds]
    E --> M[(Carte)]
    V --> M
    R --> M
    MCP[Serveur MCP] -->|écrit le JSON| P
```

### Une couche datée

```mermaid
classDiagram
    class Couche {
        id
        time
    }
    class Declaration {
        <<une seule forme>>
    }
    class Entites {
        field
        start
        end
        cumulative
        dates
    }
    class Periode {
        from
        to
        cumulative
    }
    class Colonnes {
        columns
        as
        hold
    }
    class Adresse {
        dates
        param
        hold
    }
    class Axe {
        crans
    }
    Couche "1" --> "0..1" Declaration
    Declaration <|-- Entites
    Declaration <|-- Periode
    Declaration <|-- Colonnes
    Declaration <|-- Adresse
    Axe "1" --> "1..*" Declaration : réunit
```

### Un changement de date

```mermaid
sequenceDiagram
    participant U as Barre ou horloge
    participant T as Changement de date
    participant S as Second plan
    participant C as Couche du noyau
    U->>T: aller à la date D
    T->>S: préparer D, opacité nulle
    S-->>T: prêt, ou délai maximal
    T->>S: opacité de 0 à 1
    T->>C: opacité compensée de 1 à 0
    T->>C: passer à la date D
    C-->>T: prête
    T->>C: opacité rendue
    T->>S: retiré
    T-->>U: événement, date affichée
```

### La lecture

```mermaid
stateDiagram-v2
    [*] --> Pause
    Pause --> Lecture: lire
    Lecture --> Attente: date suivante pas prête
    Attente --> Lecture: prête, ou délai maximal
    Lecture --> Pause: pause, clic sur la frise ou une entité, onglet caché
    Attente --> Pause: pause
    Lecture --> Pause: dernière date, sans boucle
    Pause --> Pause: précédent, suivant, clic
```

---

## Preuves

- Unitaires : `src/__tests__/`, sur une carte en mémoire (`fake-map.ts`) ; schémas dans
  `packages/core/__tests__/config/time-schema.test.ts`.
- E2E : `e2e/224-timeline.spec.ts` — boutons, clavier, vitesse, lecture, source lente, date manquante,
  filtre conservé, changement de fond.
- Fluidité : mesurée sur carte graphique, images de plus de 34 ms pendant le fondu. Une couche dont le contour
  est déjà lent à dessiner fond à son propre rythme.

### Essai des mécanismes

Mesuré le 27/12/2026, MapLibre 6.23.1, Chromium sur carte graphique (RTX 5060 portable, 60 images par seconde),
cinq changements de date par cas.

| Cas                       | Mécanisme    | Prêt en (moyenne) | Images > 34 ms |
| ------------------------- | ------------ | ----------------- | -------------- |
| Départements, couleur     | Direct       | 33 ms             | 0 %            |
| Départements, couleur     | Deux plans   | 17 ms             | 0 %            |
| 35 000 polygones, filtre  | Direct       | 45 ms             | 0 %            |
| 35 000 polygones, filtre  | État global  | 32 ms             | 0 %            |
| 35 000 polygones, filtre  | Deux plans   | 37 ms             | 0 %            |
| 35 000 polygones, couleur | Direct       | 100 ms            | 0 %            |
| 35 000 polygones, couleur | Deux plans   | 87 ms             | 0 %            |
| 100 000 points, filtre    | Direct       | 50 ms             | 0 %            |
| 100 000 points, filtre    | Deux plans   | 54 ms             | 0 %            |
| 20 000 points groupés     | Source relue | 17 à 33 ms        | non mesuré     |

- Le filtre direct et l'état global sont rapides, mais ils **coupent net** : aucun ne sait fondre.
- **Sans carte graphique**, le fondu de 35 000 polygones colorés est saccadé (plus de 70 % d'images lentes). Le
  greffon mesure ses images et coupe le fondu quand elles sont trop lentes.
- Un fondu ordinaire fait varier la teinte de ce qui ne change pas (composante verte de 77 à 108). Avec
  l'opacité `u` du nouveau plan et `(1 - u) / (1 - a·u)` pour l'ancien, `a` étant l'opacité du style, elle reste à 77.
- **Une vingtaine de couches changées à la fois** ralentissent la préparation de la date suivante (6 à 8 % d'images
  lentes) ; le fondu, lui, reste fluide.
