/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Holds in the shell the elements other modules build — a panel, the scale, the credits — and
 * gives each back to its place when the shell leaves.
 *
 * Most of them do not exist yet when the shell is drawn, and some belong to a bundle that has not
 * run: an element is taken now, or as soon as it appears.
 */

/** Takes elements in, and gives them back. */
export interface Adopter {
    /**
     * Moves the element `selector` names into `target`, now or when it appears.
     * Asked again for a target already served, it does nothing.
     */
    adopt(selector: string, target: HTMLElement, onAdopted?: (el: HTMLElement) => void): void;
    /** Gives everything back, last taken first, and stops waiting. */
    release(): void;
}

interface Request {
    readonly selector: string;
    readonly target: HTMLElement;
    onAdopted(el: HTMLElement): void;
}

interface Taken {
    readonly el: HTMLElement;
    readonly target: HTMLElement;
    readonly parent: ParentNode | null;
    readonly next: Node | null;
}

/** Puts an element back where it was, unless its owner has removed it meanwhile. */
function giveBack({ el, target, parent, next }: Taken): void {
    if (!target.contains(el) || !parent) return;
    parent.insertBefore(el, next?.parentNode === parent ? next : null);
}

/** Builds an adopter. */
export function createAdopter(): Adopter {
    let waiting: Request[] = [];
    let taken: Taken[] = [];
    let observer: MutationObserver | null = null;

    const take = ({ selector, target, onAdopted }: Request): boolean => {
        if (target.querySelector(selector)) return true;
        const el = document.querySelector<HTMLElement>(selector);
        if (!el) return false;
        taken.push({ el, target, parent: el.parentNode, next: el.nextSibling });
        target.append(el);
        onAdopted(el);
        return true;
    };

    const stopWaiting = (): void => {
        observer?.disconnect();
        observer = null;
    };

    const retry = (): void => {
        waiting = waiting.filter((request) => !take(request));
        if (waiting.length === 0) stopWaiting();
    };

    return {
        adopt(selector, target, onAdopted = () => undefined) {
            const request = { selector, target, onAdopted };
            if (take(request)) return;
            if (waiting.some((w) => w.selector === selector && w.target === target)) return;
            waiting.push(request);
            if (observer) return;
            observer = new MutationObserver(retry);
            observer.observe(document.body, { childList: true, subtree: true });
        },
        release() {
            stopWaiting();
            waiting = [];
            for (const entry of taken.reverse()) giveBack(entry);
            taken = [];
        },
    };
}
