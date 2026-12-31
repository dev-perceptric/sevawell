'use strict';

/**
 * Patient-privacy settings: <userData>/clinical.json, owned by the main process.
 *
 *   lock                 scrypt hash of the app passcode, or null
 *   idleMinutes          lock after this long without input
 *   outsideServices      off unless someone confirmed a signed agreement
 *   requireDiskEncryption  refuse to record on an unencrypted disk
 *   logKey               keys the note ids in the access record
 *
 * A file that is missing or unreadable means the safe answer for every
 * setting: outside services off, disk encryption required. The passcode guards
 * the open app. The files themselves are protected by the disk encryption that
 * recording requires, so there is no attempt to hide them from this account.
 */

const crypto = require('node:crypto');
const nodeFs = require('node:fs');
const nodePath = require('node:path');
const { writeFileAtomicSync } = require('./atomic-write');

const MIN_PASSCODE = 6;
const MAX_PASSCODE = 128;
const IDLE_CHOICES = [1, 2, 5, 10, 15];
const DEFAULT_IDLE_MINUTES = 5;
const FREE_ATTEMPTS = 5;
const MAX_WAIT_MS = 15 * 60 * 1000;

const hashPasscode = (passcode, salt) => new Promise((resolve, reject) => {
  crypto.scrypt(passcode.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
    (err, key) => (err ? reject(err) : resolve(key.toString('hex'))));
});

const isHex = (v) => typeof v === 'string' && /^[0-9a-f]{32,}$/.test(v);

function normalize(raw) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    version: 1,
    lock: isHex(s.lock?.salt) && isHex(s.lock?.hash) ? { salt: s.lock.salt, hash: s.lock.hash } : null,
    idleMinutes: IDLE_CHOICES.includes(s.idleMinutes) ? s.idleMinutes : DEFAULT_IDLE_MINUTES,
    failures: Number.isInteger(s.failures) && s.failures > 0 ? s.failures : 0,
    waitUntil: Number.isFinite(s.waitUntil) ? s.waitUntil : 0,
    outsideServices: s.outsideServices === true,
    requireDiskEncryption: s.requireDiskEncryption !== false,
    logKey: isHex(s.logKey) ? s.logKey : null,
  };
}

function createClinicalStore({ dir, fs = nodeFs, path = nodePath, now = Date.now }) {
  const file = path.join(dir, 'clinical.json');
  let state;
  try {
    state = normalize(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch (_) {
    state = normalize(null);
  }

  function save(patch) {
    const next = { ...state, ...patch };
    fs.mkdirSync(dir, { recursive: true });
    writeFileAtomicSync(file, JSON.stringify(next, null, 2));
    state = next;
  }

  /** Resolves to { ok } or { ok: false, waitMs }. Repeated misses wait longer, across restarts. */
  async function checkPasscode(passcode) {
    if (!state.lock) return { ok: true };
    // A clock set back must not stretch the wait beyond its maximum.
    const waitMs = Math.min(state.waitUntil - now(), MAX_WAIT_MS);
    if (waitMs > 0) return { ok: false, waitMs };
    const { salt, hash } = state.lock;
    let ok = false;
    // Counted before the slow hash, so parallel guesses cannot share one try.
    const failures = state.failures + 1;
    const pause = failures < FREE_ATTEMPTS ? 0 : Math.min(30_000 * 2 ** (failures - FREE_ATTEMPTS), MAX_WAIT_MS);
    save({ failures, waitUntil: pause ? now() + pause : 0 });
    if (typeof passcode === 'string' && passcode.length <= MAX_PASSCODE) {
      const given = await hashPasscode(passcode, salt);
      ok = crypto.timingSafeEqual(Buffer.from(given, 'hex'), Buffer.from(hash, 'hex'));
    }
    if (ok) save({ failures: 0, waitUntil: 0 });
    return ok ? { ok } : { ok, waitMs: pause };
  }

  async function setPasscode(passcode) {
    if (typeof passcode !== 'string' || passcode.length < MIN_PASSCODE || passcode.length > MAX_PASSCODE) {
      throw new Error(`Use a passcode of at least ${MIN_PASSCODE} characters.`);
    }
    const salt = crypto.randomBytes(16).toString('hex');
    save({ lock: { salt, hash: await hashPasscode(passcode, salt) }, failures: 0, waitUntil: 0 });
  }

  function logKey() {
    if (!state.logKey) save({ logKey: crypto.randomBytes(32).toString('hex') });
    return state.logKey;
  }

  return {
    get: () => state,
    save,
    checkPasscode,
    setPasscode,
    clearPasscode: () => save({ lock: null, failures: 0, waitUntil: 0 }),
    clearFailures: () => save({ failures: 0, waitUntil: 0 }),
    logKey,
  };
}

module.exports = { createClinicalStore, IDLE_CHOICES, MIN_PASSCODE };
