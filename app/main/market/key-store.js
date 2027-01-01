// The owner's Alpaca key (DEC-249): encrypted with Electron's safeStorage (Windows: DPAPI, tied to the Windows account;
// macOS: the Keychain) in a file of its own in the data folder. It is never in settings.json, a log, a report or a page.
// Plain Node: safeStorage is given, so it is unit-tested with a stand-in.
import fs from 'node:fs';
import path from 'node:path';
import { writeJsonAtomic } from '../store.js';

export const KEY_FILE = 'market-key.json';
/** Printable ASCII with no space: nothing else can be sent in a header. */
const PART = /^[\x21-\x7e]{8,200}$/;

/**
 * The two parts as they are typed or pasted (spaces around them are dropped), or null when they cannot be a key.
 * @returns {{id: string, secret: string}|null}
 */
export function checkKey(id, secret) {
  const key = { id: String(id ?? '').trim(), secret: String(secret ?? '').trim() };
  return PART.test(key.id) && PART.test(key.secret) ? key : null;
}

/**
 * @param {object} deps
 * @param {string} deps.dir  the data folder
 * @param {{isEncryptionAvailable: () => boolean, encryptString: (text: string) => Buffer,
 *          decryptString: (bytes: Buffer) => string}} deps.safeStorage
 * @param {(message: string) => void} [deps.log]  fixed words only
 */
export function createKeyStore({ dir, safeStorage, log = () => {} }) {
  const file = path.join(dir, KEY_FILE);
  const backup = file.replace(/\.json$/, '.backup.json');
  let key; // undefined: not read (or let go of); null: there is none that can be read
  let readable = true; // what the last read found; true before any (nothing has shown otherwise)

  function load() {
    // With no file, safeStorage is not touched: on a Mac it may ask for the Keychain.
    readable = true;
    if (!fs.existsSync(file)) return null;
    try {
      const { data } = JSON.parse(fs.readFileSync(file, 'utf8'));
      const { id, secret } = JSON.parse(safeStorage.decryptString(Buffer.from(data, 'base64')));
      const checked = checkKey(id, secret);
      if (checked) return checked;
    } catch {
      // Said below, without the error's own words.
    }
    log('market: the saved key cannot be read');
    readable = false;
    return null;
  }

  return {
    saved: () => fs.existsSync(file),
    available: () => safeStorage.isEncryptionAvailable(),
    /** @returns {{id: string, secret: string}|null} */
    read() {
      if (key === undefined) key = load();
      return key;
    },
    /** Whether the saved key could be read, as the last read found. Never reads: on a Mac a read may ask for the Keychain. */
    readable: () => readable,
    /**
     * Lets go of the decrypted key, so it is not kept in memory while nothing uses it; the next `read` decrypts the file again.
     * (A string cannot be wiped in JavaScript: the memory is given back when the collector runs.)
     */
    forget() {
      key = undefined;
    },
    /** Never writes a key that is not encrypted. @returns {boolean} */
    save({ id, secret }) {
      if (!safeStorage.isEncryptionAvailable()) return false;
      try {
        const data = safeStorage.encryptString(JSON.stringify({ id, secret })).toString('base64');
        writeJsonAtomic(file, { data });
        fs.rmSync(backup, { force: true }); // it would hold the key before this one
      } catch {
        log('market: the key could not be saved');
        return false;
      }
      key = { id, secret };
      readable = true;
      return true;
    },
    /** @returns {boolean} false when a file of the key is still there */
    remove() {
      key = null;
      readable = true;
      try {
        for (const name of [file, backup, `${file}.tmp`]) fs.rmSync(name, { force: true });
      } catch {
        log('market: the key could not be removed');
        return false;
      }
      return true;
    },
  };
}
