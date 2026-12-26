const { randomBytes, scryptSync, createCipheriv, createDecipheriv } = require("crypto");

const MAGIC = Buffer.from("EDOC1");
const HEADER_LEN = MAGIC.length + 16 + 12 + 16;

function deriveKey(password, salt) {
  return scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
}

function encryptBuffer(plain, password) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveKey(password, salt);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, salt, iv, tag, enc]);
}

function isEncryptedBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length >= HEADER_LEN && buf.subarray(0, MAGIC.length).equals(MAGIC);
}

function decryptBuffer(buf, password) {
  if (!isEncryptedBuffer(buf)) {
    throw new Error("Not an encrypted Document Reader file");
  }
  const salt = buf.subarray(5, 21);
  const iv = buf.subarray(21, 33);
  const tag = buf.subarray(33, 49);
  const data = buf.subarray(49);
  const key = deriveKey(password, salt);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function looksLikeOfficeEncrypted(buf) {
  if (!buf || buf.length < 8) return false;
  // Compound File Binary (OLE) used by password-protected Office files
  const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  return buf.subarray(0, 8).equals(ole);
}

module.exports = {
  encryptBuffer,
  decryptBuffer,
  isEncryptedBuffer,
  looksLikeOfficeEncrypted,
};
