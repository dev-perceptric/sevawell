// The mock builds one silent sound file as it loads. Nothing plays it here.
globalThis.Buffer ??= {
  alloc: (size) => Object.assign(new Uint8Array(size), { write() {}, writeUInt32LE() {}, writeUInt16LE() {}, toString: () => '' }),
  byteLength: (text) => new TextEncoder().encode(text).length,
};
