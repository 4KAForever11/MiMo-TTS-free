import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { assetName, downloadUpdate, fetchManifest, isNewerVersion, UpdateRateLimitError } from '../electron/updates';

const releases = 'https://github.com/4KAForever11/MiMo-TTS-free/releases';
const bytes = 'release package';
const asset = { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
const manifest = { version: '0.3.0', installer: asset, portable: asset };

describe('public GitHub release updates', () => {
  it.each([
    ['0.10.0', '0.9.9', true], ['0.2.10', '0.2.9', true], ['1.0.0', '1.0.0', false],
    ['0.3.0', '1.0.0', false], ['v1.0.0', '0.1.0', false], ['01.0.0', '0.1.0', false],
    ['1.0.0-beta.1', '0.1.0', false], ['1.0.0', 'garbage', false],
  ])('compares %s with %s', (candidate, current, expected) => {
    expect(isNewerVersion(candidate, current)).toBe(expected);
  });

  it.each([
    { kind: 'installer', file: 'MiMo-TTS-Studio-Setup-0.3.0-x64.exe' },
    { kind: 'portable', file: 'MiMo-TTS-Studio-Portable-0.3.0-x64.zip' },
  ] as const)('downloads a verified $kind using only public release asset URLs', async ({ kind, file }) => {
    const directory = await mkdtemp(path.join(tmpdir(), 'mimo-release-'));
    const destination = path.join(directory, file);
    const urls: string[] = [];
    const fetcher: typeof fetch = async (url, options) => {
      urls.push(String(url));
      expect(options?.credentials).toBe('omit');
      expect(new Headers(options?.headers).has('authorization')).toBe(false);
      return urls.length === 1
        ? Response.json({ ...manifest, url: 'https://example.invalid/update' })
        : new Response(bytes);
    };
    const progress = vi.fn();
    try {
      const release = await fetchManifest(fetcher);
      expect(assetName(release.version, kind)).toBe(file);
      await downloadUpdate(release, kind, destination, progress, fetcher);
      expect(urls).toEqual([releases + '/latest/download/update.json', releases + '/download/v0.3.0/' + file]);
      expect(await readFile(destination, 'utf8')).toBe(bytes);
      expect(progress).toHaveBeenLastCalledWith(bytes.length, bytes.length);
      expect(await readdir(directory)).toEqual([file]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    { ...manifest, version: '0.3.0/asset' }, { ...manifest, version: '0.3.0+local' },
    { ...manifest, portable: null }, { ...manifest, installer: { ...asset, size: 1.5 } },
    { ...manifest, installer: { ...asset, size: 0 } }, { ...manifest, installer: { ...asset, size: 2 ** 42 } },
    { ...manifest, installer: { ...asset, sha256: 'x'.repeat(64) } },
  ])('rejects malformed manifests', async (invalid) => {
    await expect(fetchManifest(async () => Response.json(invalid))).rejects.toThrow();
  });

  it('rejects oversized manifests even without Content-Length', async () => {
    const response = ' '.repeat(100_000) + JSON.stringify(manifest);
    await expect(fetchManifest(async () => new Response(response))).rejects.toThrow();
  });

  it('accepts a UTF-8 manifest written with a BOM', async () => {
    const response = new Response('\uFEFF' + JSON.stringify(manifest));
    await expect(fetchManifest(async () => response)).resolves.toEqual(manifest);
  });

  it('aborts a stalled manifest request and reports a timeout', async () => {
    vi.useFakeTimers();
    const fetcher: typeof fetch = (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    });
    try {
      const assertion = expect(fetchManifest(fetcher)).rejects.toThrow('超时');
      await vi.advanceTimersByTimeAsync(30_000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { status: 429, delay: '60', milliseconds: 60_000 },
    { status: 503, delay: 'Tue, 08 Dec 2026 12:01:30 GMT', milliseconds: 90_000 },
    { status: 403, delay: undefined, milliseconds: 300_000 },
  ])('reports when to retry HTTP $status without repeating the request', async ({ status, delay, milliseconds }) => {
    const now = Date.UTC(2026, 11, 8, 12);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    const fetcher = vi.fn(async () => new Response(null, { status, headers: delay ? { 'Retry-After': delay } : {} }));
    try {
      const error: unknown = await fetchManifest(fetcher).catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(UpdateRateLimitError);
      expect(error).toMatchObject({ retryAt: now + milliseconds });
      expect(fetcher).toHaveBeenCalledTimes(1);
    } finally {
      clock.mockRestore();
    }
  });

  it.each(['short', 'long', 'wrong hash', 'interrupted'])('preserves existing files on a %s download and permits retry', async (failure) => {
    const directory = await mkdtemp(path.join(tmpdir(), 'mimo-release-'));
    const destination = path.join(directory, 'package.exe');
    let started = false;
    const response = failure === 'interrupted'
      ? new Response(new ReadableStream<Uint8Array>({
        pull(controller) {
          if (!started) {
            started = true;
            controller.enqueue(Buffer.from('a'));
          } else {
            controller.error(new Error('connection lost'));
          }
        },
      }))
      : new Response(failure === 'short' ? bytes.slice(1) : failure === 'long' ? bytes + '!' : 'x'.repeat(bytes.length));
    try {
      await writeFile(destination, 'previous download');
      const attempt = downloadUpdate(manifest, 'installer', destination, () => {}, async () => response);
      await expect(attempt).rejects.toThrow(failure === 'interrupted' ? '中断' : /大小|校验/);
      expect(await readFile(destination, 'utf8')).toBe('previous download');
      expect(await readdir(directory)).toEqual(['package.exe']);
      await downloadUpdate(manifest, 'installer', destination, () => {}, async () => new Response(bytes));
      expect(await readFile(destination, 'utf8')).toBe(bytes);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
