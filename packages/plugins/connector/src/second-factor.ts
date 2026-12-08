/*!
 * GeoLeaf Connector — Second factor
 * The second step of a "pair" sign-in: how a refusal announces it, and how the code is sent.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * `auth.secondFactor`: a sign-in in two steps, under `contract: "pair"`.
 *
 * The first call posts `{ login, password }` as usual. A server that wants a second factor
 * answers `403` with a refusal code saying so and, in the refusal's body, an opaque single-use
 * challenge and its lifetime. The second call posts `{ challenge, code }` to the SAME endpoint
 * and receives the same pair as a one-step sign-in. This module holds the setting, its
 * validation, and the reading of the challenge; the exchanges are `auth-pair-client.ts`'s, the
 * window's step is `second-factor-step.ts`'s.
 *
 * 🛑 The password is not kept for the second step: the challenge is what proves the first one.
 */

/** How the server speaks of its second step — the object `auth.secondFactor`. */
export interface SecondFactorOptions {
    /**
     * The refusal code with which the server announces the second step, on a `403`: the
     * problem's `code` or `error` member, what `auth.readRefusal` read, or — under this setting
     * only — the `code` or `error` member of a plain JSON body. Required. The refusals of the
     * second call are read the same way.
     */
    readonly refusalCode: string;
    /** Dotted path of the challenge in the refusal's body. Default: `"challenge"`. */
    readonly challengePath?: string;
    /**
     * Dotted path of the challenge's lifetime, in seconds, in the refusal's body. Default:
     * `"expires_in"`. Without a readable lifetime, only the server decides when it expires.
     */
    readonly expiresInPath?: string;
    /** Name of the member that carries the challenge in the second call. Default: `"challenge"`. */
    readonly challengeField?: string;
    /** Name of the member that carries the code in the second call. Default: `"code"`. */
    readonly codeField?: string;
    /**
     * The refusal code of a wrong code: the challenge stays valid and the window asks again.
     * Without it, a wrong code answered `401` or `400` sends the window back to the password.
     */
    readonly invalidCodeRefusal?: string;
    /**
     * The refusal code of an expired or already used challenge: the window goes back to the
     * password and says why. A `401` or `400` of any code but `invalidCodeRefusal` is read the
     * same way.
     */
    readonly expiredRefusal?: string;
}

/** A second step the server asked for: the challenge, and when it expires. */
export interface SecondFactorChallenge {
    /** The opaque challenge — sent back as is, never shown, logged nor dispatched. */
    readonly challenge: string;
    /** Its lifetime, in seconds, when the refusal said it. */
    readonly expiresIn?: number;
}

/** The members of `auth.secondFactor` that name a path or a member. */
const NAME_MEMBERS = ["challengePath", "expiresInPath", "challengeField", "codeField"] as const;

/** The members of `auth.secondFactor` that name a refusal code. */
const CODE_MEMBERS = ["refusalCode", "invalidCodeRefusal", "expiredRefusal"] as const;

function _isName(value: unknown): value is string {
    return typeof value === "string" && value.trim() !== "";
}

/**
 * What is wrong with `auth.secondFactor` — `null` when it is absent or well formed: an object
 * whose `refusalCode` is a non-empty string, and whose other members, when present, are
 * non-empty strings too. `config.ts` turns the answer into its `ConfigError`.
 */
export function secondFactorProblem(value: unknown): string | null {
    if (value === undefined) return null;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return "auth.secondFactor must be an object.";
    }
    const options = value as Record<string, unknown>;
    if (!_isName(options["refusalCode"])) {
        return "auth.secondFactor.refusalCode must be a non-empty string.";
    }
    for (const member of [...NAME_MEMBERS, ...CODE_MEMBERS]) {
        const v = options[member];
        if (v !== undefined && !_isName(v)) {
            return `auth.secondFactor.${member} must be a non-empty string.`;
        }
    }
    return null;
}

/** The value at a dotted path of `body` — `undefined` when any step is missing. */
function _at(body: unknown, path: string): unknown {
    let value: unknown = body;
    for (const key of path.split(".")) {
        if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
        value = (value as Record<string, unknown>)[key];
    }
    return value;
}

/**
 * The challenge a refusal's body carries — `null` when it carries none: the sign-in then fails
 * as it would without the setting.
 *
 * @param body - The refusal's parsed body.
 * @param options - `auth.secondFactor`.
 */
export function challengeOf(
    body: unknown,
    options: SecondFactorOptions
): SecondFactorChallenge | null {
    const challenge = _at(body, options.challengePath ?? "challenge");
    if (typeof challenge !== "string" || challenge === "") return null;
    const expiresIn = _at(body, options.expiresInPath ?? "expires_in");
    const usable = typeof expiresIn === "number" && Number.isFinite(expiresIn) && expiresIn > 0;
    return { challenge, ...(usable && { expiresIn }) };
}

/**
 * The refusal code a plain JSON body carries — its `code`, or its `error` — when neither a problem
 * nor `auth.readRefusal` gave one. Read for the two steps of this setting only: elsewhere, a body
 * that is not problem details is the host's to read.
 */
export function bodyCodeOf(body: unknown): string | undefined {
    if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
    for (const key of ["code", "error"]) {
        const value = (body as Record<string, unknown>)[key];
        if (typeof value === "string" && value !== "") return value;
    }
    return undefined;
}

/** The body of the second call: the challenge and the code, under the names the server reads. */
export function secondStepBody(
    challenge: string,
    code: string,
    options: SecondFactorOptions
): Record<string, string> {
    return {
        [options.challengeField ?? "challenge"]: challenge,
        [options.codeField ?? "code"]: code,
    };
}

/**
 * What a refusal of the second call means for the window: `wrongCode` keeps the challenge,
 * `expired` goes back to the password, `other` keeps the challenge and says the server's words.
 */
export function secondStepRefusal(
    status: number | undefined,
    code: string | undefined,
    options: SecondFactorOptions
): "wrongCode" | "expired" | "other" {
    if (code !== undefined && code === options.invalidCodeRefusal) return "wrongCode";
    if (code !== undefined && code === options.expiredRefusal) return "expired";
    if (status === 401 || status === 400) return "expired";
    return "other";
}
