/*!
 * GeoLeaf Connector — Second factor step of the login window
 * The code field the window shows when the server asks for a second step.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The login window's second step, under `auth.secondFactor`.
 *
 * The same form changes face: the identifier and the password leave, a code field comes — numeric
 * keyboard, and the one-time code the device offers (`autocomplete="one-time-code"`) — with a
 * button to send it and one to start again from the password. The challenge stays in this
 * closure, and nowhere else: never in the DOM, never in an event, never in a message.
 *
 * A wrong code keeps the challenge and asks again. An expired challenge — the server says so, or
 * its lifetime ran out on the device — goes back to the password, saying why.
 */

import { announce, setBusy, tLabel as t } from "@geoleaf/host-runtime";
import type { ConnectorConfig } from "./config.js";
import { AuthError } from "./auth-client.js";
import { confirmSignIn } from "./sign-in.js";
import { secondStepRefusal } from "./second-factor.js";
import type { FormElements } from "./login-form.js";

/** What the step needs from the form it lives in. */
interface StepHost {
    /** Shows a message in the form's error line, marking `fields` invalid. */
    showError(msg: string, reason?: string, fields?: HTMLInputElement[]): void;
    clearError(): void;
    /** The form's handling of any other failure: its message, and `login-failed`. */
    fail(err: unknown): void;
    /** Tells the host a refusal of this step — `login-failed`, without the challenge. */
    announceRefusal(err: AuthError): void;
    /** What a sign-in that concluded does: close, announce, resolve. */
    succeed(): void;
}

/** The second step of one login window. */
interface SecondFactorStep {
    /** Whether the form is showing the code field. */
    isActive(): boolean;
    /** Shows the code field for `challenge`, valid `expiresIn` seconds when the server said so. */
    enter(challenge: string, expiresIn?: number): void;
    /** Sends the code typed. */
    submit(): Promise<void>;
}

/** The elements of the step, built once per window. */
interface StepElements {
    root: HTMLDivElement;
    input: HTMLInputElement;
    restart: HTMLButtonElement;
}

function _buildStep(): StepElements {
    const root = document.createElement("div");
    root.className = "gc-second-factor";
    const hint = document.createElement("p");
    hint.id = "gc-code-hint";
    hint.className = "gc-hint";
    hint.textContent = _hintText();
    const label = document.createElement("label");
    label.setAttribute("for", "gc-code");
    label.textContent = t("connector.secondFactor.codeLabel", "Code");
    const input = document.createElement("input");
    input.id = "gc-code";
    input.type = "text";
    input.inputMode = "numeric";
    input.setAttribute("autocomplete", "one-time-code");
    input.setAttribute("aria-describedby", hint.id);
    input.required = true;
    const restart = document.createElement("button");
    restart.type = "button";
    restart.className = "gc-restart";
    restart.textContent = t("connector.secondFactor.restart", "Recommencer");
    root.append(hint, label, input);
    return { root, input, restart };
}

/** The first step's fields and their labels — what the second step hides. */
function _firstStep(els: FormElements): HTMLElement[] {
    const labels = [els.loginInput, els.passwordInput].map((input) =>
        els.form.querySelector<HTMLLabelElement>(`label[for="${input.id}"]`)
    );
    return [els.loginInput, els.passwordInput, ...labels].filter(
        (el): el is HTMLInputElement | HTMLLabelElement => el !== null
    );
}

/**
 * Creates the second step of the form `els`. It builds nothing until the server asks for it.
 *
 * @param els - The form.
 * @param config - The configuration in force; `auth.secondFactor` is read there.
 * @param host - What the form lends the step.
 */
export function createSecondFactorStep(
    els: FormElements,
    config: ConnectorConfig,
    host: StepHost
): SecondFactorStep {
    let step: StepElements | null = null;
    let challenge: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const setLabel = (busy: boolean): void => {
        els.submitBtn.textContent = busy
            ? t("connector.secondFactor.submitting", "Vérification…")
            : t("connector.secondFactor.submit", "Valider");
    };

    /** Back to the password — with a message when the challenge is the reason. */
    const leave = (message?: string): void => {
        challenge = null;
        clearTimeout(timer);
        if (!step) return;
        step.input.value = "";
        step.root.remove();
        step.restart.remove();
        delete els.codeInput;
        for (const el of _firstStep(els)) el.hidden = false;
        els.submitBtn.textContent = t("connector.modal.submit", "Se connecter");
        host.clearError();
        if (message) host.showError(message, undefined, [els.passwordInput]);
        els.passwordInput.focus();
    };

    const enter = (received: string, expiresIn?: number): void => {
        step ??= _buildStep();
        step.restart.onclick = () => leave();
        challenge = received;
        for (const el of _firstStep(els)) el.hidden = true;
        els.form.insertBefore(step.root, els.errorEl);
        els.submitBtn.after(step.restart);
        els.codeInput = step.input;
        setLabel(false);
        host.clearError();
        step.input.focus();
        announce(_hintText(), { key: "connector-second-factor" });
        clearTimeout(timer);
        if (expiresIn !== undefined) {
            timer = setTimeout(() => {
                if (els.card.isConnected && challenge === received) leave(_expiredText());
            }, expiresIn * 1000);
        }
    };

    const submit = async (): Promise<void> => {
        if (!step || challenge === null) return;
        const input = step.input;
        host.clearError();
        const code = input.value.trim();
        if (!code) {
            host.showError(t("connector.secondFactor.emptyCode", "Saisissez le code."), undefined, [
                input,
            ]);
            return;
        }
        setBusy(els.submitBtn, true);
        input.readOnly = true;
        setLabel(true);
        input.value = "";
        try {
            await confirmSignIn(config, challenge, code);
        } catch (err) {
            setBusy(els.submitBtn, false);
            input.readOnly = false;
            setLabel(false);
            const kept = _onFailure(err, { input, host, config, leave });
            if (kept) setLabel(false);
            return;
        }
        challenge = null;
        clearTimeout(timer);
        host.succeed();
    };

    return { isActive: () => challenge !== null, enter, submit };
}

/**
 * What a failed second step deserves: a wrong code keeps the challenge and asks again, an expired
 * one goes back to the password, anything else is the form's (network, `429`, server error) —
 * the challenge kept. Every refusal is told to the host, without the challenge.
 *
 * @returns `true` when the form stays on the code field.
 */
function _onFailure(
    err: unknown,
    ctx: {
        input: HTMLInputElement;
        host: StepHost;
        config: ConnectorConfig;
        leave: (message?: string) => void;
    }
): boolean {
    if (!(err instanceof AuthError) || err.status === undefined) {
        ctx.host.fail(err);
        return true;
    }
    const options = ctx.config.auth?.secondFactor ?? { refusalCode: "" };
    const kind = secondStepRefusal(err.status, err.code, options);
    if (kind === "other") {
        ctx.host.fail(err);
        return true;
    }
    if (kind === "wrongCode") {
        ctx.host.showError(
            t("connector.secondFactor.wrongCode", "Code incorrect. Réessayez."),
            err.serverMessage,
            [ctx.input]
        );
        ctx.input.focus();
    } else {
        ctx.leave(_expiredText());
    }
    ctx.host.announceRefusal(err);
    return kind === "wrongCode";
}

function _hintText(): string {
    return t(
        "connector.secondFactor.hint",
        "Saisissez le code de votre application d'authentification."
    );
}

function _expiredText(): string {
    return t("connector.secondFactor.expired", "Le code a expiré. Reconnectez-vous.");
}
