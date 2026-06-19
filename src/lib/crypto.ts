/**
 * Encryption utility for sensitive data at rest.
 *
 * Uses AES-256-GCM via Node.js built-in `crypto` module.
 * The encryption key is stored in a local `.key` file (auto-generated on first use)
 * which is excluded from version control via `.gitignore`.
 *
 * This provides encryption-at-rest protection against casual filesystem access.
 * It does NOT protect against attackers with full machine access.
 */
import 'server-only'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const ALGORITHM = 'aes-256-gcm'
const KEY_LENGTH = 32 // 256 bits
const IV_LENGTH = 16  // 128 bits
const TAG_LENGTH = 16 // 128 bits

/** Derive the key file path from env or default */
function getKeyFilePath(): string {
  return process.env.TRADEHUB_KEY_FILE || path.join(process.cwd(), '.key')
}

/** Get or create the encryption key */
function getOrCreateKey(): Buffer {
  const keyPath = getKeyFilePath()
  try {
    if (fs.existsSync(keyPath)) {
      const key = fs.readFileSync(keyPath)
      if (key.length === KEY_LENGTH) return key
      // Key exists but wrong length — regenerate
      console.warn(`[crypto] Key file at ${keyPath} has wrong length, regenerating`)
    }
  } catch {
    // Fall through to generate
  }

  // Generate new key
  const newKey = crypto.randomBytes(KEY_LENGTH)
  try {
    fs.mkdirSync(path.dirname(keyPath), { recursive: true })
    fs.writeFileSync(keyPath, newKey, { mode: 0o600 })
    console.info(`[crypto] Generated new encryption key at ${keyPath}`)
  } catch (err) {
    console.error(`[crypto] Failed to write key file at ${keyPath}:`, err)
  }
  return newKey
}

/**
 * Encrypt a plaintext string.
 * Returns a base64-encoded string containing: iv + ciphertext + authTag
 */
export function encrypt(plaintext: string): string {
  if (!plaintext) return ''
  const key = getOrCreateKey()
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH })
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  // Prepend IV, append authTag — all in one base64 payload
  const combined = Buffer.concat([iv, encrypted, authTag])
  return combined.toString('base64')
}

/**
 * Decrypt a ciphertext string produced by encrypt().
 * Returns the original plaintext, or empty string on failure.
 */
export function decrypt(ciphertext: string): string {
  if (!ciphertext) return ''
  try {
    const key = getOrCreateKey()
    const combined = Buffer.from(ciphertext, 'base64')
    if (combined.length < IV_LENGTH + TAG_LENGTH + 1) return '' // too short
    const iv = combined.subarray(0, IV_LENGTH)
    const authTag = combined.subarray(combined.length - TAG_LENGTH)
    const encrypted = combined.subarray(IV_LENGTH, combined.length - TAG_LENGTH)
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH })
    decipher.setAuthTag(authTag)
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])
    return decrypted.toString('utf8')
  } catch {
    // Could not decrypt — might be plaintext or corrupted
    return ''
  }
}

/**
 * Check if a string looks like encrypted output (base64 of combined payload).
 * Encrypted strings are always longer than 48 chars and only contain base64 chars.
 */
export function isEncrypted(value: string): boolean {
  if (!value || value.length < 48) return false
  return /^[A-Za-z0-9+/=]+$/.test(value)
}
