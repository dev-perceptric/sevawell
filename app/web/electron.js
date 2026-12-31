/** The few parts of Electron that preload.js and the mock main process use, inside one page. */
const handlers = new Map();
const receivers = new Map();
const listeners = new Map();

export const broadcast = (channel, ...args) => setTimeout(() => {
  for (const listener of [...(listeners.get(channel) ?? [])]) listener({}, ...args);
});
const sender = { isDestroyed: () => false, send: broadcast };

export const ipcMain = {
  handle: (channel, fn) => handlers.set(channel, fn),
  on: (channel, fn) => receivers.set(channel, fn),
};
export const ipcRenderer = {
  async invoke(channel, ...args) {
    // Going through ipcMain.handle lets the mock put its own answer in.
    if (!handlers.has(channel)) ipcMain.handle(channel, async () => ({ success: true }));
    return handlers.get(channel)({ sender }, ...args);
  },
  send(channel, ...args) {
    receivers.get(channel)?.({ sender }, ...args);
  },
  on(channel, fn) {
    if (!listeners.has(channel)) listeners.set(channel, new Set());
    listeners.get(channel).add(fn);
  },
  removeListener: (channel, fn) => listeners.get(channel)?.delete(fn),
};
export const contextBridge = { exposeInMainWorld: (name, api) => { window[name] = api; } };
export const webUtils = { getPathForFile: (file) => file.name };
export const shell = { openExternal: async (url) => { window.open(url, '_blank', 'noopener'); } };
export const clipboard = { writeText: (text) => navigator.clipboard.writeText(text) };
