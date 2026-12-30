/** The part of `lerc` 3 this plugin calls: the package ships no types. */
declare module "lerc" {
    interface LercImage {
        /** One array per band. */
        readonly pixels: ReadonlyArray<{ readonly buffer: ArrayBufferLike }>;
    }
    const Lerc: {
        decode(
            input: ArrayBufferLike,
            options?: { readonly returnPixelInterleavedDims?: boolean }
        ): LercImage;
    };
    export default Lerc;
}
