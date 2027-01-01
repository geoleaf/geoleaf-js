/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * topic-filter.ts — which topics an MQTT filter covers, and what a message holds.
 */

/** A shared subscription is named after its group: `$share/<group>/<filter>`. */
const SHARED = /^\$share\/[^/]+\//;

/**
 * Whether a topic is one a filter covers: `+` stands for one level, a final `#` for the rest,
 * its parent included. A filter that starts with a wildcard leaves the topics in `$` out, which
 * are the server's own.
 */
export function covers(filter: string, topic: string): boolean {
    const wanted = filter.replace(SHARED, "").split("/");
    const levels = topic.split("/");
    if (topic.startsWith("$") && (wanted[0] === "#" || wanted[0] === "+")) return false;
    for (const [i, level] of wanted.entries()) {
        if (level === "#") return true;
        if (i >= levels.length || (level !== "+" && level !== levels[i])) return false;
    }
    return wanted.length === levels.length;
}

/** The value of a message: what its JSON says, else its text. */
export function decode(bytes: Uint8Array): unknown {
    const text = new TextDecoder().decode(bytes);
    try {
        const value: unknown = JSON.parse(text);
        return value;
    } catch {
        return text;
    }
}

/** What is sent: a text as it is, anything else as JSON. */
export function encode(payload: unknown): string {
    return typeof payload === "string" ? payload : (JSON.stringify(payload) ?? "");
}
