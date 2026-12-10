/*!
 * @geoleaf-plugins/studio — validating, exporting and publishing from the studio
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the validation and export tabs ask for, turned into work: the validators and the settings
 * descriptor are loaded on first use, the draft is compiled, and the archive is downloaded or the
 * files are written to the application's server. Nothing here changes the draft; the outcome is
 * kept for the tabs to show and announced.
 */

import { confirmDialog, downloadBlob, tLabel } from "@geoleaf/host-runtime";
import { gzipSync } from "fflate";

import { digestHex } from "../adapters/files.js";
import { httpTransport, publicationFolder } from "../adapters/publish-http.js";
import { writeZip } from "../adapters/zip.js";
import type { Finding } from "../domain/checks.js";
import type { ProfileDraft } from "../domain/draft.js";
import { compileProfile, type CompiledProfile, type CompileResult } from "../services/compile.js";
import type { Descriptor } from "../services/descriptor.js";
import { ExportError, archiveFiles } from "../services/export.js";
import type { AssetStore } from "../services/persistence.js";
import { planPublication, removeOrphans, runPublication } from "../services/publish.js";
import { type Validators, loadValidators } from "../services/validate.js";
import type { ExportView, PublishLine, ValidationView } from "../ui/output-tab.js";
import { labelWith } from "../ui/dom.js";

/** What these actions need from the controller. */
interface OutputHost {
    draft(): ProfileDraft;
    readonly bytes: AssetStore;
    /** The settings descriptor, fetched if need be. */
    descriptor(): Promise<Descriptor>;
    /** Announces a message. */
    say(message: string): void;
    /** Redraws the window. */
    redraw(): void;
    /** Tells the session the draft is now what the server serves. */
    published(): void;
}

/** The actions, and the state the two tabs read. */
export interface OutputActions {
    validation(): ValidationView;
    exportView(): ExportView;
    validate(): Promise<void>;
    exportZip(): Promise<void>;
    publish(): Promise<void>;
    removeOrphans(): Promise<void>;
    /** Forgets the outcomes, for a new draft. */
    reset(): void;
}

interface State {
    findings: Finding[] | null;
    /** The draft the findings judge: an edit makes them stale. */
    judged: ProfileDraft | null;
    running: boolean;
    /** The outcome of the last publication, line by line. */
    published?: PublishLine[];
    /** Files the last publication left unread, offered for removal. */
    orphans?: string[];
}

/**
 * Creates the actions of the validation and export tabs.
 *
 * @param host - The controller.
 * @returns The actions.
 */
export function createOutputActions(host: OutputHost): OutputActions {
    const state: State = { findings: null, judged: null, running: false };
    let validators: Validators | null = null;

    const busy = async <T>(work: () => Promise<T>): Promise<T | undefined> => {
        if (state.running) return undefined;
        state.running = true;
        host.redraw();
        try {
            return await work();
        } finally {
            state.running = false;
            host.redraw();
        }
    };

    const compile = async (): Promise<CompileResult> => {
        validators ??= await loadValidators();
        const draft = host.draft();
        const result = await compileProfile(draft, {
            descriptor: await host.descriptor(),
            validators,
            digest: digestHex,
        });
        state.findings = [
            ...(result.kind === "compiled" ? [] : result.validation.errors),
            ...(result.kind === "compiled"
                ? result.profile.validation.warnings
                : result.validation.warnings),
        ];
        state.judged = draft;
        return result;
    };

    const announceBlocked = (): void => {
        const errors = state.findings?.filter((f) => f.severity === "error").length ?? 0;
        host.say(labelWith("studio.export.blocked", { errors: String(errors) }));
    };

    return {
        validation: () => ({
            findings: state.judged === host.draft() ? state.findings : null,
            running: state.running,
        }),
        exportView: () => ({
            errors:
                state.judged === host.draft()
                    ? (state.findings?.filter((f) => f.severity === "error").length ?? null)
                    : null,
            running: state.running,
            canPublish: publicationFolder(host.draft().id, document.baseURI) !== null,
            ...(state.published ? { published: state.published } : {}),
            ...(state.orphans ? { orphans: state.orphans } : {}),
        }),
        validate: async () => {
            await busy(compile);
            const errors = state.findings?.filter((f) => f.severity === "error").length ?? 0;
            host.say(
                labelWith("studio.validate.summary", {
                    errors: String(errors),
                    warnings: String((state.findings?.length ?? 0) - errors),
                })
            );
        },
        exportZip: async () => {
            await busy(async () => {
                const result = await compile();
                if (result.kind === "blocked") return announceBlocked();
                await downloadArchive(host, result.profile);
            });
        },
        publish: async () => {
            const folder = publicationFolder(host.draft().id, document.baseURI);
            if (!folder) return;
            await busy(async () => {
                const result = await compile();
                if (result.kind === "blocked") return announceBlocked();
                await publishTo(host, state, result.profile, folder);
            });
        },
        removeOrphans: async () => {
            const folder = publicationFolder(host.draft().id, document.baseURI);
            if (folder && (await confirmClean(state.orphans ?? []))) {
                await busy(() => cleanUp(host, state, folder));
            }
        },
        reset: () => {
            state.findings = null;
            state.judged = null;
            delete state.published;
            delete state.orphans;
        },
    };
}

/**
 * Publishes a compiled profile to the folder the application reads it from, after a confirmation
 * when another profile is served there; the report goes to the state.
 */
async function publishTo(
    host: OutputHost,
    state: State,
    profile: CompiledProfile,
    folder: URL
): Promise<void> {
    const transport = httpTransport(folder);
    const deps = { transport, store: host.bytes, digest: digestHex, gzip: gzipSync };
    let plan: Awaited<ReturnType<typeof planPublication>>;
    try {
        plan = await planPublication(profile.id, profile.sources, profile.assets, deps);
    } catch (error) {
        // Nothing was written: the server could not be read to plan the writes.
        const reason = error instanceof Error ? error.message : String(error);
        // The report of an earlier publication would sit under « nothing was written ».
        delete state.published;
        delete state.orphans;
        host.say(labelWith("studio.publish.planFailed", { reason }));
        return;
    }
    if (plan.otherProfile !== null) {
        const replace = await confirmDialog({
            title: tLabel("studio.publish.otherTitle"),
            message: labelWith("studio.publish.otherText", { id: plan.otherProfile }),
            confirmLabel: tLabel("studio.publish.replace"),
            cancelLabel: tLabel("studio.open.cancel"),
            destructive: true,
        });
        if (!replace) return;
    }
    const total = plan.steps.length;
    host.say(labelWith("studio.publish.started", { total: String(total) }));
    const milestones = progressMilestones(total);
    const report = await runPublication(plan, transport, (_step, index) => {
        if (milestones.has(index + 1)) {
            host.say(
                labelWith("studio.publish.progress", {
                    done: String(index + 1),
                    total: String(total),
                })
            );
        }
    });
    state.published = [
        ...report.done.map((s) => ({ path: s.path, ok: true })),
        ...(report.failed ? [{ path: report.failed.path, ok: false }] : []),
    ];
    state.orphans = report.failed ? [] : [...plan.orphans];
    if (!report.failed) {
        // The browser's copy of profile.json is replaced, so a reload shows what was published.
        await transport.read("profile.json").catch(() => null);
        host.published();
    }
    const profileWritten = report.done.some((step) => step.role === "profile");
    host.say(
        !report.failed
            ? labelWith(plan.unchanged > 0 ? "studio.publish.doneKept" : "studio.publish.done", {
                  count: String(report.done.length),
                  kept: String(plan.unchanged),
              })
            : profileWritten
              ? labelWith("studio.publish.stoppedAfterProfile", { path: report.failed.path })
              : labelWith("studio.publish.stopped", { path: report.failed.path })
    );
}

/**
 * The step counts at which a long publication says where it is: a quarter, a half, three
 * quarters. A short one, done before a reader could hear them, says nothing in between.
 */
function progressMilestones(total: number): ReadonlySet<number> {
    if (total < 8) return new Set();
    return new Set([1, 2, 3].map((q) => Math.round((total * q) / 4)));
}

/** Asks before deleting files from the server: it cannot be undone. */
async function confirmClean(orphans: readonly string[]): Promise<boolean> {
    if (orphans.length === 0) return false;
    return confirmDialog({
        title: tLabel("studio.publish.cleanTitle"),
        message: labelWith("studio.publish.cleanText", { count: String(orphans.length) }),
        confirmLabel: tLabel("studio.publish.delete"),
        cancelLabel: tLabel("studio.open.cancel"),
        destructive: true,
    });
}

/** Removes the files the last publication left unread; the ones refused stay listed. */
async function cleanUp(host: OutputHost, state: State, folder: URL): Promise<void> {
    const orphans = state.orphans ?? [];
    const refused = await removeOrphans(orphans, httpTransport(folder));
    state.orphans = refused;
    host.say(
        labelWith("studio.publish.cleaned", { count: String(orphans.length - refused.length) })
    );
}

/** Writes the archive of a compiled profile and hands it to the browser as `<id>.zip`. */
async function downloadArchive(host: OutputHost, profile: CompiledProfile): Promise<void> {
    const draft = host.draft();
    try {
        const files = await archiveFiles(profile, draft, host.bytes, labelWith);
        const zip = writeZip(files);
        await downloadBlob(new Blob([zip], { type: "application/zip" }), `${draft.id}.zip`);
        host.say(labelWith("studio.export.done", { file: `${draft.id}.zip` }));
    } catch (error) {
        const key = error instanceof ExportError ? "studio.export.missing" : "studio.export.failed";
        host.say(tLabel(key));
    }
}
