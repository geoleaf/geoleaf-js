/**
 * THE SYNC STRIP — the second axis finally has a representation IN THE CORE.
 *
 * ⚠️ "Permanent" is about ownership, not pixels, and the distinction is tested below: the
 * strip is mounted and subscribed at all times, and shows itself when it has something to
 * say. It took its ~43 px in every state at first, including the only state a consultation
 * profile ever reaches — and there it also painted under the theme pills.
 *
 * 🛑 A technician spent a day off-network and nothing on screen said how many captures were
 * still held, when the device last succeeded, or whether anything had been set aside. A live
 * `⏳ N` counter did exist — in `@geoleaf-plugins/editor`'s floating tool menu — so it left
 * with the plugin, and the core painted nothing at all.
 *
 * ⚠️ The audit's wording is requalified in the module's own header: "no permanent indicator
 * of the write queue" was too broad (that counter reads the WHOLE outbox); what was true is
 * "nothing permanent in the CORE's chrome".
 */

import { describe, test, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";

// ⚠️ The modules under test are loaded DYNAMICALLY: their types are unknown at write time.
// `any` is the honest form here — pretending to type an import whose evaluation ORDER is the
// test's subject would give false assurance. Same arbitration as `routes-store.test.ts`.

describe("bandeau de synchronisation", () => {
    let StorageContract: any;
    let mountSyncBanner: any;
    let unmountSyncBanner: any;
    let LAST_SYNC_PREFERENCE: string;

    let entries: {
        state: string;
        quarantine?: string;
        quarantineStatus?: number | null;
        layerId?: string;
        nextAttemptAt?: number;
    }[];
    let prefs: Record<string, unknown>;

    const settle = () => new Promise<void>((r) => setTimeout(r, 0));

    /**
     * Waits for the strip to have repainted.
     *
     * ⚠️ Goes through the EVENT, not an exported refresh: the strip has no public refresh —
     * nothing outside drives it — and driving it by hand in a test would exercise a path
     * production never takes.
     */
    const repaint = async () => {
        document.dispatchEvent(new CustomEvent("geoleaf:offline:outbox-drained"));
        await settle();
        await settle();
    };

    const banner = () => document.querySelector<HTMLElement>(".gl-sync-banner");
    const text = (cls: string) => banner()?.querySelector(`.gl-sync-banner__${cls}`)?.textContent;
    const action = () => banner()?.querySelector<HTMLButtonElement>(".gl-sync-banner__action");
    const close = () => banner()?.querySelector<HTMLButtonElement>(".gl-sync-banner__close");
    /** `true` when the strip is taking room on screen — neither idle nor acknowledged. */
    const shown = () =>
        banner()?.dataset["idle"] === "false" && banner()?.dataset["dismissed"] === "false";
    /** Clicks the dismiss button and lets its own read settle. */
    const dismiss = async () => {
        close()!.click();
        await settle();
        await settle();
    };

    function mountEngine() {
        const outbox = { list: async () => entries };
        const preferences = {
            getPreference: async (key: string, def: unknown) => prefs[key] ?? def,
        };
        StorageContract.init({
            get DB() {
                return {
                    _ensureModule: (name: string) => (name === "Outbox" ? outbox : preferences),
                };
            },
            isAvailable: () => true,
        });
    }

    beforeAll(async () => {
        ({ StorageContract } = await import("../../../src/kernel/shared/storage-contract.js"));
        ({ mountSyncBanner, unmountSyncBanner } =
            await import("../../../src/capabilities/offline/ui/sync-banner.js"));
        ({ LAST_SYNC_PREFERENCE } =
            await import("../../../src/capabilities/offline/write/push-engine.js"));
    });

    beforeEach(() => {
        document.body.innerHTML = '<main class="gl-main"><div id="geoleaf-map"></div></main>';
        entries = [];
        prefs = {};
        Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
        mountEngine();
    });

    afterEach(() => {
        unmountSyncBanner();
        document.body.innerHTML = "";
    });

    test("une file illisible se dit, et ne passe jamais pour « rien en attente »", async () => {
        mountSyncBanner();
        await repaint();
        expect(shown()).toBe(false);

        StorageContract.init({
            get DB() {
                return {
                    _ensureModule: () => ({
                        list: () => Promise.reject(new Error("locked")),
                        getPreference: () => Promise.reject(new Error("locked")),
                    }),
                };
            },
            isAvailable: () => true,
        });
        await repaint();
        expect(shown()).toBe(true);
        expect(text("pending")).toBe("File d'envoi illisible");
        expect(text("last")).toBe("");
        // Pressing asks for a pass, and the queue is read again after it.
        expect(action()!.disabled).toBe(false);

        await dismiss();
        expect(shown()).toBe(false);
        // Read again: the strip leaves the failure behind.
        mountEngine();
        await repaint();
        expect(text("pending")).toBe("Rien en attente");
    });

    test("se monte en TÊTE de `.gl-main` — pas dans le markup de la coquille", async () => {
        mountSyncBanner();
        await repaint();

        const main = document.querySelector(".gl-main")!;
        // ⚠️ Created at runtime, deliberately: `apps/geoleaf-app/index.html` is patched by
        // `build-deploy.cjs` with `/gm` regexes and guarded by APP-04/05/08 — a markup anchor
        // there would be a standing risk for a strip a `querySelector` can find.
        expect(main.firstElementChild).toBe(banner());
        // Two buttons in it: a live region would read them out with the rest.
        expect(banner()!.getAttribute("role")).toBe("group");
        expect(banner()!.hasAttribute("aria-live")).toBe(false);
    });

    test("🛑 ce qui change est annoncé, faits séparés, et une fois encore quand le bandeau part", async () => {
        const spoken = () =>
            [...document.querySelectorAll('[aria-live="polite"] > *')].map((n) => n.textContent);
        mountSyncBanner();
        await repaint();
        // Nothing shown, nothing said.
        expect(spoken()).toEqual([]);
        Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
        await repaint();
        await vi.waitFor(() => expect(spoken().at(-1)).toBe("Sans réseau, Rien en attente"));
        const count = spoken().length;
        await repaint();
        expect(spoken()).toHaveLength(count);
        Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
        await repaint();
        expect(shown()).toBe(false);
        await vi.waitFor(
            () => expect(spoken().at(-1)).toBe("Réseau disponible, Rien en attente"),
            4000
        );
    });

    // 🛑 In flow, the strip pushed the map down by its height when it appeared (21 to 27 px
    // measured). Decided 02/12/2026: it covers the top of the map. Over a positioned host only:
    // elsewhere an absolute strip would anchor to an ancestor the host does not control.
    test("en surimpression dans un hôte positionné, dans le flux sinon", async () => {
        const main = document.querySelector<HTMLElement>(".gl-main")!;
        main.style.position = "relative";
        mountSyncBanner();
        expect(banner()!.dataset["flow"]).toBeUndefined();
        unmountSyncBanner();
        main.style.position = "static";
        mountSyncBanner();
        expect(banner()!.dataset["flow"]).toBe("inline");
    });

    test("la feuille pose le bandeau en absolu, et le laisse passer à la ligne au téléphone", async () => {
        const { readFileSync } = await import("node:fs");
        const { resolve } = await import("node:path");
        const css = readFileSync(
            resolve(
                import.meta.dirname,
                "../../../src/capabilities/offline/ui/css/sync-banner.css"
            ),
            "utf8"
        );
        const root = css.slice(
            css.indexOf(".gl-sync-banner {"),
            css.indexOf("}", css.indexOf(".gl-sync-banner {"))
        );
        expect(root).toMatch(/position:\s*absolute/);
        // 🛑 At a Pixel 7's width the facts were cut ("jamais sy") by an invisible sideways scroll.
        const narrow = css.slice(css.indexOf("@media (max-width: 599px)"));
        expect(narrow).toMatch(/flex-wrap:\s*wrap/);
    });

    test("🛑 dit ce qui est DÛ, y compris les entrées `failed` et `inFlight`", async () => {
        entries = [
            { state: "pending" },
            { state: "failed" },
            { state: "inFlight" },
            { state: "synced" },
        ];
        mountSyncBanner();
        await repaint();

        // `failed` is NOT terminal (the drain's contract) and `inFlight` is a capture that
        // left without an answer: counting them as sent would tell the technician they can go.
        expect(text("pending")).toContain("3");
    });

    test("file vide APRÈS une synchronisation → « tout est envoyé », et le bouton est éteint", async () => {
        prefs[LAST_SYNC_PREFERENCE] = Date.now() - 60_000;
        mountSyncBanner();
        await repaint();

        expect(text("pending")).toBe("Tout est envoyé");
        expect(action()!.disabled).toBe(true);
    });

    test("file vide sans aucune synchronisation → « rien en attente », pas « tout est envoyé »", async () => {
        // « Tout est envoyé » beside « jamais synchronisé » said two contrary things.
        mountSyncBanner();
        await repaint();

        expect(text("pending")).toBe("Rien en attente");
        expect(text("last")).toBe("jamais synchronisé");
    });

    test("une quarantaine seule ne se dit pas « envoyée »", async () => {
        // A capture set aside is not sent: « Tout est envoyé · 1 bloquée(s) » told the
        // technician the opposite of the second half — and a layer with no write target, the
        // case of every editable layer of a shipped variant, ends exactly there.
        entries = [{ state: "quarantined" }];
        mountSyncBanner();
        await repaint();

        expect(text("pending")).not.toMatch(/envoy/i);
        expect(text("pending")).toBe("Rien en attente");
        expect(text("quarantine")).toContain("1");
    });

    test("la quarantaine est comptée À PART, et masquée quand elle est vide", async () => {
        entries = [{ state: "pending" }, { state: "quarantined" }];
        mountSyncBanner();
        await repaint();

        // The contract describes it as "kept, visible, but not replayable as-is": folding it
        // into what is owed would promise that a drain will clear it.
        expect(text("pending")).toContain("1");
        expect(text("quarantine")).toContain("1");
        expect(banner()!.querySelector<HTMLElement>(".gl-sync-banner__quarantine")!.hidden).toBe(
            false
        );
    });

    test("aucune quarantaine → le segment est masqué", async () => {
        entries = [{ state: "pending" }];
        mountSyncBanner();
        await repaint();
        expect(banner()!.querySelector<HTMLElement>(".gl-sync-banner__quarantine")!.hidden).toBe(
            true
        );
    });

    test("hors réseau : l'état bascule et le bouton s'éteint même avec des entrées dues", async () => {
        entries = [{ state: "pending" }];
        Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
        mountSyncBanner();
        await repaint();

        expect(banner()!.dataset["network"]).toBe("offline");
        expect(text("net")).toBe("Sans réseau");
        // A button that does nothing when pressed teaches the user to stop pressing it.
        expect(action()!.disabled).toBe(true);
    });

    test("🛑 après un 401, « Synchroniser » reste offert, et l'appui remet la saisie en file", async () => {
        // A 401 sets the capture aside as `authRequired`: nothing is OWED any more, and the
        // button went grey — on the one situation where pressing it after signing back in is
        // the whole remedy.
        entries = [{ state: "quarantined", quarantine: "authRequired" }];
        const requeueAll = vi.fn(async () => ({ ok: true, requeued: 1, skipped: 0 }));
        const requestDrain = vi.fn();
        (globalThis as Record<string, unknown>).GeoLeaf = {
            Storage: { requeueAll, _requestOutboxDrain: requestDrain },
        };
        mountSyncBanner();
        await repaint();

        expect(action()!.disabled).toBe(false);
        action()!.click();
        await settle();
        expect(requeueAll).toHaveBeenCalledWith("authRequired");
        // Then the rest of the queue: what was requeued is only part of what is owed.
        await settle();
        expect(requestDrain).toHaveBeenCalledWith("banner");
        delete (globalThis as Record<string, unknown>).GeoLeaf;
    });

    test("une quarantaine d'un autre motif n'allume pas le bouton : un drain ne la rejoue pas", async () => {
        entries = [{ state: "quarantined", quarantine: "rejectedByServer" }];
        mountSyncBanner();
        await repaint();
        expect(action()!.disabled).toBe(true);
    });

    test("jamais synchronisé le dit ; sinon il dit COMBIEN DE TEMPS, pas une heure", async () => {
        mountSyncBanner();
        await repaint();
        expect(text("last")).toBe("jamais synchronisé");

        prefs[LAST_SYNC_PREFERENCE] = Date.now() - 3 * 60_000;
        await repaint();
        // A clock reading forces the reader to subtract, on a device whose clock they did not
        // set. The question being asked is "how long ago".
        expect(text("last")).toContain("3 min");
    });

    test("au-delà d'un jour, l'unité vient du catalogue — pas d'une lettre écrite dans le code", async () => {
        mountSyncBanner();
        prefs[LAST_SYNC_PREFERENCE] = Date.now() - 4 * 24 * 3_600_000;
        await repaint();
        // The French catalogue is the one this suite runs under: "{0} j".
        expect(text("last")).toBe("synchro 4 j");
    });

    test("🛑 se rafraîchit sur les DEUX événements du core", async () => {
        // A device that has synchronised before: « Tout est envoyé » is then the truth.
        prefs[LAST_SYNC_PREFERENCE] = Date.now() - 60_000;
        mountSyncBanner();
        await repaint();
        expect(text("pending")).toBe("Tout est envoyé");

        entries = [{ state: "pending" }];
        document.dispatchEvent(new CustomEvent("geoleaf:offline:outbox-queued"));
        await new Promise<void>((r) => setTimeout(r, 0));
        expect(text("pending")).toContain("1");

        entries = [];
        document.dispatchEvent(new CustomEvent("geoleaf:offline:outbox-drained"));
        await new Promise<void>((r) => setTimeout(r, 0));
        expect(text("pending")).toBe("Tout est envoyé");
    });

    test("l'appui demande un drain — la seule action qui n'a pas d'autre domicile", async () => {
        entries = [{ state: "pending" }];
        const requested: string[] = [];
        (globalThis as Record<string, unknown>).GeoLeaf = {
            Storage: { _requestOutboxDrain: (cause: string) => requested.push(cause) },
        };
        mountSyncBanner();
        await repaint();

        action()!.click();

        expect(requested).toEqual(["banner"]);
        delete (globalThis as Record<string, unknown>).GeoLeaf;
    });

    test("`enabled: false` ne monte rien", async () => {
        mountSyncBanner({ enabled: false });
        expect(banner()).toBeNull();
    });

    test("sans hôte, il ne devine pas — il ne monte rien", async () => {
        document.body.innerHTML = "";
        mountSyncBanner();
        expect(banner()).toBeNull();
    });

    test("🛑 le démontage relâche les écouteurs — sinon ils S'EMPILENT au remontage", async () => {
        // ⚠️ TWO FORMULATIONS WERE TRIED AND CAME OUT GREEN UNDER MUTATION, which is this
        // test's real lesson. "the node is gone": `_root.remove()` runs anyway. "no more
        // reads after unmount": `_els = null` alone achieves that, listeners or not. What the
        // unsubscribe loop REALLY guards is the STACKING — a mount/unmount/mount cycle leaves
        // two listeners on the same event, hence two database reads per write on a field
        // device. It is observed through the read count.
        let reads = 0;
        StorageContract.init({
            get DB() {
                return {
                    _ensureModule: (name: string) =>
                        name === "Outbox"
                            ? {
                                  list: async () => {
                                      reads += 1;
                                      return [];
                                  },
                              }
                            : { getPreference: async (_k: string, d: unknown) => d },
                };
            },
            isAvailable: () => true,
        });

        mountSyncBanner();
        unmountSyncBanner();
        document.body.innerHTML = '<main class="gl-main"></main>';
        mountSyncBanner();
        await repaint();
        reads = 0;

        document.dispatchEvent(new CustomEvent("geoleaf:offline:outbox-queued"));
        await new Promise<void>((r) => setTimeout(r, 0));
        await new Promise<void>((r) => setTimeout(r, 0));

        expect(reads).toBe(1);
    });

    describe("il ne prend de la place que lorsqu'il a quelque chose à dire", () => {
        test("🛑 au repos il ne s'affiche pas — mais il est monté et abonné", async () => {
            mountSyncBanner();
            await repaint();

            // Nothing owed, nothing set aside, network up: the one sentence it could go on
            // repeating for a whole session. On a deliverable it is the ONLY state most
            // sessions ever reach — `build-deploy` strips the write endpoints.
            expect(banner()!.dataset["idle"]).toBe("true");
            // 🛑 And it is still THERE. This is the whole difference with unmounting it: the
            // listeners never stopped, so the next queued write brings it straight back
            // without anything having to re-mount anything.
            expect(document.querySelector(".gl-main")!.firstElementChild).toBe(banner());
        });

        test("une écriture due le fait réapparaître", async () => {
            mountSyncBanner();
            await repaint();
            expect(shown()).toBe(false);

            entries = [{ state: "pending" }];
            await repaint();

            expect(shown()).toBe(true);
        });

        test("hors réseau, file vide : il s'affiche quand même", async () => {
            // ⚠️ Being off-network IS information, even with nothing owed: it tells the
            // technician that what they capture next will be held rather than sent.
            Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
            mountSyncBanner();
            await repaint();

            expect(shown()).toBe(true);
        });

        test("une quarantaine seule suffit à l'afficher", async () => {
            // Nothing is owed — the drain will never touch these — and that is exactly why
            // it must be said: an entry set aside is a capture that will not leave on its own.
            entries = [{ state: "quarantined" }];
            mountSyncBanner();
            await repaint();

            expect(shown()).toBe(true);
            expect(action()!.disabled).toBe(true);
        });
    });

    describe("le renvoi acquitte ce qui a été vu, pas ce qui arrivera", () => {
        test("le bouton de fermeture le masque", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await repaint();
            expect(shown()).toBe(true);

            await dismiss();

            expect(banner()!.dataset["dismissed"]).toBe("true");
            // Hidden, not unmounted — the distinction is the subject of the next test.
            expect(banner()).not.toBeNull();
        });

        test("un drain qui fait BAISSER le compte ne le ramène pas", async () => {
            entries = [{ state: "pending" }, { state: "pending" }];
            mountSyncBanner();
            await repaint();
            await dismiss();

            entries = [{ state: "pending" }];
            await repaint();

            // Re-opening on an improvement would punish the drain for working, and teach the
            // operator that closing the strip achieves nothing.
            expect(banner()!.dataset["dismissed"]).toBe("true");
        });

        test("🛑 une écriture DE PLUS le ramène", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await repaint();
            await dismiss();

            entries = [{ state: "pending" }, { state: "pending" }];
            await repaint();

            // A close that held forever would turn a safety net into an off switch nobody
            // decided to install.
            expect(shown()).toBe(true);
        });

        test("🛑 le réseau qui tombe le ramène", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await repaint();
            await dismiss();

            Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
            await repaint();

            expect(shown()).toBe(true);
        });

        test("une mise à l'écart DE PLUS le ramène", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await repaint();
            await dismiss();

            entries = [{ state: "pending" }, { state: "quarantined" }];
            await repaint();

            expect(shown()).toBe(true);
        });

        test("🛑 revenu au repos, l'acquittement est OUBLIÉ", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await repaint();
            await dismiss();

            // Drained: nothing left to acknowledge.
            entries = [];
            await repaint();
            expect(banner()!.dataset["idle"]).toBe("true");

            // ⚠️ Without dropping the acknowledgement here, this next capture would be
            // compared against a stale baseline of 1 and stay hidden — the strip would go
            // silent for the rest of the session after a single click.
            entries = [{ state: "pending" }];
            await repaint();

            expect(shown()).toBe(true);
        });
    });

    describe("ce qu'attend une saisie due", () => {
        const note = () => banner()!.querySelector<HTMLElement>(".gl-sync-banner__session")!;
        const later = () => Date.now() + 60_000;

        test("🛑 toute saisie due est en temporisation : le bandeau dit le nouvel essai", async () => {
            entries = [{ state: "failed", nextAttemptAt: later() }];
            mountSyncBanner();
            await repaint();
            expect(note().hidden).toBe(false);
            expect(note().textContent).toBe("nouvel essai programmé");
        });

        test("une seule saisie peut partir : rien n'est « programmé »", async () => {
            entries = [{ state: "failed", nextAttemptAt: later() }, { state: "pending" }];
            mountSyncBanner();
            await repaint();
            expect(note().hidden).toBe(true);
        });

        test("🛑 un refus du serveur se dit, au lieu de passer pour une attente", async () => {
            entries = [{ state: "failed", nextAttemptAt: later(), quarantineStatus: 422 }];
            mountSyncBanner();
            await repaint();
            expect(text("pending")).toBe("1 en attente");
            expect(note().textContent).toBe("1 refusée par le serveur");

            entries = [...entries, { state: "failed", quarantineStatus: 400 }];
            await repaint();
            expect(note().textContent).toBe("2 refusées par le serveur");

            // Corrected or answered since: the refusal is erased from the entry.
            entries = [{ state: "failed", nextAttemptAt: later(), quarantineStatus: null }];
            await repaint();
            expect(note().textContent).toBe("nouvel essai programmé");
        });
    });

    describe("une couche qui n'a pas de serveur", () => {
        const setLayer = (layer: Record<string, unknown>) => {
            (globalThis as Record<string, unknown>).GeoLeaf = {
                Config: { getActiveProfile: () => ({ layers: [{ id: "carnet", ...layer }] }) },
            };
        };
        const kept = {
            state: "quarantined",
            quarantine: "layerNoLongerWritable",
            layerId: "carnet",
        };

        afterEach(() => {
            delete (globalThis as Record<string, unknown>).GeoLeaf;
        });

        test("🛑 sa saisie est « gardée », pas « bloquée »", async () => {
            setLayer({});
            prefs[LAST_SYNC_PREFERENCE] = Date.now();
            entries = [kept];
            mountSyncBanner();
            await repaint();
            expect(shown()).toBe(true);
            expect(text("quarantine")).toBe("");
            expect(text("kept")).toBe("1 gardée sur cet appareil");
            // Never sent: « Tout est envoyé » would be false.
            expect(text("pending")).toBe("Rien en attente");

            await dismiss();
            expect(shown()).toBe(false);
            entries = [kept, kept];
            await repaint();
            expect(shown()).toBe(true);
            expect(text("kept")).toBe("2 gardées sur cet appareil");
        });

        test("🛑 elle l'est dès l'enregistrement, avant qu'une passe ne la mette de côté", async () => {
            setLayer({});
            entries = [{ state: "pending", layerId: "carnet" }];
            mountSyncBanner();
            await repaint();
            expect(text("pending")).toBe("Rien en attente");
            expect(text("kept")).toBe("1 gardée sur cet appareil");
        });

        test.each([
            [
                "son adresse est refusée",
                { write: { enabled: true, endpoint: "https://x.test/?a=1" } },
            ],
            ["elle a quitté le profil", { id: "autre" }],
        ])("%s : la saisie reste « bloquée »", async (_why, layer) => {
            setLayer(layer);
            entries = [kept];
            mountSyncBanner();
            await repaint();
            expect(text("kept")).toBe("");
            expect(text("quarantine")).toBe("1 bloquée");
        });
    });

    describe("deux onglets", () => {
        const wait = () => new Promise<void>((r) => setTimeout(r, 60));

        test("🛑 un changement de la file dans un autre onglet repeint celui-ci", async () => {
            mountSyncBanner();
            await repaint();
            const other = new BroadcastChannel("geoleaf-outbox");
            entries = [{ state: "pending" }];
            other.postMessage(null);
            await wait();
            expect(text("pending")).toBe("1 en attente");
            other.close();
        });

        test("celui-ci prévient les autres, sauf d'une passe qui n'a rien tenté", async () => {
            const other = new BroadcastChannel("geoleaf-outbox");
            let heard = 0;
            other.onmessage = () => (heard += 1);
            mountSyncBanner();
            const say = (name: string, detail: unknown = null) =>
                document.dispatchEvent(new CustomEvent(name, { detail }));
            say("geoleaf:offline:outbox-queued");
            say("geoleaf:offline:outbox-drained", { attempted: 1 });
            say("geoleaf:offline:quarantine-exited", { exit: "discarded" });
            await wait();
            expect(heard).toBe(3);

            say("geoleaf:offline:outbox-drained", { attempted: 0 });
            unmountSyncBanner();
            say("geoleaf:offline:outbox-queued");
            await wait();
            expect(heard).toBe(3);
            other.close();
        });
    });

    describe("a capture held for the session that made it", () => {
        const drainedForOwner = async (heldForOwner: number, heldForSession = 0) => {
            document.dispatchEvent(
                new CustomEvent("geoleaf:offline:outbox-drained", {
                    detail: { attempted: 1, heldForOwner, heldForSession, haltedBy: null },
                })
            );
            await settle();
            await settle();
        };
        const session = () => banner()!.querySelector<HTMLElement>(".gl-sync-banner__session")!;

        test("🛑 the strip says how many wait for another session", async () => {
            entries = [{ state: "pending" }, { state: "pending" }];
            mountSyncBanner();
            await drainedForOwner(2);

            expect(session().hidden).toBe(false);
            expect(session().textContent).toContain("2");
        });

        test("one alone is said in the singular", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await drainedForOwner(1);
            expect(session().textContent).toBe("1 attend une autre session");
        });

        test("a missing session is said first: it is the one the user can act on", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await drainedForOwner(1, 1);
            const both = session().textContent;
            await drainedForOwner(0, 1);
            expect(session().textContent).toBe(both);
        });

        test("the mention leaves with a pass that held nothing", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await drainedForOwner(1);
            await drainedForOwner(0);
            expect(session().hidden).toBe(true);
        });
    });

    describe("une saisie retenue faute de session", () => {
        /** A pass ended, and said what it held for want of a session, or what stopped it. */
        const drained = async (heldForSession: number, haltedBy: string | null = null) => {
            document.dispatchEvent(
                new CustomEvent("geoleaf:offline:outbox-drained", {
                    detail: { haltedBy, heldForSession },
                })
            );
            await settle();
            await settle();
        };
        const session = () => banner()!.querySelector<HTMLElement>(".gl-sync-banner__session")!;

        test("🛑 la passe a retenu une saisie faute de session : le bandeau dit qu'une connexion est requise", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await drained(1);

            expect(session().hidden).toBe(false);
            expect(session().textContent).not.toBe("");
            // Still counted: the capture IS owed, the mention says why it does not leave.
            expect(text("pending")).not.toBe("");
            expect(shown()).toBe(true);
        });

        test("muet tant qu'aucune passe ne s'y est arrêtée — un 401 n'est pas ce motif", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await repaint();
            expect(session().hidden).toBe(true);

            await drained(0, "authRequired");
            expect(session().hidden).toBe(true);
            expect(session().textContent).toBe("");
        });

        test("🛑 la passe suivante qui n'y bute pas fait tomber la mention", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await drained(1);
            expect(session().hidden).toBe(false);

            entries = [];
            await drained(0);

            expect(session().hidden).toBe(true);
        });

        test("rien n'est dû : la mention ne s'affiche pas, même après cet arrêt", async () => {
            entries = [];
            mountSyncBanner();
            await drained(1);

            expect(session().hidden).toBe(true);
            expect(banner()!.dataset["idle"]).toBe("true");
        });

        test("🛑 le bandeau acquitté revient quand il apprend qu'une connexion est requise", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await repaint();
            await dismiss();
            expect(shown()).toBe(false);

            await drained(1);

            expect(shown()).toBe(true);
        });

        test("acquitté AVEC la mention, il ne revient pas à la passe suivante qui y bute", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await drained(1);
            await dismiss();
            expect(shown()).toBe(false);

            await drained(1);

            expect(shown()).toBe(false);
        });

        test("le démontage oublie le motif", async () => {
            entries = [{ state: "pending" }];
            mountSyncBanner();
            await drained(1);
            unmountSyncBanner();

            mountSyncBanner();
            await settle();
            await settle();

            expect(session().hidden).toBe(true);
        });
    });

    test("🛑 il publie son encombrement, et le REND au démontage", async () => {
        mountSyncBanner();
        await repaint();
        const main = document.querySelector<HTMLElement>(".gl-main")!;

        // The map is `inset: 0` in this same block, so the strip covers it rather than
        // pushing it: everything anchored to the top edge has to be told how much room is
        // taken. Measured rather than assumed — the height doubles under `pointer: coarse`.
        expect(main.style.getPropertyValue("--gl-map-top-inset")).not.toBe("");

        unmountSyncBanner();

        // A strip that leaves without clearing its footprint keeps every top-anchored surface
        // pushed down by a band that no longer exists.
        expect(main.style.getPropertyValue("--gl-map-top-inset")).toBe("");
    });
});
