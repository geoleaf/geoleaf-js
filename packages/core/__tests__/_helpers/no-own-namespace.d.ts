/**
 * Types for `no-own-namespace.js`, for the suites written in TypeScript: the plugins exempted
 * from owning a namespace, with the core surface each one drives.
 */
export declare const NO_OWN_NAMESPACE: Record<
    string,
    { motif: string; drives: string; owner: string; mountsOn?: string }
>;
