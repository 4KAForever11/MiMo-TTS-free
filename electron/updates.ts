import { createHash, randomUUID } from 'node:crypto';
import { open, rename, rm } from 'node:fs/promises';

const releases = 'https://github.com/4KAForever11/MiMo-TTS-free/releases';
const manifestLimit = 16 * 1024;
const packageLimit = 1024 ** 3;
const stableVersion = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

export type UpdateKind = 'installer' | 'portable';
type Asset = { size: number; sha256: string };
export type UpdateManifest = { version: string; installer: Asset; portable: Asset };

function isVersion(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 64 && stableVersion.test(value);
}

export function isNewerVersion(candidate: string, current: string): boolean {
  if (!isVersion(candidate) || !isVersion(current)) return false;
  const previous = current.split('.').map(BigInt);
  for (const [index, part] of candidate.split('.').map(BigInt).entries()) {
    if (part !== previous[index]) return part > previous[index];
  }
  return false;
}

export function assetName(version: string, kind: UpdateKind): string {
  if (!isVersion(version)) throw new Error('更新版本号无效。');
  if (kind === 'installer') return `MiMo-TTS-Studio-Setup-${version}-x64.exe`;
  if (kind === 'portable') return `MiMo-TTS-Studio-Portable-${version}-x64.zip`;
  throw new Error('更新包类型无效。');
}

function parseAsset(value: unknown): Asset {
  if (typeof value !== 'object' || value === null ||
      !('size' in value) || typeof value.size !== 'number' || !Number.isSafeInteger(value.size) ||
      value.size <= 0 || value.size > packageLimit ||
      !('sha256' in value) || typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(value.sha256)) {
    throw new Error('更新清单中的文件信息无效。');
  }
  return { size: value.size, sha256: value.sha256.toLowerCase() };
}

function parseManifest(value: unknown): UpdateManifest {
  if (typeof value !== 'object' || value === null || !('version' in value) || !isVersion(value.version) ||
      !('installer' in value) || !('portable' in value)) {
    throw new Error('更新清单格式无效。');
  }
  return { version: value.version, installer: parseAsset(value.installer), portable: parseAsset(value.portable) };
}

export class UpdateRateLimitError extends Error {
  readonly retryAt: number;

  constructor(retryAfter: string | null) {
    const now = Date.now();
    let retryAt = now + 5 * 60_000;
    if (retryAfter) {
      const time = /^\d+$/.test(retryAfter) ? now + Number(retryAfter) * 1000 : Date.parse(retryAfter);
      if (Number.isSafeInteger(time) && time >= now && time <= 8.64e15) retryAt = time;
    }
    const minutes = Math.max(1, Math.ceil((retryAt - now) / 60_000));
    super(`GitHub 暂时限制了更新请求，请在 ${minutes} 分钟后重试。`);
    this.name = 'UpdateRateLimitError';
    this.retryAt = retryAt;
  }
}

async function withResponse<T>(
  url: string, timeout: number, fetcher: typeof fetch, consume: (response: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    let response: Response;
    try {
      response = await fetcher(url, { credentials: 'omit', cache: 'no-store', signal: controller.signal });
    } catch {
      throw new Error('无法连接 GitHub，请检查网络后重试。');
    }
    if (!response.ok) {
      const retryAfter = response.headers.get('retry-after');
      if (response.status === 403 || response.status === 429 || retryAfter !== null) {
        throw new UpdateRateLimitError(retryAfter);
      }
      throw new Error(`GitHub 更新文件暂不可用（HTTP ${response.status}），请稍后重试。`);
    }
    return await consume(response);
  } catch (error) {
    if (controller.signal.aborted) throw new Error('连接 GitHub 超时，请稍后重试。');
    throw error;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

async function* readBounded(response: Response, limit: number) {
  if (!response.body) throw new Error('GitHub 返回了空文件。');
  if (Number(response.headers.get('content-length')) > limit) throw new Error('更新文件超过预期大小。');
  const reader = response.body.getReader();
  let received = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) return;
      received += chunk.value.byteLength;
      if (received > limit) throw new Error('更新文件超过预期大小。');
      yield chunk.value;
    }
  } catch (error) {
    if (error instanceof Error && error.message === '更新文件超过预期大小。') throw error;
    throw new Error('下载过程中连接中断，请重试。');
  } finally {
    reader.releaseLock();
  }
}

export async function fetchManifest(fetcher: typeof fetch = fetch): Promise<UpdateManifest> {
  return withResponse(releases + '/latest/download/update.json', 20_000, fetcher, async (response) => {
    const chunks: Uint8Array[] = [];
    for await (const chunk of readBounded(response, manifestLimit)) chunks.push(chunk);
    let value: unknown;
    try {
      value = JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('无法读取 GitHub 更新清单。');
    }
    return parseManifest(value);
  });
}

export async function downloadUpdate(
  manifest: UpdateManifest, kind: UpdateKind, destination: string,
  onProgress: (received: number, total: number) => void, fetcher: typeof fetch = fetch,
): Promise<void> {
  const release = parseManifest(manifest);
  const file = assetName(release.version, kind);
  const asset = release[kind];
  const url = `${releases}/download/v${release.version}/${file}`;
  await withResponse(url, 15 * 60_000, fetcher, async (response) => {
    const partial = destination + '.' + randomUUID() + '.part';
    const handle = await open(partial, 'wx', 0o600);
    try {
      try {
        const hash = createHash('sha256');
        let received = 0;
        for await (const chunk of readBounded(response, asset.size)) {
          await handle.writeFile(chunk);
          hash.update(chunk);
          received += chunk.byteLength;
          onProgress(received, asset.size);
        }
        if (received !== asset.size || hash.digest('hex') !== asset.sha256) {
          throw new Error('更新包大小或 SHA-256 校验失败，请重新下载。');
        }
      } finally {
        await handle.close();
      }
      await rename(partial, destination);
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }
  });
}
