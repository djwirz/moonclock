// Loads MicroPython (WebAssembly), writes the Python core into its filesystem
// and returns functions that compute the clock state and run the clock's program. Works in a browser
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
  mp.FS.mkdir("/lib/firmware");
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
    /** Start the clock's program (firmware/), or move it to another place. */
    configure(lat, lon) {
      bridge.configure(lat, lon);
    },
    /** Run the program for elapsedMs of real time; returns its motors. */
    tick(day, sec, offset, elapsedMs) {
      return JSON.parse(bridge.tick(day, sec, offset, elapsedMs));
    },
  };
}
