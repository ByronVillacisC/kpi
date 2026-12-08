// Cifrado AES-256-GCM para las API Keys de Contífico.
// SOLO servidor. La clave AES_SECRET_KEY debe ser hex de 64 caracteres (32 bytes).
import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12 // 96 bits, recomendado para GCM

export interface EncryptedPayload {
  encrypted: string // base64
  iv: string        // base64
  tag: string       // base64
}

function getKey(): Buffer {
  const hex = process.env.AES_SECRET_KEY
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('AES_SECRET_KEY debe ser una cadena hexadecimal de 64 caracteres')
  }
  return Buffer.from(hex, 'hex')
}

export function encrypt(plainText: string): EncryptedPayload {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  return {
    encrypted: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  }
}

export function decrypt(payload: EncryptedPayload): string {
  const decipher = createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(payload.iv, 'base64')
  )
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.encrypted, 'base64')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}
