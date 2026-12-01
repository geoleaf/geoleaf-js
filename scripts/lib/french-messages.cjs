"use strict";
/**
 * french-messages.cjs — the French a library hands to whoever reads its errors and its logs.
 *
 * ## Why a module of its own
 *
 * `check-comment-lang.cjs` (CLANG-04) judges the MESSAGES of the shipped code, beside its
 * comments. A comment is judged on two distinct stop-words, because one alone may be a variable
 * name quoted in prose. A message is short — « Couche introuvable » has no stop-word at all — so
 * it is judged on ONE French word, accents included, over a list of its own.
 *
 * ## What counts as a message
 *
 * A string literal (or a template's text) that reaches a person who is not reading the source:
 *
 * - an argument of `new XxxError(…)` or of `Error(…)` — never of any call whose name merely ENDS
 *   in `Error`: a form's `showError(t("…", "…"))` shows interface text, not an error message;
 * - an argument of `console.*`, of `Log.*` and of the loggers that wrap it (`AppLog`, `_log`…);
 * - a constant of the same file passed to one of them;
 * - the `message:` property of an object.
 *
 * Interface text is OUT: the French fallback of a label (`t()`, `tLabel()`, `getLabel()`) is
 * correct where it stands. The arguments of those calls are not read, nor what follows their
 * `??` or `||`.
 *
 * ⚠️ WHAT IT CANNOT SEE, and it is written rather than hidden: a text built in ANOTHER file and
 * handed over through a variable or a return value. The translation pass read those by hand.
 *
 * @module scripts/lib/french-messages
 */

const ts = require("typescript");

/** Calls whose arguments are interface text, never a message. */
const LABEL_CALLS = new Set(["t", "tLabel", "getLabel", "label", "_t", "_label"]);

/** Loggers: the object a method is called on. */
const LOGGERS = /^(?:_?[lL]og|_?AppLog|_?Logger|console|_?log|logger|_Log)$/;

/**
 * French words that no English message of this repo carries. One is enough: a message is short.
 * Words spelled alike in both languages (« plan », « image », « message ») are absent by design.
 */
const FRENCH_WORDS = new Set(
    (
        "le la les des une est pour avec dans pas sur qui que ne du cette ces sont mais donc aux " +
        "aucun aucune sans ou et par plus moins sous entre depuis encore jamais toujours " +
        "introuvable invalide invalides manquant manquante manquants absent absente absents " +
        "impossible refus perdu perdue vide inconnu inconnue attendu attendue " +
        "couche couches fichier fichiers carte cartes chargement chargeur erreur erreurs " +
        "échec avertissement valeur valeurs clé champ champs sauvegarde suppression " +
        "requête serveur réseau navigateur moteur jeton jetons saisie saisies " +
        "requiert objet objets valide valides doit doivent peut peuvent trop lors dont leur leurs " +
        "un cet celui chaque nombre tableau donnee donnees couleur largeur hauteur utiliser " +
        "nouveau nouvelle deja liste attente retrait ajout lecture ecriture envoi ouverture " +
        "fermeture fenetre conteneur ignoree ignores colonne colonnes entier illisible " +
        "indisponible injoignable disponible disponibles onglet onglets parmi profil profils " +
        "rendu statut quarantaine changement"
    ).split(" ")
);

/** An accented letter French uses and the English of this repo does not. */
const ACCENT = /[àâæçéèêëîïôœùûüÿ]/i;

/** A French elision — « l'… », « d'… », « qu'… » — that no English contraction looks like. */
const ELISION = /\b(?:[ldnscj]|qu)['’][a-zàâéèêîô]{2,}/i;

/**
 * True when `text` carries French.
 *
 * ⚠️ `ou`, `et`, `par`, `plus`, `absent`, `impossible`, `invalide` are judged in company: alone,
 * they are English words or fragments of identifiers. « non-… » and « sans-serif » are compounds
 * English uses, and are removed before the words are read.
 *
 * @param {string} text The literal, as a person reads it.
 * @returns {boolean}
 */
function isFrenchMessage(text) {
    if (ACCENT.test(text) || ELISION.test(text)) return true;
    const cleaned = text
        .replace(/\b(?:non|sans)-[a-z]+/gi, " ")
        .replace(/[`'"][^`'"\s]*[`'"]/g, " ");
    const words = cleaned.toLowerCase().match(/[a-z]+/g) ?? [];
    const ambiguous = new Set(["ou", "et", "par", "plus", "absent", "impossible", "sur", "est"]);
    let weak = 0;
    for (const word of words) {
        if (!FRENCH_WORDS.has(word)) continue;
        if (!ambiguous.has(word)) return true;
        weak += 1;
    }
    return weak >= 2;
}

/** The name a call expression is made through — `a.b.c` gives `["a.b", "c"]`. */
function calleeOf(node) {
    const callee = node.expression;
    if (ts.isIdentifier(callee)) return { object: null, name: callee.text };
    if (ts.isPropertyAccessExpression(callee)) {
        const target = callee.expression;
        const object = ts.isIdentifier(target)
            ? target.text
            : ts.isPropertyAccessExpression(target)
              ? target.name.text
              : null;
        return { object, name: callee.name.text };
    }
    return { object: null, name: null };
}

/** Whether the arguments of `node` are messages. */
function isMessageCall(node) {
    const { object, name } = calleeOf(node);
    if (name === null) return false;
    if (ts.isNewExpression(node)) return /Error$/.test(name);
    if (object === null) return name === "Error" || LOGGERS.test(name);
    return LOGGERS.test(object);
}

/**
 * The French messages of one source.
 *
 * @param {string} file Its path, for the parser and the report.
 * @param {string} source Its text.
 * @returns {{ read: number, french: { line: number, text: string }[] }} How many message literals
 *   were read, and those that carry French.
 */
function frenchMessagesOf(file, source) {
    const kind = /\.tsx?$/.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
    /** @type {Map<string, import("typescript").Expression>} */
    const constants = new Map();
    /** @type {Set<import("typescript").Node>} */
    const seen = new Set();
    /** @type {Set<import("typescript").Node>} */
    const followed = new Set();
    let read = 0;
    /** @type {{ line: number, text: string }[]} */
    const french = [];

    const judge = (node, text) => {
        if (seen.has(node)) return;
        seen.add(node);
        read += 1;
        if (!isFrenchMessage(text)) return;
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        french.push({ line: line + 1, text });
    };

    /** Reads every literal under `node`, labels excluded, constants followed once. */
    const readLiterals = (node) => {
        if (ts.isCallExpression(node)) {
            const { name } = calleeOf(node);
            if (name !== null && LABEL_CALLS.has(name)) return;
        }
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
            judge(node, node.text);
            return;
        }
        if (ts.isTemplateExpression(node)) {
            judge(
                node,
                [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" ")
            );
            node.templateSpans.forEach((s) => readLiterals(s.expression));
            return;
        }
        if (
            ts.isBinaryExpression(node) &&
            (node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken ||
                node.operatorToken.kind === ts.SyntaxKind.BarBarToken) &&
            ts.isCallExpression(node.left) &&
            LABEL_CALLS.has(calleeOf(node.left).name ?? "")
        ) {
            // `getLabel(key) ?? "Texte"` — the right-hand side is that label's French fallback.
            return;
        }
        if (ts.isPropertyAccessExpression(node)) {
            // The member's NAME is not a reference to a constant of the same name.
            readLiterals(node.expression);
            return;
        }
        if (ts.isIdentifier(node)) {
            const value = constants.get(node.text);
            // Followed once: two scopes may bind one name, and each to the other.
            if (!value || followed.has(value)) return;
            followed.add(value);
            readLiterals(value);
            return;
        }
        ts.forEachChild(node, readLiterals);
    };

    const collect = (node) => {
        if (
            ts.isVariableDeclaration(node) &&
            ts.isIdentifier(node.name) &&
            node.initializer &&
            (ts.isStringLiteralLike(node.initializer) ||
                ts.isTemplateExpression(node.initializer) ||
                ts.isBinaryExpression(node.initializer))
        ) {
            constants.set(node.name.text, node.initializer);
        }
        ts.forEachChild(node, collect);
    };
    collect(sf);

    const visit = (node) => {
        if ((ts.isCallExpression(node) || ts.isNewExpression(node)) && isMessageCall(node)) {
            (node.arguments ?? []).forEach(readLiterals);
        } else if (
            ts.isPropertyAssignment(node) &&
            (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
            node.name.text === "message"
        ) {
            readLiterals(node.initializer);
        }
        ts.forEachChild(node, visit);
    };
    visit(sf);
    french.sort((a, b) => a.line - b.line);
    return { read, french };
}

module.exports = { frenchMessagesOf, isFrenchMessage };
