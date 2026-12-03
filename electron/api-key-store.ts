import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type StringEncryption = {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Buffer;
  decryptString(value: Buffer): string;
};

export function validateApiKey(value: unknown) {
  if (typeof value !== 'string') throw new Error('请输入 MiMo API Key。');
  const key = value.trim();
  if (key.length < 8 || key.length > 2048 || /[\r\n\0]/.test(key)) {
    throw new Error('API Key 格式无效，请检查后重试。');
  }
  return key;
}

export async function readStoredApiKey(filePath: string, encryption: StringEncryption) {
  let encrypted: Buffer;
  try {
    encrypted = await readFile(filePath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw new Error('无法读取本机保存的 API Key。');
  }

  try {
    return encryption.decryptString(encrypted);
  } catch {
    throw new Error('本机保存的 API Key 无法解密，请在 API 设置中重新保存。');
  }
}

export async function saveStoredApiKey(filePath: string, value: unknown, encryption: StringEncryption) {
  const key = validateApiKey(value);
  if (!encryption.isEncryptionAvailable()) throw new Error('Windows 安全存储不可用，无法保存 API Key。');

  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, encryption.encryptString(key), { mode: 0o600 });
    await rename(temporaryPath, filePath);
  } catch {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw new Error('无法安全保存 API Key。请检查用户配置目录权限。');
  }
}

export function apiKeyFilePath(userDataDirectory: string) {
  return path.join(userDataDirectory, 'mimo-api-key.bin');
}
