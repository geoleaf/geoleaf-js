/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The shape of an e-mail address — one rule for the public validator and the feature validator.
 */

/** Longest address that can receive mail (RFC 5321). */
const MAX_LENGTH = 254;

// The domain is cut at its first dot, in one way only: with `[^\s@]+` on both sides of it, a long
// run of dots was tried at each of them.
const SHAPE = /^[^\s@]+@[^\s@][^\s@.]*\.[^\s@]+$/;

/**
 * Whether a text looks like an e-mail address: something, `@`, and a domain with a dot inside it.
 *
 * @param text - Text to judge.
 * @returns `false` for any other shape, and past 254 characters.
 * @example
 * isEmailShape("user+tag@sub.example.com"); // true
 */
export function isEmailShape(text: string): boolean {
    return text.length <= MAX_LENGTH && SHAPE.test(text);
}
