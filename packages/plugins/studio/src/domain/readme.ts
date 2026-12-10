/*!
 * @geoleaf-plugins/studio — the README of an exported profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The README the export writes at the root of the profile: what to do with the folder. It is
 * derived from the draft every time and never read back — an opened profile's README is replaced.
 */

/** Translates a key of the studio's dictionaries, with `{name}` parameters. */
export type Translate = (key: string, params?: Readonly<Record<string, string>>) => string;

/** What the README says about one profile. */
interface ReadmeFacts {
    readonly id: string;
    readonly label: string;
    /** The plugins the profile's layers need, sorted. */
    readonly plugins: readonly string[];
    /** The name of the compiled bundle. */
    readonly bundleFile: string;
}

/**
 * Writes the README of an exported profile, in the studio's language.
 *
 * @param facts - The profile.
 * @param t - The studio's translation.
 * @returns Markdown text, ending with a newline.
 */
export function readmeText(facts: ReadmeFacts, t: Translate): string {
    const { id, label, bundleFile } = facts;
    const lines = [
        `# ${t("studio.readme.title", { label, id })}`,
        "",
        t("studio.readme.intro", { bundleFile }),
        "",
        `## ${t("studio.readme.plugins")}`,
        "",
        ...(facts.plugins.length > 0
            ? facts.plugins.map((p) => `- \`${p}\``)
            : [t("studio.readme.plugins.none")]),
        "",
        `## ${t("studio.readme.deposit")}`,
        "",
        t("studio.readme.deposit.local", { id }),
        "",
        "```json",
        JSON.stringify({ data: { profilesBasePath: "profiles", activeProfile: id } }, null, 2),
        "```",
        "",
        t("studio.readme.deposit.switcher", { id }),
        "",
        `## ${t("studio.readme.remote")}`,
        "",
        t("studio.readme.remote.body"),
        "",
    ];
    return `${lines.join("\n")}\n`;
}
