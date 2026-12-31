'use strict';

/**
 * Is the disk that holds the notes encrypted? 'on', 'off' or 'unknown'.
 *
 * macOS: FileVault for the startup disk, diskutil for another volume.
 * Windows: the BitLocker state Explorer shows, which needs no admin rights.
 * Linux: a dm-crypt (LUKS) layer anywhere under the file system.
 * Only a clear yes counts as 'on'; a half-encrypted disk does not.
 */

const { execFile } = require('node:child_process');

const runCommand = (command, args) => new Promise((resolve) => {
  execFile(command, args, { timeout: 8000, windowsHide: true, env: { ...process.env, LC_ALL: 'C' } },
    (err, stdout) => resolve(err ? '' : String(stdout)));
});

async function diskEncryption(folder, { platform = process.platform, run = runCommand } = {}) {
  if (platform === 'darwin') {
    const volume = /^\/Volumes\/[^/]+/.exec(folder)?.[0];
    if (volume) {
      const info = await run('/usr/sbin/diskutil', ['info', volume]);
      const vault = /^\s*FileVault:\s*(Yes|No)/m.exec(info)?.[1];
      return vault ? (vault === 'Yes' ? 'on' : 'off') : 'unknown';
    }
    const status = await run('/usr/bin/fdesetup', ['status']);
    if (/in progress/i.test(status)) return 'off';
    if (/FileVault is On/.test(status)) return 'on';
    return /FileVault is Off/.test(status) ? 'off' : 'unknown';
  }
  if (platform === 'win32') {
    const drive = /^[A-Za-z]:/.exec(folder)?.[0];
    if (!drive) return 'unknown';
    const state = (await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `(New-Object -ComObject Shell.Application).NameSpace('${drive}\\').Self.ExtendedProperty('System.Volume.BitLockerProtection')`])).trim();
    if (state === '1') return 'on';
    return /^[2-5]$/.test(state) ? 'off' : 'unknown';
  }
  // --nofsroot: a btrfs subvolume is otherwise appended to the device name.
  const source = (await run('findmnt', ['-n', '--nofsroot', '-o', 'SOURCE', '--target', folder])).trim();
  if (!source.startsWith('/dev/')) return 'unknown';
  const types = (await run('lsblk', ['-s', '-n', '-o', 'TYPE', source])).split(/\s+/).filter(Boolean);
  if (!types.length) return 'unknown';
  return types.includes('crypt') ? 'on' : 'off';
}

/** A folder that a cloud drive copies to its own servers. */
function isCloudFolder(folder) {
  return /[\\/](Mobile Documents|CloudStorage|iCloud ?Drive|Dropbox|Google ?Drive|My Drive|OneDrive|Box)([\\/ -]|$)/i.test(folder);
}

module.exports = { diskEncryption, isCloudFolder };
