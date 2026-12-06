// Loads MicroPython (WebAssembly), writes the Python core into its filesystem
// and returns a function that computes the clock state. Works in a browser
// and in Node, so the same code path is tested in CI.

/**
 * @param {object} o
 * @param {string} o.mjsUrl   URL or path of micropython.mjs
 * @param {string} o.wasmUrl  URL or path of micropython.wasm
 * @param {string[]} o.files  paths of Python files, relative to the python root
 * @param {(path: string) => Promise<string>} o.readText  reads one of those files
 */
export async function loadEngine({ mjsUrl, wasmUrl, files, readText }) {
  const { loadMicroPython } = await import(mjsUrl);
  const mp = await loadMicroPython({ url: wasmUrl, stdout: (s) => console.log(s) });
  mp.FS.mkdir("/lib");
  mp.FS.mkdir("/lib/moonclock_core");
  for (const path of files) {
    mp.FS.writeFile("/lib/" + path, await readText(path));
  }
  mp.runPython("import sys\nsys.path.append('/lib')");
  const bridge = mp.pyimport("bridge");
  return {
    /** @returns {object} state from moonclock_core.clock_state */
    state(day, sec, lat, lon, offset) {
      return JSON.parse(bridge.state(day, sec, lat, lon, offset));
    },
  };
}
