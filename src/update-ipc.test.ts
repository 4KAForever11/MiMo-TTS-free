import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { BrowserWindow } from 'electron';
import { assetName } from '../electron/updates';
import { registerUpdateIpc } from '../electron/update-ipc';

const mocks = vi.hoisted(() => ({
  handle: vi.fn(), fetch: vi.fn(), openPath: vi.fn(), quit: vi.fn(),
  userDir: vi.fn(), saveDialog: vi.fn(), installed: vi.fn(),
}));
vi.mock('electron', () => ({
  ipcMain: { handle: mocks.handle }, net: { fetch: mocks.fetch }, dialog: { showSaveDialog: mocks.saveDialog },
  shell: { openPath: mocks.openPath }, app: { getVersion: () => '0.3.0', isPackaged: true, quit: mocks.quit, getPath: mocks.userDir },
}));
vi.mock('node:fs', async (original) => ({ ...await original<typeof import('node:fs')>(), existsSync: mocks.installed }));

const webContents = { mainFrame: {}, send: vi.fn() };
const window = { isDestroyed: () => false, webContents } as unknown as BrowserWindow;
const payload = Buffer.from('test package');
const asset = { size: payload.length, sha256: createHash('sha256').update(payload).digest('hex') };
const release = { version: '0.4.0', installer: asset, portable: asset };

function invoke(channel: string, ...args: unknown[]) {
  const handler = mocks.handle.mock.calls.find(([name]) => name === 'mimo:' + channel)?.[1];
  return handler({ sender: webContents, senderFrame: webContents.mainFrame }, ...args);
}

let directory: string;
beforeEach(async () => {
  vi.resetAllMocks();
  directory = await mkdtemp(path.join(tmpdir(), 'mimo-update-ipc-'));
  mocks.userDir.mockReturnValue(directory);
  mocks.installed.mockReturnValue(true);
});
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

describe('desktop update flow', () => {
  it('only checks on demand and shares simultaneous and repeated checks', async () => {
    registerUpdateIpc(window);
    expect(mocks.fetch).not.toHaveBeenCalled();
    mocks.fetch.mockResolvedValueOnce(Response.json(release));
    const results = await Promise.all([invoke('check-update'), invoke('check-update')]);
    expect(results[0]).toEqual({ version: '0.4.0', available: true });
    await invoke('check-update');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('does not call GitHub again during a 429 cooldown', async () => {
    registerUpdateIpc(window);
    mocks.fetch.mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '10' } }));
    await expect(invoke('check-update')).rejects.toThrow('限制');
    await expect(invoke('check-update')).rejects.toThrow('重试');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('only launches a verified and explicitly confirmed installer', async () => {
    registerUpdateIpc(window);
    mocks.fetch.mockResolvedValueOnce(Response.json(release));
    await invoke('check-update');
    await expect(invoke('download-update', '0.5.0')).rejects.toThrow();
    mocks.fetch.mockResolvedValueOnce(new Response(payload));
    await invoke('download-update', release.version);
    expect(mocks.openPath).not.toHaveBeenCalled();
    const installer = path.join(directory, 'updates', assetName(release.version, 'installer'));
    await writeFile(installer, 'edited');
    await expect(invoke('install-update', release.version)).rejects.toThrow('校验失败');
    expect(mocks.quit).not.toHaveBeenCalled();
    mocks.fetch.mockResolvedValueOnce(new Response(payload));
    await invoke('download-update', release.version);
    mocks.openPath.mockResolvedValue('');
    await invoke('install-update', release.version);
    expect(mocks.openPath).toHaveBeenCalledWith(installer);
    expect(mocks.quit).toHaveBeenCalledOnce();
  });

  it('canceling a portable save dialog does not download or launch anything', async () => {
    mocks.installed.mockReturnValue(false);
    registerUpdateIpc(window);
    mocks.fetch.mockResolvedValueOnce(Response.json(release));
    await invoke('check-update');
    mocks.saveDialog.mockResolvedValue({ canceled: true });
    await expect(invoke('download-update', release.version)).resolves.toEqual({ kind: 'portable', canceled: true });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.openPath).not.toHaveBeenCalled();
  });
});
