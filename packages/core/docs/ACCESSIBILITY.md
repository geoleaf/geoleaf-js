---
title: "GeoLeaf — accessibility guide for integrators"
description: "What GeoLeaf does for keyboard, screen-reader and zoom users, what stays yours to do, and how to write the accessibility statement of your service."
---

# GeoLeaf — accessibility guide for integrators

> Legal basis: French law no. 2005-102 of 11 February 2005, decree no. 2019-768 of 24 July 2019
> (RGAA 4.1.2); European Accessibility Act (directive 2019/882) through EN 301 549.
> Applies to: `@geoleaf/core` **v4.x**, the `@geoleaf-plugins/*` packages and the application
> shell (`apps/geoleaf-app`).

This guide says what GeoLeaf does for a keyboard user, a screen-reader user and a user who zooms
or respaces text; what stays yours to do; which settings undo part of it; and how to write the
accessibility statement of a service built on GeoLeaf.

---

## Conformance status

**No conformance rate is published for version 4.** Its interface replaces the one the last audit covered, and
the full RGAA 4.1.2 grid has not been played on it. The target is WCAG 2.2 level AA, which covers
RGAA 4.1.2 (WCAG 2.1 AA) and both versions of EN 301 549. What is held on version 4 is what the
tests named in this guide check: every surface is scanned by axe, opened from the keyboard, and
checked at 200 %, at 320 px and with spaced text.

The audit of version 3, played on 2026-12-05 and 2026-12-06, is in the changelog of this page. Its result
cannot be quoted for version 4, nor for a service built on it. Its method, and what it left open:

- **Not met: RGAA 13.3.** The PDF the print plugin exports is an image of the map, with no
  accessible version. Declared as a disproportionate burden: the entity list of the application
  carries the same information, accessibly. Version 4 has not changed it.
- **It was played without a real screen reader.** Names, roles, states and announcements were
  checked in the accessibility tree of Chromium, by the keyboard and by the end-to-end tests
  named below.
- **Sample**: thirteen states of the shipped application, on the demonstration profile of the
  time (since withdrawn), desktop 1440 × 900, light and dark themes — start (shell, toolbar, map);
  entity list, card, gallery; filters and proximity; layers, legend, themes; share, messages,
  language, geolocation; table; print; login; offline; editor and forms; measure; route, guidance,
  address search; isochrones and position sharing. The login window and the editor were played
  against a backend.
- **Test environment**: Chromium and WebKit (Playwright 1.62.1) on Linux; 200 % page zoom,
  320 CSS px reflow and text spacing on every opened surface.
- **Tools**: axe-core 4.13.0, the Nu Html Checker 26.11.28, Chromium's accessibility tree, the
  keyboard alone, the contrast gate of the repository.

**Version 4 has been listened to with a real screen reader**, on 2026-12-29 and 2026-12-30: NVDA 2026.3.2
with Chrome 159 on Windows 11, in French, on thirteen states of the shipped application and the
demonstration profile. A script sent the keys and kept every sentence NVDA spoke, and each one was
read against what the screen showed. What was wrong is corrected, and listed in the changelog.
NVDA with Firefox and VoiceOver are not tested.

A library is not conformant on its own: RGAA and the EAA bind the **service** that uses it. What
GeoLeaf owes you is components that are accessible in their default configuration, an accessible
application shell, and this statement of what it does and what stays yours.

---

## What GeoLeaf does, criterion by criterion

"Held by" names the test that fails if the behaviour regresses. A row without one says so: it was
checked by hand, and nothing guards it.

Test paths are those of the GeoLeaf repository: `e2e/` runs on the built bundle in a real
browser; `packages/*/__tests__/` and `packages/*/src/__tests__/` are unit tests; `scripts/` are
static gates.

### Perceivable

| WCAG 2.2              | RGAA 4.1.2 | What GeoLeaf does                                                                                                                                                                                                                       | Held by                                                                                                     |
| --------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1.1.1 Non-text        | 1.1, 1.2   | The map has a textual alternative: the list of the entities in view, grouped by layer, filtered like the map (`map-access` capability). The table plugin is a second one. Gallery and viewer images carry translated alternatives.      | `e2e/113-map-access-keyboard.spec.ts`, `e2e/114-core-keyboard-journeys.spec.ts`                             |
| 1.3.1 Structure       | 9.1, 11.x  | The shell has one level-one heading and a named `main`; panels and dialogs are named; tables carry a caption and `aria-sort`; form groups have a legend; a required field says « required » in words.                                   | `e2e/117-app-shell.spec.ts`, `e2e/115-form-plugins-keyboard.spec.ts`, `e2e/112-a11y-surfaces.spec.ts` (axe) |
| 1.4.1 Use of colour   | 3.1        | Every state (active, selected, checked, pressed) is also shown by an outline, a weight or an icon.                                                                                                                                      | None — checked on captures, light and dark                                                                  |
| 1.4.3 Contrast        | 3.2        | Text on the accent and the accent used as text reach 4.5:1 in every theme and palette the core declares.                                                                                                                                | `scripts/verify-css-accent-contrast.cjs`; axe `color-contrast` in `e2e/112-a11y-surfaces.spec.ts`           |
| 1.4.4 Resize text     | 10.4       | At 200 % page zoom (720 × 450 CSS px for a 1440 × 900 screen), no control and no text of an opened surface is lost.                                                                                                                     | `e2e/118-reflow-and-spacing.spec.ts`                                                                        |
| 1.4.10 Reflow         | 10.11      | At 320 × 256 CSS px (1280 px at 400 %), nothing scrolls sideways and every control of an opened surface can be reached. Data tables, and the table panel's toolbar kept in view, are the two-dimensional content the criterion exempts. | `e2e/118-reflow-and-spacing.spec.ts`                                                                        |
| 1.4.11 Non-text       | 3.3        | Focus rings, state indicators and field borders reach 3:1 against their ground, in both themes and every palette.                                                                                                                       | `scripts/verify-css-accent-contrast.cjs`                                                                    |
| 1.4.12 Text spacing   | 10.12      | With the criterion's spacings laid over the page, no text that fitted before is cut.                                                                                                                                                    | `e2e/118-reflow-and-spacing.spec.ts`                                                                        |
| 1.4.13 Hover or focus | 10.13      | Tooltips and popups can be dismissed with Escape, stay while hovered, and stay until moved away from.                                                                                                                                   | `packages/core/__tests__/capabilities/feature-info/tooltip.test.ts`                                         |

### Operable

| WCAG 2.2                  | RGAA 4.1.2 | What GeoLeaf does                                                                                                                                                                                                                                                | Held by                                                                                                                                                                                                                           |
| ------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1.1 Keyboard            | 7.3, 12.x  | The map is operable from the keyboard: entity list, opening an entity, a pointer moved with the arrows or given typed coordinates. Every plugin that takes input on the map (drawing, measuring, print extent, isochrone origin, route steps) uses that pointer. | `e2e/113-map-access-keyboard.spec.ts`, `e2e/114-core-keyboard-journeys.spec.ts`, `e2e/115-form-plugins-keyboard.spec.ts`, `e2e/116-map-input-plugins-keyboard.spec.ts`                                                            |
| 2.1.2 No keyboard trap    | 12.14      | Every modal holds the focus and lets it go: Escape closes it, and the focus returns to what opened it.                                                                                                                                                           | `e2e/94-focus-trap.spec.ts`, `e2e/115-form-plugins-keyboard.spec.ts`                                                                                                                                                              |
| 2.1.4 Character keys      | 12.10      | The single-key shortcuts of the measure plugin (Space, C) act only when the map itself has the focus.                                                                                                                                                            | `packages/plugins/measure/src/__tests__/tool-distance.test.ts`, `tool-polygon.test.ts`                                                                                                                                            |
| 2.2.1 Timing              | 13.1       | An error message stays until it is closed; any other message stops its clock while hovered or focused. Five minutes before a session ends for good, the connector says so and offers to extend it.                                                               | `packages/core/__tests__/capabilities/toast-renderer/toast-timing-a11y.test.ts`, `packages/plugins/connector/src/__tests__/connector-a11y.test.ts`                                                                                |
| 2.3.3 Motion              | 13.8       | Animations stop under `prefers-reduced-motion`.                                                                                                                                                                                                                  | `packages/core/__tests__/guards/reduced-motion-floor.guard.test.ts`                                                                                                                                                               |
| 2.4.3 One stop per bar    | 12.8       | The tabs, the ribbon and the bottom band are one Tab stop each: the arrows, Home and End move inside. What does not fit goes to a « More » list.                                                                                                                 | `packages/core/__tests__/ui/shell-bars.test.ts`, `e2e/121-tab-order-follows-layout.spec.ts`                                                                                                                                       |
| 2.4.1 Bypass blocks       | 12.7       | The shell's first focusable element is a skip link to the map, visible when focused.                                                                                                                                                                             | `e2e/117-app-shell.spec.ts`                                                                                                                                                                                                       |
| 2.4.2 Page titled         | 8.5, 8.6   | The shell's `<title>` is the profile's title.                                                                                                                                                                                                                    | `e2e/117-app-shell.spec.ts`                                                                                                                                                                                                       |
| 2.4.3 Focus order         | 12.8       | A dialog opens on its first control and gives the focus back on closing; a list that reorders keeps the focus on the moved row; tabbing down a long table keeps the focus on its rows as they are rebuilt.                                                       | `e2e/94-focus-trap.spec.ts`, `e2e/115-form-plugins-keyboard.spec.ts`, `e2e/116-map-input-plugins-keyboard.spec.ts`                                                                                                                |
| 2.4.7 Focus visible       | 10.7       | A real outline on `--gl-color-focus-ring`, with a `forced-colors` fallback for Windows high contrast.                                                                                                                                                            | Outline colour: `scripts/verify-css-accent-contrast.cjs`. High contrast: none — checked by hand                                                                                                                                   |
| 2.4.11 Focus not obscured | —          | A focused control is never under another surface: the bars of the interface stand around the map, not over it, an open pane takes its own room beside the map from 1100 px, and a phone shows one pane at a time.                                                | `e2e/113-map-access-keyboard.spec.ts`, `e2e/116-map-input-plugins-keyboard.spec.ts`, `e2e/119-focus-not-obscured.spec.ts`                                                                                                         |
| 2.5.7 Dragging            | —          | Every drag has a single-pointer alternative: pan buttons in the keyboard pointer's panel and a compass that resets a turned view, move up and down buttons in reorderable lists, two points instead of a drag for a rectangle or a circle.                       | `packages/core/__tests__/capabilities/map-access/pick-point.test.ts`, `view-compass.test.ts`; `packages/libs/host-runtime/src/__tests__/reorderable-list.test.ts`; `packages/plugins/measure/src/__tests__/tool-keyboard.test.ts` |
| 2.5.8 Target size         | —          | Pointer targets are 24 × 24 CSS px, or spaced so that a 24 px circle on each touches no other. Under a finger (`pointer: coarse`), 44 × 44 px, except the boxes of a table and a radio beside its text.                                                          | axe `target-size` in `e2e/112-a11y-surfaces.spec.ts`; the full rule in `e2e/118-reflow-and-spacing.spec.ts`; 44 px in `e2e/235-finger-size.touch.spec.ts`                                                                         |

### Understandable

| WCAG 2.2                   | RGAA 4.1.2 | What GeoLeaf does                                                                                                                                                                                             | Held by                                                                                                    |
| -------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 3.1.1 Language of page     | 8.3        | The resolved language is written to `<html lang>` (unless `ui.syncDocumentLang` is `false`).                                                                                                                  | `packages/core/__tests__/i18n/i18n.test.ts`, `e2e/117-app-shell.spec.ts`                                   |
| 3.1.2 Language of parts    | 8.7        | The map's root always carries the map's language as `lang`, so a map embedded in a page of another language is read with the right phonetics. Each language name in the language list carries its own `lang`. | `packages/core/__tests__/i18n/i18n.test.ts`, `e2e/117-app-shell.spec.ts`                                   |
| 3.2.2 On input             | 7.5        | In the profile and language selectors, the arrow keys open the list: nothing is chosen, and the page does not reload, before Enter.                                                                           | `packages/core/__tests__/ui/shell-bars.test.ts`                                                            |
| 3.3.1 Error identification | 11.10      | A refused field is marked `aria-invalid` and described by its message: login, route step, attribute form.                                                                                                     | `e2e/115-form-plugins-keyboard.spec.ts`, `packages/plugins/connector/src/__tests__/connector-a11y.test.ts` |
| 3.3.2 Labels               | 11.1, 11.2 | Every field has a name in the active language; a placeholder is never its only name.                                                                                                                          | axe in `e2e/112-a11y-surfaces.spec.ts`; `scripts/check-hardcoded-ui-labels.cjs`                            |

### Robust

| WCAG 2.2              | RGAA 4.1.2 | What GeoLeaf does                                                                                                                                                                                                   | Held by                                                                                                                                   |
| --------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1.2 Name, role      | 7.1        | Every control has a role, a name and a state. Names come from dictionaries in six languages (fr, en, es, pt, it, de); no interface word is written straight into the code.                                          | axe in `e2e/112-a11y-surfaces.spec.ts` (every surface opened, desktop and phone, light and dark); `scripts/check-hardcoded-ui-labels.cjs` |
| 4.1.3 Status messages | 7.5        | Results, counts and changes of state are said through two live regions the core creates empty at boot, one polite and one assertive, shared by every plugin and rate-limited, so the same sentence is not repeated. | `packages/libs/host-runtime/src/__tests__/announce.parity.test.ts`; the announcement steps of `e2e/113` to `e2e/116`                      |

### Known limits

- **One screen reader has been tested**: NVDA with Chrome, in French. Firefox, JAWS, VoiceOver and
  TalkBack are not.
- **The exported PDF** is an image of the map (RGAA 13.3, disproportionate burden): the entity list
  and the table carry its information in the application.
- **Windows high contrast** is handled by `forced-colors` rules, checked by hand in an emulation,
  not on a real Windows display.
- **The table plugin** has no arrow-key navigation between rows: each row is a Tab stop.

---

## What stays your responsibility

### Your page, when you do not use the shell

The shell (`apps/geoleaf-app`) does the following. A page of your own that mounts GeoLeaf must do
it too:

| Item              | What to do                                                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page language     | Set `<html lang>` yourself. If your page already owns it, set `ui.syncDocumentLang` to `false`: GeoLeaf then leaves `<html>` alone, and the map's root still says the map's language. |
| Skip link         | Make the first focusable element of the page a link to the map's container, visible when it has the focus.                                                                            |
| Level-one heading | Give the page one `<h1>` that says which map this is (it may be visually hidden).                                                                                                     |
| Page title        | Write the `<title>` from the profile: `GeoLeaf.Config.getActiveProfile()` gives `displayLabel`, else `label`, once `geoleaf:app:ready` has fired.                                     |
| Landmarks         | Put the map in a named `main`, or in a region named by the heading.                                                                                                                   |

The shell's own way of doing it is in `apps/geoleaf-app/index.html` and `apps/geoleaf-app/init.js`.

### Your content

| Item                                      | Why                                                                                                                                                               |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rich popups (HTML written in the profile) | The content comes from the profile; its structure, its labels and its text alternatives are the profile's.                                                        |
| Layer and field names                     | They are read aloud as written: a layer called « lyr_03 » is announced « lyr_03 ».                                                                                |
| Images of entities                        | Their alternative text comes from the data, or from the field the profile names for it.                                                                           |
| Colours of your own themes                | A theme or palette of your own must keep 4.5:1 for text and 3:1 for focus rings, states and borders: the contrast gate only knows the palettes the core declares. |

### Your statement

The accessibility statement is the service's own. The two templates below are a starting point.

---

## Settings that undo part of it

| Setting                                                                                                           | What it takes away                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules.map-access.enabled: false`, or a bundle without the `map-access` capability                              | The keyboard access to the map: the entity list, the keyboard pointer and its pan buttons, the compass. Every plugin that takes input on the map falls back to the pointer only. |
| `modules.table.showButton: false`                                                                                 | The table, a second textual alternative to the map.                                                                                                                              |
| `modules.legend.enabled: false`, with layers told apart by colour only                                            | The only text that says what each colour means (1.4.1).                                                                                                                          |
| `ui.syncDocumentLang: false`, without setting `<html lang>` yourself                                              | The page's language (3.1.1). The map's root still carries its own.                                                                                                               |
| `GeoLeaf.Notifications.init({ durations: { error: … } })`, `persistent: false` or a short `duration` on a message | The time to read it (2.2.1): an error then fades.                                                                                                                                |
| `modules.toast-renderer.enabled: false`                                                                           | The visible messages.                                                                                                                                                            |

---

## Accessibility statement templates

Replace every `[…]`. Keep only the sections that apply to your service.

### French — format RGAA

```text
Déclaration d'accessibilité

[Nom de l'organisme] s'engage à rendre son service [nom du service] accessible, conformément à
l'article 47 de la loi n° 2005-102 du 11 février 2005.

Cette déclaration d'accessibilité s'applique à [adresse du service].

État de conformité

[Nom du service] est [totalement | partiellement | non] conforme avec le référentiel général
d'amélioration de l'accessibilité (RGAA), version 4.1.2, en raison [des non-conformités | des
dérogations] énumérées ci-dessous.

Résultats des tests

L'audit de conformité réalisé par [organisme ou personne] révèle que [taux] % des critères du
RGAA version 4.1.2 sont respectés.

Contenus non accessibles

Non-conformités :
- [critère — description — page ou composant]

Dérogations pour charge disproportionnée :
- [contenu — motif — alternative proposée]

Contenus non soumis à l'obligation d'accessibilité :
- [contenu — motif]

Établissement de cette déclaration d'accessibilité

Cette déclaration a été établie le [date].

Technologies utilisées pour la réalisation du service : HTML5, CSS3, JavaScript, la bibliothèque
cartographique GeoLeaf et MapLibre GL JS.

Environnement de test : [navigateurs et versions] ; [lecteurs d'écran et versions] ;
[systèmes d'exploitation].

Outils pour évaluer l'accessibilité : [outils].

Pages du site ayant fait l'objet de la vérification de conformité : [liste de l'échantillon].

Retour d'information et contact

Si vous n'arrivez pas à accéder à un contenu ou à un service, vous pouvez contacter le
responsable de [nom du service] pour être orienté vers une alternative accessible ou obtenir le
contenu sous une autre forme : [adresse électronique, formulaire, adresse postale].

Voies de recours

Si vous constatez un défaut d'accessibilité vous empêchant d'accéder à un contenu ou à une
fonctionnalité du service, que vous nous le signalez et que vous ne parvenez pas à obtenir une
réponse de notre part, vous êtes en droit de faire parvenir vos doléances ou une demande de
saisine au Défenseur des droits :
- écrire un message au Défenseur des droits (formulaire en ligne) ;
- contacter le délégué du Défenseur des droits dans votre région ;
- envoyer un courrier par la poste (gratuit, ne pas mettre de timbre) : Défenseur des droits,
  Libre réponse 71120, 75342 Paris CEDEX 07.
```

### English — EN 301 549

```text
Accessibility statement

[Organisation] is committed to making [service] accessible, in accordance with [the applicable
law — for instance the national transposition of directive (EU) 2016/2102 or 2019/882].

This statement applies to [address of the service].

Compliance status

[Service] is [fully | partially | not] compliant with EN 301 549 [version] and WCAG 2.2 level AA,
due to the non-compliances and exemptions listed below.

Non-accessible content

Non-compliances:
- [success criterion — description — page or component]

Disproportionate burden:
- [content — reason — accessible alternative offered]

Content outside the scope of the applicable legislation:
- [content — reason]

Preparation of this statement

This statement was prepared on [date], based on [a self-assessment | an assessment by a third
party: name].

Technologies used: HTML5, CSS3, JavaScript, the GeoLeaf mapping library and MapLibre GL JS.

Test environment: [browsers and versions]; [assistive technologies and versions];
[operating systems].

Feedback and contact

If you cannot access some content or a feature, contact [contact details]. We will answer within
[delay] and offer an accessible alternative.

Enforcement procedure

If you are not satisfied with our answer, you can contact [enforcement body and its address].
```

---

## Accessibility changelog

| Date       | Version    | Changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-30 | 4.0.0      | First pass of a real screen reader, NVDA with Chrome, on thirteen states. Corrected on the way: drawing and measuring from its reading mode, the button that opens a row of the table, the name a card opens on, the focus of a guidance session, legends read as lists, statuses said as sentences.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-28 | 4.0.0      | New interface: header, ribbon, panes and status bar, on every screen. Tests of the keyboard, the zoom, the reflow and the contrast carried over to it, and the contrast of the header added. The rate of version 3 no longer applies.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-06 | unreleased | RGAA 4.1.2 audit of the shipped application: 80.6 % at the first pass, 98.6 % after the counter-audit; status "partially conformant", the exported PDF (13.3) declared as a disproportionate burden; a real screen-reader pass still to come. Fixed on the way: popup readable in the dark theme; no focused control hidden under another surface (the theme bar below the address search, the top bars kept apart); the card and the popup titled at the right heading level; the map linked to its detailed description; fields named by a visible `title` as well; the address search earlier in the Tab order; decorative icons hidden; gallery alternatives; the print map no longer exposed off screen; emoji and symbols given a text alternative; valid generated markup; the focus kept when tabbing down a long table. |
| 2026-12-05 | unreleased | This guide rewritten for integrators. Application shell: skip link, level-one heading and named `main`, `<title>` from the profile. Every interface word in the active language, held by a gate; the map's root carries the map's language; language names carry their own. Reflow at 320 px, 200 % zoom, text spacing and target size tested on every surface: language and palette lists, editor and measure menus, login window, print footer, form title and table panel now stay in the window.                                                                                                                                                                                                                                                                                                                             |
| 2026-12-05 | unreleased | Plugins: keyboard drawing, editing and point capture (editor); every measure tool from the keyboard, results announced (measure); isochrone origin and route steps from the keyboard, focus kept in the step list (isochrone, routing); manoeuvre said once (navigation); sharing state and stale entities announced (position-share, realtime-layer); table sorting, captions and row opening; print and login dialogs; offline window tabs; geocoding combobox.                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-05 | unreleased | Core: keyboard access to the map (`map-access`: entity list, keyboard pointer, pan buttons, compass); shared live regions; focus traps and dialogs that return the focus; state indicators, focus rings and borders at 3:1; `forced-colors` and reduced motion; errors stay until closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-03 | unreleased | Status corrected to "not conformant" after an audit against WCAG 2.2 AA; the 87 % figure withdrawn; automated scans extended to the WCAG 2.1 and 2.2 rules.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-06-16 | 3.0.0      | Accessible name for the layer manager `<select>` elements, in six languages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-03-25 | 1.4.0      | `prefers-reduced-motion` extended to the toolbar, sheet, search, proximity and recenter controls; dark theme cluster text contrast raised; MapLibre DOM markers named.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-03-25 | 1.3.0      | `:focus` replaced by `:focus-visible`; `:focus-within` on the search bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-03-25 | 1.2.0      | Lightbox dialog and focus trap, translated labels; side panel focus trap; toolbar roving tabindex.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

---

## Contact

To report an accessibility defect in GeoLeaf, open an issue on the GitHub repository.
