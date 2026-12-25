/**
 * The plugin bundles a deployed application imports by path (`./dist/geoleaf-<name>.plugin.js`).
 *
 * They sit beside `init.js` only once `build-deploy.cjs` has assembled a variant, so no path
 * resolves from the source tree. A lazy loader hands the module to the plugin registry, which
 * reads it itself: nothing is read from it here.
 */
declare module "*.plugin.js" {
    const pluginModule: unknown;
    export default pluginModule;
}
