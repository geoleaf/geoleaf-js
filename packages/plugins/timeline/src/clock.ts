/*!
 * @geoleaf-plugins/timeline — Playback
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * When to go to the next date. The clock knows neither the dates nor the map: it asks to advance,
 * waits for the answer, and counts again from there — a slow source stretches a step and never
 * piles up the next ones.
 */

/** The speeds the bar offers. */
export const SPEEDS = [1, 2, 3, 4] as const;

/** What the clock drives. */
interface ClockTarget {
    /** Goes to the next date. `false`: there is none, playback ends. */
    advance(): Promise<boolean>;
    /** Playback started or stopped, or its speed changed. */
    changed(): void;
}

/** The playback clock. */
export class Clock {
    private timer: ReturnType<typeof setTimeout> | undefined;
    private run = 0;
    private isOn = false;
    private factor = 1;

    /**
     * @param stepMs - Time spent on a date at ×1, in milliseconds.
     * @param target - What it drives.
     */
    constructor(
        private readonly stepMs: number,
        private readonly target: ClockTarget
    ) {}

    /** Whether it is playing. */
    get isPlaying(): boolean {
        return this.isOn;
    }

    /** The speed: 1, 2, 3 or 4. */
    get speed(): number {
        return this.factor;
    }

    /** Time from one change of date to the next, in milliseconds. */
    get interval(): number {
        return this.stepMs / this.factor;
    }

    /** Starts playing; does nothing when it already is. */
    play(): void {
        if (this.isOn) return;
        this.isOn = true;
        this.target.changed();
        this.schedule();
    }

    /** Stops playing. A change already under way ends, and starts no other. */
    pause(): void {
        if (!this.isOn) return;
        this.isOn = false;
        this.run++;
        clearTimeout(this.timer);
        this.target.changed();
    }

    /**
     * Sets the speed.
     *
     * @param speed - 1, 2, 3 or 4; anything else is ignored.
     */
    setSpeed(speed: number): void {
        if (speed === this.factor || !(SPEEDS as readonly number[]).includes(speed)) return;
        this.factor = speed;
        this.target.changed();
        if (this.isOn) this.schedule();
    }

    private schedule(): void {
        clearTimeout(this.timer);
        const run = ++this.run;
        this.timer = setTimeout(() => {
            void this.tick(run);
        }, this.interval);
    }

    private async tick(run: number): Promise<void> {
        const hasMoved = await this.target.advance();
        // Paused, or its speed changed, during the move: another run has taken over.
        if (run !== this.run) return;
        if (hasMoved) this.schedule();
        else this.pause();
    }
}
