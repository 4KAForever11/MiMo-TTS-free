import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { apiKeyFilePath, readStoredApiKey, saveStoredApiKey, validateApiKey, type StringEncryption } from '../electron/api-key-store';

const directories: string[] = [];
const encryption: StringEncryption = {
  isEncryptionAvailable: () => true,
  encryptString: (value) => Buffer.from(`protected:${value}`),
  decryptString: (value) => {
    const protectedValue = value.toString();
    if (!protectedValue.startsWith('protected:')) throw new Error('invalid value');
    return protectedValue.slice('protected:'.length);
  },
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('API key configuration', () => {
  it('trims keys and rejects empty, multiline, and excessively long values', () => {
    expect(validateApiKey('  example-key  ')).toBe('example-key');
    expect(() => validateApiKey('     ')).toThrow('格式无效');
    expect(() => validateApiKey('key\nother')).toThrow('格式无效');
    expect(() => validateApiKey('k'.repeat(2049))).toThrow('格式无效');
  });

  it('persists encrypted configuration and reads it back', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'mimo-key-'));
    directories.push(directory);
    const filePath = apiKeyFilePath(directory);
    await saveStoredApiKey(filePath, '  example-key  ', encryption);
    expect((await readFile(filePath)).toString()).toBe('protected:example-key');
    await expect(readStoredApiKey(filePath, encryption)).resolves.toBe('example-key');
    await saveStoredApiKey(filePath, 'updated-example-key', encryption);
    await expect(readStoredApiKey(filePath, encryption)).resolves.toBe('updated-example-key');
    expect(apiKeyFilePath(directory)).toBe(path.join(directory, 'mimo-api-key.bin'));
  });

  it('allows a first-run installation with no saved key', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'mimo-key-'));
    directories.push(directory);
    await expect(readStoredApiKey(path.join(directory, 'missing.bin'), encryption)).resolves.toBeUndefined();
  });

  it('does not write a key when platform encryption is unavailable', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'mimo-key-'));
    directories.push(directory);
    const unavailable = { ...encryption, isEncryptionAvailable: () => false };
    await expect(saveStoredApiKey(path.join(directory, 'key.bin'), 'example-key', unavailable))
      .rejects.toThrow('安全存储不可用');
  });
});
