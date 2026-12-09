/*!
 * @geoleaf-plugins/studio — the editing session: draft, history, what changed
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The draft as the user works on it: the current draft, the drafts before it (undo) and after it
 * (redo), and the draft as it was opened, which says what is modified.
 *
 * A session is a value like the draft: every operation returns a new one.
 */

import type { Command } from "./commands/command.js";
import type { ProfileDraft } from "./draft.js";

/** How many steps undo can go back — beyond that, the oldest is forgotten. */
const HISTORY_LIMIT = 100;

/** A draft the history can return to, with the command that left it. */
interface Step {
    readonly draft: ProfileDraft;
    readonly command: Command;
}

/** The editing session. */
export interface Session {
    /** The draft as created, opened or restored — the reference for "modified". */
    readonly origin: ProfileDraft;
    /** The current draft. */
    readonly draft: ProfileDraft;
    /** Earlier drafts, most recent last. */
    readonly past: readonly Step[];
    /** Undone drafts, next one first. */
    readonly future: readonly Step[];
}

/**
 * Starts a session on a draft: no history, nothing modified.
 *
 * @param draft - A draft just created, opened or restored.
 * @returns The session.
 */
export function startSession(draft: ProfileDraft): Session {
    return { origin: draft, draft, past: [], future: [] };
}

/**
 * Applies a command. A command that changes nothing leaves the session as it is — no empty step
 * in the history, no redo lost.
 *
 * @param session - The session.
 * @param command - The change.
 * @returns The new session.
 */
export function execute(session: Session, command: Command): Session {
    const next = command.apply(session.draft);
    if (next === session.draft) return session;
    const past = [...session.past, { draft: session.draft, command }].slice(-HISTORY_LIMIT);
    return { origin: session.origin, draft: next, past, future: [] };
}

/**
 * Goes back one command.
 *
 * @param session - The session.
 * @returns The new session and the command undone, or `null` when there is nothing to undo.
 */
export function undo(session: Session): { session: Session; command: Command } | null {
    const last = session.past[session.past.length - 1];
    if (!last) return null;
    const future = [{ draft: session.draft, command: last.command }, ...session.future];
    return {
        session: {
            origin: session.origin,
            draft: last.draft,
            past: session.past.slice(0, -1),
            future,
        },
        command: last.command,
    };
}

/**
 * Replays the command last undone.
 *
 * @param session - The session.
 * @returns The new session and the command redone, or `null` when there is nothing to redo.
 */
export function redo(session: Session): { session: Session; command: Command } | null {
    const next = session.future[0];
    if (!next) return null;
    const past = [...session.past, { draft: session.draft, command: next.command }];
    return {
        session: {
            origin: session.origin,
            draft: next.draft,
            past,
            future: session.future.slice(1),
        },
        command: next.command,
    };
}

/**
 * The paths modified since the draft was opened: added, removed, or changed — JSON files and data
 * files alike.
 *
 * A file the commands did not touch is the very same object in both drafts, so the comparison
 * is by reference — a file changed then changed back still counts, as an editor's "modified"
 * mark does until saved.
 *
 * @param session - The session.
 * @returns The modified paths.
 */
export function modifiedPaths(session: Session): Set<string> {
    const out = new Set<string>();
    const { origin, draft } = session;
    for (const [path, file] of draft.files) if (origin.files.get(path) !== file) out.add(path);
    for (const path of origin.files.keys()) if (!draft.files.has(path)) out.add(path);
    for (const [path, asset] of draft.assets) if (origin.assets.get(path) !== asset) out.add(path);
    for (const path of origin.assets.keys()) if (!draft.assets.has(path)) out.add(path);
    return out;
}
