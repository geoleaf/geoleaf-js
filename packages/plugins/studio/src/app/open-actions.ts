/*!
 * @geoleaf-plugins/studio — opening a profile from the studio
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The "Open…" action: the author picks an archive or a profile the application serves, the files
 * are read under the guards of `services/open.ts`, and the draft replaces the current one — after
 * a confirmation when the current one has changes. The bytes are stored before the draft is
 * loaded, so a draft never names bytes the store lacks. What opening set aside is shown in a
 * dialog, file by file, and never kept on the quiet.
 */

import { chooseDialog, confirmDialog, tLabel } from "@geoleaf/host-runtime";

import { digestHex, sanitizeSvg } from "../adapters/files.js";
import { listServedProfiles, readServedProfile } from "../adapters/served-profile.js";
import { readZip, ZipRefusedError } from "../adapters/zip.js";
import type { ProfileDraft } from "../domain/draft.js";
import { isIdentifier } from "../domain/paths.js";
import {
    type OpenDeps,
    type OpenResult,
    PROFILE_ZIP_LIMITS,
    openProfile,
    unwrapFolder,
} from "../services/open.js";
import type { AssetStore } from "../services/persistence.js";
import { labelWith } from "../ui/dom.js";
import { askOpenSource, showSetAside } from "../ui/open-dialog.js";

/** What opening needs from the studio. */
interface OpenHost {
    /** Whether the current draft holds work a new one would drop: a change, or a resumed draft. */
    hasHistory(): boolean;
    /** Replaces the draft, starting a new session. */
    load(draft: ProfileDraft): void;
    /** Where the bytes go. */
    readonly bytes: AssetStore;
    /** Marks the action busy while the files are read. */
    busy(on: boolean): void;
    /** Announces a message. */
    say(message: string): void;
}

/** An identifier made from an archive's name, for a profile that declares none usable. */
function idFromName(name: string): string {
    const stem = name
        .replace(/\.zip$/i, "")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^[-_]+/, "")
        .slice(0, 64);
    return isIdentifier(stem) ? stem : "profil";
}

function pickZip(): Promise<File | null> {
    return new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".zip,application/zip";
        input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
        input.addEventListener("cancel", () => resolve(null), { once: true });
        input.click();
    });
}

/** Reads an archive; a translation key when it is refused before any file is looked at. */
async function openZip(file: File, deps: OpenDeps): Promise<OpenResult | string> {
    if (file.size > PROFILE_ZIP_LIMITS.maxTotalBytes) return "studio.open.zip.archive-too-large";
    let entries;
    try {
        entries = readZip(new Uint8Array(await file.arrayBuffer()), PROFILE_ZIP_LIMITS);
    } catch (error) {
        if (error instanceof ZipRefusedError) return `studio.open.zip.${error.reason}`;
        throw error;
    }
    const { entries: files, folder } = unwrapFolder(entries);
    return openProfile(files, idFromName(folder ?? file.name), deps);
}

function tell(title: string, message: string): Promise<unknown> {
    return chooseDialog({
        title,
        message,
        choices: [{ id: "ok", label: tLabel("studio.open.ok"), tone: "primary" }],
    });
}

/** Reads a profile once the source is known: a picked archive, or a profile the application serves. */
type ProfileReader = (deps: OpenDeps) => Promise<OpenResult | string>;

/** Asks where to open from, then for the archive if it is one; `null` when given up. */
async function chooseReader(): Promise<ProfileReader | null> {
    const choice = await askOpenSource(listServedProfiles());
    if (choice === null) return null;
    if (choice.kind !== "zip") {
        const { id } = choice;
        return (deps) => readServedProfile(id, deps);
    }
    const file = await pickZip();
    return file ? (deps) => openZip(file, deps) : null;
}

/** Whether the work in hand may be replaced — asked only when there is some. */
async function mayReplace(host: OpenHost): Promise<boolean> {
    if (!host.hasHistory()) return true;
    return confirmDialog({
        title: tLabel("studio.open.confirmTitle"),
        message: tLabel("studio.new.confirmText"),
        confirmLabel: tLabel("studio.open.confirm"),
        cancelLabel: tLabel("studio.new.cancel"),
        destructive: true,
    });
}

/** A profile read and turned into a draft. */
type Opened = Extract<OpenResult, { kind: "opened" }>;

/** Reads, the studio busy meanwhile; a failure or a refusal comes back as its message key. */
async function readProfile(host: OpenHost, read: ProfileReader): Promise<Opened | string> {
    const deps: OpenDeps = { digest: digestHex, store: host.bytes, sanitizeSvg };
    host.busy(true);
    host.say(tLabel("studio.open.reading"));
    let result: OpenResult | string;
    try {
        result = await read(deps);
    } catch {
        result = "studio.open.failed";
    } finally {
        host.busy(false);
    }
    return typeof result !== "string" && result.kind === "refused"
        ? `studio.open.${result.reason}`
        : result;
}

/**
 * Runs the "Open…" action.
 *
 * @param host - The studio.
 * @returns Resolves once the profile is opened, or the action given up.
 */
export async function openAction(host: OpenHost): Promise<void> {
    const read = await chooseReader();
    if (!read || !(await mayReplace(host))) return;
    const result = await readProfile(host, read);
    if (typeof result === "string") {
        host.say(tLabel(result));
        await tell(tLabel("studio.open.title"), tLabel(result));
        return;
    }
    host.load(result.draft);
    const done = labelWith("studio.open.done", { id: result.draft.id });
    host.say(done);
    // The bundle and the README are derived again on export: expected, and not worth a dialog.
    const reported = result.setAside.filter(
        (s) => s.reason !== "bundle" && s.reason !== "generated"
    );
    if (reported.length === 0) return;
    await showSetAside(
        done,
        labelWith("studio.open.setAside", { count: String(reported.length) }),
        reported.map((s) => ({ path: s.path, reason: tLabel(`studio.open.reason.${s.reason}`) }))
    );
}
