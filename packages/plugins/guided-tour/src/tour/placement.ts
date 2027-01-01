/*!
 * @geoleaf-plugins/guided-tour — Where the drop and the bubble go
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Pure geometry: the drop against the thing shown, its tip towards it, the bubble beyond the drop.
 * Built that way, the bubble never covers what it explains.
 */

/** A box, in pixels of the window. */
export interface Box {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

/** The side of the target the drop stands on. */
type Side = "below" | "above" | "right" | "left";

/** What is placed. */
export interface Placement {
    readonly bubble: { readonly x: number; readonly y: number };
    /** Absent when there is no room for it: the bubble then stands alone. */
    readonly drop?: { readonly x: number; readonly y: number; readonly side: Side };
}

/** What the placement depends on. */
export interface Room {
    /** The thing shown. Absent: the bubble stands alone. */
    readonly target?: Box;
    readonly bubble: { readonly width: number; readonly height: number };
    /** The window. */
    readonly view: Box;
    /** What is better left uncovered: the open panels. */
    readonly avoid: readonly Box[];
    /** On a phone: the top of the bars at the foot of the screen. The bubble stands on them. */
    readonly foot?: number;
}

/** Size of the drop's frame. */
export const DROP = 54;
const GAP = 4;
const MARGIN = 8;
/** Above this share of the window, the target is a region: the drop points at its middle. */
const REGION_SHARE = 0.3;

const right = (b: Box): number => b.x + b.width;
const bottom = (b: Box): number => b.y + b.height;
const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(value, Math.max(min, max)));

function overlap(a: Box, b: Box): number {
    const w = Math.min(right(a), right(b)) - Math.max(a.x, b.x);
    const h = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
}

function isInside(a: Box, view: Box): boolean {
    return a.x >= view.x && a.y >= view.y && right(a) <= right(view) && bottom(a) <= bottom(view);
}

/** The part of the target on screen; a large one is brought down to the point in its middle. */
function aimOf(target: Box, view: Box): Box {
    const x = clamp(target.x, view.x, right(view));
    const y = clamp(target.y, view.y, bottom(view));
    const width = clamp(right(target), view.x, right(view)) - x;
    const height = clamp(bottom(target), view.y, bottom(view)) - y;
    if (width * height <= view.width * view.height * REGION_SHARE) return { x, y, width, height };
    return { x: x + width / 2, y: y + height / 2, width: 0, height: 0 };
}

function dropAt(aim: Box, side: Side, view: Box): Box {
    const midX = clamp(aim.x + aim.width / 2 - DROP / 2, view.x, right(view) - DROP);
    const midY = clamp(aim.y + aim.height / 2 - DROP / 2, view.y, bottom(view) - DROP);
    const at = {
        below: { x: midX, y: bottom(aim) },
        above: { x: midX, y: aim.y - DROP },
        right: { x: right(aim), y: midY },
        left: { x: aim.x - DROP, y: midY },
    }[side];
    return { ...at, width: DROP, height: DROP };
}

function bubbleAt(drop: Box, side: Side, { bubble, view }: Room): Box {
    const midX = drop.x + DROP / 2 - bubble.width / 2;
    const midY = drop.y + DROP / 2 - bubble.height / 2;
    const x = clamp(midX, view.x + MARGIN, right(view) - bubble.width - MARGIN);
    const y = clamp(midY, view.y + MARGIN, bottom(view) - bubble.height - MARGIN);
    const at = {
        below: { x, y: bottom(drop) + GAP },
        above: { x, y: drop.y - GAP - bubble.height },
        right: { x: right(drop) + GAP, y },
        left: { x: drop.x - GAP - bubble.width, y },
    }[side];
    return { ...at, ...bubble };
}

const SIDES: readonly Side[] = ["below", "above", "right", "left"];

/** The bubble beside the drop, on the side that covers the panels least. */
function beside(aim: Box, room: Room): Placement | null {
    const inner = {
        x: room.view.x + MARGIN - 1,
        y: room.view.y + MARGIN - 1,
        width: room.view.width - 2 * (MARGIN - 1),
        height: room.view.height - 2 * (MARGIN - 1),
    };
    let best: { placement: Placement; cost: number } | null = null;
    for (const side of SIDES) {
        const drop = dropAt(aim, side, room.view);
        const bubble = bubbleAt(drop, side, room);
        if (!isInside(drop, room.view) || !isInside(bubble, inner)) continue;
        const cost = room.avoid.reduce((sum, box) => sum + overlap(bubble, box), 0);
        if (best && best.cost <= cost) continue;
        best = { cost, placement: { bubble, drop: { x: drop.x, y: drop.y, side } } };
    }
    return best?.placement ?? null;
}

/** The bubble on the bars of a phone; above the drop when the button is one of them. */
function onFoot(aim: Box, room: Room, foot: number): Placement | null {
    const { bubble, view } = room;
    const x = view.x + (view.width - bubble.width) / 2;
    const low = foot - MARGIN - bubble.height;
    const under = dropAt(aim, "below", view);
    const over = dropAt(aim, "above", view);
    const high = Math.min(low, over.y - GAP - bubble.height);
    const hides = (y: number): boolean =>
        room.avoid.some((box) => overlap({ x, y, ...bubble }, box) > 0);
    const isLowFree = bottom(under) + GAP <= low;
    const isHighFree = high >= view.y + MARGIN;
    if (isLowFree && !(isHighFree && hides(low) && !hides(high))) {
        return { bubble: { x, y: low }, drop: { x: under.x, y: under.y, side: "below" } };
    }
    return isHighFree
        ? { bubble: { x, y: high }, drop: { x: over.x, y: over.y, side: "above" } }
        : null;
}

/** The bubble alone, where it hides the target least: at the foot, else at the top. */
function alone(room: Room): Placement {
    const { bubble, view, target } = room;
    const x = view.x + (view.width - bubble.width) / 2;
    const foot = (room.foot ?? bottom(view)) - MARGIN - bubble.height;
    const hides = (y: number): number => (target ? overlap({ x, y, ...bubble }, target) : 0);
    const top = view.y + MARGIN;
    return { bubble: { x, y: hides(top) < hides(foot) ? top : Math.max(top, foot) } };
}

/**
 * Places the drop and the bubble.
 *
 * @param room - The target, the bubble, the window and what is better left uncovered.
 * @returns Their places, in pixels of the window.
 */
export function place(room: Room): Placement {
    const { target, view, foot } = room;
    if (!target) return alone(room);
    const aim = aimOf(target, view);
    const placement = foot === undefined ? beside(aim, room) : onFoot(aim, room, foot);
    return placement ?? beside(aim, room) ?? alone(room);
}
