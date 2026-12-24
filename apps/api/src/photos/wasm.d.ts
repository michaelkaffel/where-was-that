/** Workers import WebAssembly files already compiled. */
declare module '*.wasm' {
    const module: WebAssembly.Module;
    export default module;
}
