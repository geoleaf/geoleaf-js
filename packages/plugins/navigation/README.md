# @geoleaf-plugins/navigation

Turn-by-turn guidance plugin for [GeoLeaf JS](https://github.com/geoleaf/geoleaf-js). It follows
the user's position along a route computed by [`@geoleaf-plugins/routing`](https://www.npmjs.com/package/@geoleaf-plugins/routing),
announces the next manoeuvre, and recomputes when the user leaves the path.

Guidance is entered from the itinerary panel of `@geoleaf-plugins/routing`, once a route is
computed. `GeoLeaf.Navigation` exposes the session (`start`, `stop`, `isGuiding`), its progress
(`onProgress`), why no position comes (`onPositionFailure`) and the spoken announcements (`setVoiceEnabled`, `isVoiceEnabled`,
`isVoiceAvailable`).

---

## Installation

```bash
npm install @geoleaf-plugins/navigation @geoleaf-plugins/routing
```

> **Note** — Prerequisites: `@geoleaf/core` and `@geoleaf-plugins/routing` must both be loaded
> before this plugin. Guidance without a computed route has no object, and the plugin declares
> that dependency rather than discovering it at runtime.

---

## Quick start

```js
import "@geoleaf-plugins/routing";
import "@geoleaf-plugins/navigation";

// After GeoLeaf.boot() — GeoLeaf.Navigation is available on globalThis.GeoLeaf.
// A listener may subscribe before any session: it is wired when guidance starts.
const unsubscribe = GeoLeaf.Navigation.onProgress((progress) => {
    console.log(progress);
});
```

Unlike `routing`, this plugin is meant to be **loaded on demand**. Guidance is only ever entered
after a route has been computed — that is, from an interface already drawn by a plugin already
loaded — so the constraint that forces `routing` to load eagerly does not apply here, and this is
the heavier half of the two.

---

## Configuration — `modules.navigation`

| Key                       | Type      | Default | Meaning                                                            |
| ------------------------- | --------- | ------- | ------------------------------------------------------------------ |
| `enabled`                 | `boolean` | `true`  | Turns the plugin on.                                               |
| `arrivalRadiusMetres`     | `number`  | `30`    | Within this distance, a stop counts as reached.                    |
| `offRouteThresholdMetres` | `number`  | `40`    | Beyond this distance from the line, a reading counts as off-route. |
| `confirmExit`             | `number`  | `3`     | Consecutive off readings needed to confirm a departure.            |
| `confirmReturn`           | `number`  | `2`     | Consecutive on readings needed to confirm a return.                |
| `retryAfterFixes`         | `number`  | `2`     | Fixes to wait before the first retry after a failed recomputation. |
| `maxRetryFixes`           | `number`  | `8`     | Ceiling on that wait, which doubles on each failure.               |
| `voiceEnabled`            | `boolean` | `true`  | Starting state of spoken announcements — switchable in session.    |
| `voiceAnnounceAtMetres`   | `number`  | `200`   | How far ahead a manoeuvre is first announced.                      |
| `keepScreenAwake`         | `boolean` | `true`  | Keeps the screen on while guidance runs.                           |
| `followZoom`              | `number`  | `17.5`  | Zoom held while following. Re-applied on every fix.                |
| `followPitch`             | `number`  | `60`    | Tilt held while following, in degrees. Capped at 80 by the engine. |
| `cameraMaxTransitionMs`   | `number`  | `1000`  | Ceiling on a camera transition, in milliseconds.                   |

There is no function to place in the menu: guidance is entered from the **route**, in the panel of
`@geoleaf-plugins/routing`, because there is nothing to guide along until a route exists.

🛑 **These thresholds live here and nowhere else.** The engine modules take every one of them as a
parameter and default none: a value written both in configuration and in the module that reads it
diverges from the configuration without anything turning red, on a quantity nobody re-measures
because both sides look authoritative.

⚠️ **An out-of-range value falls back to its default — it is neither honoured nor thrown on.**
`confirmExit: 0` is not a shorter confirmation, it is the ABSENCE of one: every noisy reading would
become a confirmed departure, and a provider quota measured in requests per minute empties in
minutes. `offRouteThresholdMetres` must also stay wider than `arrivalRadiusMetres` — a vehicle
parked at a delivery is routinely further from the road than from the stop, and the two crossing
would make every arrival read as a departure.

---

## What the driver controls

A session takes the screen: the interface steps aside until it ends. It puts its controls on the map,
with a status line above them:

- **Stop guidance** ends the session from any state. It reads **Finish** once the destination is
  reached: guidance says so and waits, it does not take the map away by itself.
- **Continue** appears at an intermediate stop, which holds until the driver leaves it. Driving
  away releases the stop too, without touching the screen: a parked vehicle stays held, and one
  more than three arrival radii from the stop does not.
- **Spoken announcements** turns the voice off and on again. It is there only when the
  platform can speak.

The status line stays empty while everything is well. When a recomputation is refused, it says why
for as long as the driver is off route, and guidance carries on along the route it has. An engine
that fails, or answers a place off the Earth, counts as a refusal. When no
position comes — location refused, no geolocation on the device, no fix in time — it says that too,
until a fix comes back.

The sentence of a manoeuvre is composed here, in the language of the interface, whatever the engine
of `routing`. The street name under it comes from the engine: with BRouter, which gives none, the
line stays empty.

The driver's position is a 44 px blue chevron on a white disc, lying flat on the map when the
camera tilts (`@geoleaf/core` ≥ 3.23.0; it faces the screen with an older core). Its colour is the
plugin's own, not the theme's accent: a host sets `--gl-nav-position-color` to change it.

A host that draws its own interface reads the same states from `onProgress`, the position failures
from `onPositionFailure` (`"unsupported"`, `"denied"`, `"unavailable"`, `"timeout"`, `"far"`, then `null`),
and calls `stop()`.

---

## Following a circuit

A circuit is a line of the map, not a computed route: `GeoLeaf.Navigation.start()` takes
`kind: "circuit"` in its third argument, and `@geoleaf-plugins/routing` passes it when the user
presses a `routing.circuit` button. What changes:

- **Nothing is recomputed.** `recompute` is never called, and no routing engine is asked.
- **A banner of its own**, as there is no manoeuvre to announce: the distance left and the distance
  covered. Off the circuit, it gives the way back to its nearest point — an arrow, the distance and
  the direction in words — and the map follows the walker, not the line.
- **A closed loop is not over at its first step.** Start and end are the same place: the end counts
  as an arrival only once the circuit has been walked on, short of its end. A trail walked out and
  back is followed both ways.

`onProgress` reports the state `rerouting` while the user is off the circuit, as on a route.

Where you start gives the direction. Within 200 m of the far end of the line, and nearer to it than to
the beginning, the circuit is followed from that end: many trails are drawn from their summit down.
Started midway, or on a loop, the direction is the line's own, and someone who walks it backwards sees
the distance left grow.

### Altitude and the climb left

Since 2.1.0, when
[`@geoleaf-plugins/elevation-profile`](https://www.npmjs.com/package/@geoleaf-plugins/elevation-profile)
≥ 2.1.0 is loaded, the banner of a circuit also shows the climb left (↗) and the altitude (▲). A second
row announces a climb of at least 20 m from 200 m away, then follows it to its top. Each one is said
once to screen readers.

- The guidance starts at once; the figures come when the profile is ready. Without the plugin, without
  a network or without an elevation source, the banner keeps the distance left and covered, silently.
- At the start, the climb left equals the climb of the profile panel.
- The altitude is the terrain's under the line, not the device's. Nothing is shown off the circuit.
- The elevation source is credited in the bottom right corner while the session lasts.

An application that calls `GeoLeaf.Navigation.start()` itself passes the line in `elevationLine`, with
its altitudes if it has any. `@geoleaf-plugins/routing` ≥ 3.2.0 does it for a `routing.circuit` button.

---

## What guidance changes on the map

On a basemap with a relief, its 3D buildings turn translucent for the length of a session and are
drawn over the route, so that the driver sees the line behind them. `stop()` gives the basemap its
opacities and its layer order back. The layers you declare yourself are left alone, extruded ones
included: one of those can still hide the route.

## Platform access is confined to four adapters

The plugin reaches `navigator.geolocation`, `speechSynthesis`, `navigator.wakeLock` and the
`online` event **only** from `src/platform/`. Everywhere else it consumes an adapter.

⚠️ The repository's gate names the first three; the `online` listener lives there too, although
nothing forces it. The property being protected is not the gate's list — it is that a native port
replaces those files and nothing else. A fourth browser API reached from elsewhere would break that
while the gate stayed **green**, which is worse than having no gate at all.

This is the one structural property worth knowing about this package: it makes a later native port
a matter of replacing four files rather than re-reading the plugin. The rule is enforced by a
gate in the repository, not left to review.

---

## Spoken guidance

A manoeuvre is announced once, when the driver comes within `voiceAnnounceAtMetres` of it. The
starting state is `voiceEnabled`; it is switchable for the running session:

```js
GeoLeaf.Navigation.setVoiceEnabled(false); // silences what is speaking, too
GeoLeaf.Navigation.isVoiceEnabled();
GeoLeaf.Navigation.isVoiceAvailable(); // hide your toggle when this is false
```

The switch is **session-scoped by contract**: every session starts again from the profile value.
And `isVoiceAvailable()` exists so an interface can HIDE its toggle rather than grey it out — an
engine without speech synthesis does not have the feature, and a greyed control says "this exists,
but not for you", which is false.

⚠️ Turning announcements off **cancels what is already speaking**. A switch that only stopped
future announcements would leave someone who just asked for quiet listening to the next twenty
seconds of instructions — which reads as a control that does not work.

---

## The screen stays awake

With `keepScreenAwake` (the default), guidance holds a screen wake lock for the length of a
session, and **re-takes it every time the page becomes visible again**. That second half is the
one that matters: browsers release the lock whenever the document is hidden — a call, a glance at
a message, a locked phone — and coming back does not restore it. An implementation that asks once
passes every test and lets the screen go dark in traffic.

The lock is a comfort and never a prerequisite: it is refused on an insecure origin, on a low
battery, under a policy. Guidance never waits on it and never warns about it.

---

## License

MIT © 2026 Mattieu Pottier
