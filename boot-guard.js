// @ts-check
/**
 * GeoLeaf — says that the application could not start when nothing else can.
 *
 * The failure screen of a boot is drawn by the library. When the library itself, or `init.js`,
 * does not arrive — a file missing from the server, a chunk refused, a connection that stalls —
 * nothing draws it, and the loading veil would turn forever. This script stands apart from both:
 * a classic script, loaded on its own, that imports nothing.
 *
 * It gives up as soon as `init.js` has called the boot, which marks the veil
 * (`data-gl-boot="started"`): from there the library watches its own start. Its message leaves by
 * itself when the boot starts late.
 *
 * External rather than inline: the page's policy is `script-src 'self'`.
 */
(function () {
    /** How long nothing may arrive before the visitor is told, in ms. */
    const PATIENCE_MS = 20_000;

    /**
     * The six languages of the library, in the words of its own failure screen.
     *
     * @type {Record<string, { title: string, advice: string, reload: string }>}
     */
    const WORDS = {
        fr: {
            title: "Le démarrage a échoué",
            advice: "Un fichier de l'application n'a pas pu être chargé. Vérifiez votre connexion, puis rechargez la page. Si le message revient, signalez-le au gestionnaire du site.",
            reload: "Recharger",
        },
        en: {
            title: "Startup failed",
            advice: "A file of the application could not be loaded. Check your connection, then reload the page. If this message comes back, tell the person who runs the site.",
            reload: "Reload",
        },
        es: {
            title: "El inicio ha fallado",
            advice: "No se ha podido cargar un archivo de la aplicación. Compruebe su conexión y recargue la página. Si el mensaje vuelve a aparecer, avise al responsable del sitio.",
            reload: "Recargar",
        },
        pt: {
            title: "A inicialização falhou",
            advice: "Não foi possível carregar um ficheiro da aplicação. Verifique a sua ligação e recarregue a página. Se a mensagem voltar a aparecer, avise o responsável pelo site.",
            reload: "Recarregar",
        },
        it: {
            title: "Avvio non riuscito",
            advice: "Non è stato possibile caricare un file dell'applicazione. Verificare la connessione, quindi ricaricare la pagina. Se il messaggio si ripresenta, avvisare il gestore del sito.",
            reload: "Ricarica",
        },
        de: {
            title: "Der Start ist fehlgeschlagen",
            advice: "Eine Datei der Anwendung konnte nicht geladen werden. Prüfen Sie Ihre Verbindung und laden Sie die Seite neu. Erscheint die Meldung wieder, informieren Sie den Betreiber der Website.",
            reload: "Neu laden",
        },
    };

    const veil = document.getElementById("gl-loader");
    if (!veil) return;

    /** @type {HTMLElement | null} */
    let panel = null;
    let hasFailedScript = false;

    const hasStarted = () => veil.dataset["glBoot"] === "started";

    /** The language the library would take: the address, the visitor's choice, the page. */
    function words() {
        /** @type {string | null} */
        let stored = null;
        try {
            stored = localStorage.getItem("gl-lang");
        } catch {
            // Storage refused by the browser: the page's language is used.
        }
        const asked = new URLSearchParams(location.search).get("lang");
        for (const lang of [asked, stored, document.documentElement.lang]) {
            const code = lang?.toLowerCase().split("-")[0] ?? "";
            if (Object.hasOwn(WORDS, code)) return WORDS[code];
        }
        return WORDS["fr"];
    }

    /**
     * @param {string} tag The element to make.
     * @param {string} className Its class, one of the library's failure screen.
     * @param {string} text What it says.
     * @returns {HTMLElement}
     */
    function part(tag, className, text) {
        const el = document.createElement(tag);
        el.className = className;
        el.textContent = text;
        return el;
    }

    function say() {
        const said = words();
        if (!veil || !said || panel || hasStarted()) return;
        panel = part("div", "gl-boot-failure", "");
        panel.setAttribute("role", "alertdialog");
        panel.setAttribute("aria-modal", "true");
        panel.setAttribute("aria-labelledby", "gl-boot-guard-title");
        panel.setAttribute("aria-describedby", "gl-boot-guard-message");
        const title = part("h2", "gl-boot-failure__title", said.title);
        title.id = "gl-boot-guard-title";
        const message = part("p", "gl-boot-failure__message", said.advice);
        message.id = "gl-boot-guard-message";
        const actions = part("div", "gl-boot-failure__actions", "");
        const reload = part(
            "button",
            "gl-boot-failure__button gl-boot-failure__button--primary",
            said.reload
        );
        reload.setAttribute("type", "button");
        reload.dataset["glAction"] = "reload";
        reload.addEventListener("click", () => location.reload());
        actions.append(reload);
        panel.append(title, message, actions);
        veil.classList.add("gl-loader--error");
        veil.append(panel);
        reload.focus();
    }

    /** The boot has started, late or not: the library speaks from here on. */
    function standDown() {
        clearTimeout(timer);
        arrivals?.disconnect();
        observer.disconnect();
        window.removeEventListener("error", onError, true);
        if (!panel) return;
        panel.remove();
        veil?.classList.remove("gl-loader--error");
    }

    /**
     * A file that fails to load tells its own element, and the event does not bubble: caught on
     * the way down. A module script tells it for its imports too.
     *
     * @param {Event} event
     */
    function onError(event) {
        if (!(event.target instanceof HTMLScriptElement)) return;
        hasFailedScript = true;
        // Past the page's load, no other script may still start the application.
        if (document.readyState === "complete") say();
    }

    let timer = setTimeout(say, PATIENCE_MS);
    // A slow line is not a failure: each file that lands starts the wait again.
    const arrivals =
        typeof PerformanceObserver === "function"
            ? new PerformanceObserver(() => {
                  clearTimeout(timer);
                  timer = setTimeout(say, PATIENCE_MS);
              })
            : null;
    arrivals?.observe({ type: "resource" });
    const observer = new MutationObserver(() => {
        if (hasStarted()) standDown();
    });
    observer.observe(veil, { attributes: true, attributeFilter: ["data-gl-boot"] });
    window.addEventListener("error", onError, true);
    window.addEventListener("load", () => {
        // An optional plugin may fail while the application starts: only a boot that did not
        // begin is told.
        if (hasFailedScript) say();
    });
})();
