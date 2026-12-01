import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function copyBytes(value: Buffer): Uint8Array<ArrayBuffer> {
  const bytes: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(value.byteLength));
  bytes.set(value);
  return bytes;
}

function encryptionKey() {
  const raw = process.env.MESSAGE_ENCRYPTION_KEY;
  if (!raw) throw new Error("Add MESSAGE_ENCRYPTION_KEY before sending a message.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("MESSAGE_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
  return key;
}

export function messageEncryptionConfigured() {
  try {
    encryptionKey();
    return true;
  } catch {
    return false;
  }
}

export function encryptMessageField(plaintext: Uint8Array, messageId: string, field: "body" | "image") {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(`${messageId}:${field}`));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  return { iv: copyBytes(iv), ciphertext: copyBytes(ciphertext) };
}

export function decryptMessageField(
  ciphertext: Uint8Array,
  iv: Uint8Array,
  messageId: string,
  field: "body" | "image",
) {
  const data = Buffer.from(ciphertext);
  if (data.length <= TAG_LENGTH || iv.length !== IV_LENGTH) {
    throw new Error("Message could not be opened.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv));
  decipher.setAAD(Buffer.from(`${messageId}:${field}`));
  decipher.setAuthTag(data.subarray(data.length - TAG_LENGTH));
  return Buffer.concat([decipher.update(data.subarray(0, data.length - TAG_LENGTH)), decipher.final()]);
}
