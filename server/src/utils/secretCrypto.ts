import crypto from 'crypto';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const SEPARATOR = ':';

// The key is derived from the server's JWT secret, which is already required and never stored in the
// database — so a copy of the database alone does not reveal a saved credential. The consequence is
// that changing JWT_SECRET makes saved credentials undecryptable, and they must be entered again.
function key(): Buffer {
  return crypto.createHash('sha256').update(`secret-store:${env.jwtSecret}`).digest();
}

/** Encrypts a credential for storage: `iv:authTag:ciphertext`, each part base64. */
export function encryptSecret(plainText: string): string {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64')).join(SEPARATOR);
}

/** The credential behind a stored value, or null when it cannot be decrypted (corrupt, or the key changed). */
export function decryptSecret(stored: string): string | null {
  try {
    const [iv, authTag, encrypted] = stored.split(SEPARATOR).map((part) => Buffer.from(part, 'base64'));
    const decipher = crypto.createDecipheriv(ALGORITHM, key(), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
