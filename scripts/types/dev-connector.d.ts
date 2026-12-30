/**
 * What the template of the local bootstrap (`connector.local.example.js`) sets on the page.
 */

interface Window {
    GEOLEAF_DEV_CONNECTOR?: { baseUrl: string; getToken(): Promise<string | null> } & Record<
        string,
        unknown
    >;
}
