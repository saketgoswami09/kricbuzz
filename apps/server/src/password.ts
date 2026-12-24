import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Keep these parameters stable for hashes stored with the scrypt-v1 prefix.
function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(password, salt);
  return ["scrypt-v1", salt, key.toString("hex")].join("$");
}

export async function verifyPassword(password: string, hash?: string): Promise<boolean> {
  const [version, salt, encoded] = (hash ?? "").split("$");
  // Unknown accounts still pay the same scrypt cost.
  const key = await deriveKey(password, salt ?? "0".repeat(32));
  const expected = Buffer.from(encoded ?? "", "hex");
  return version === "scrypt-v1" && expected.length === key.length && timingSafeEqual(key, expected);
}
