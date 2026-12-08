import { app, BrowserWindow, dialog, ipcMain, net, shell } from 'electron';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { assetName, downloadUpdate, fetchManifest, isNewerVersion, UpdateRateLimitError, type UpdateManifest, type UpdateKind } from './updates';

const project = 'https://github.com/4KAForever11/MiMo-TTS-free';
const links = {
  project,
  author: 'https://github.com/4KAForever11',
  releases: project + '/releases/latest',
} as const;

export type ProjectLink = keyof typeof links;
export type UpdateProgress = { received: number; total: number };

function packageKind(): UpdateKind {
  const uninstaller = path.join(path.dirname(process.execPath), 'Uninstall MiMo TTS Studio.exe');
  return existsSync(uninstaller) ? 'installer' : 'portable';
}

export function registerUpdateIpc(window: BrowserWindow) {
  const currentVersion = app.getVersion();
  const kind = packageKind();
  const fetchPublic: typeof fetch = (input, init) => net.fetch(input instanceof URL ? input.href : input, init);
  let manifest: UpdateManifest | undefined;
  let checkedAt = 0;
  let retryAt = 0;
  let checkInFlight: Promise<UpdateManifest> | undefined;
  let downloadInFlight = false;
  let launching = false;
  let ready: { file: string; release: UpdateManifest } | undefined;

  function handle<T extends unknown[], R>(channel: string, action: (...args: T) => R) {
    ipcMain.handle(channel, (event, ...args: T) => {
      if (window.isDestroyed() || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
        throw new Error('更新请求来源无效。');
      }
      return action(...args);
    });
  }

  function checkCooldown() {
    if (Date.now() < retryAt) {
      throw new Error('GitHub 暂时限制访问，请在 ' + new Date(retryAt).toLocaleTimeString() + ' 后重试。');
    }
  }

  async function check() {
    checkCooldown();
    if (manifest && Date.now() - checkedAt < 60_000) return manifest;
    checkInFlight ??= fetchManifest(fetchPublic).then(result => {
      manifest = result;
      checkedAt = Date.now();
      return result;
    }).catch((error: unknown) => {
      if (error instanceof UpdateRateLimitError) retryAt = error.retryAt;
      throw error;
    }).finally(() => { checkInFlight = undefined; });
    return checkInFlight;
  }

  handle('mimo:app-info', () => ({ version: currentVersion, kind, packaged: app.isPackaged }));
  handle('mimo:project-link', async (link: ProjectLink) => {
    if (!Object.hasOwn(links, link)) throw new Error('无效的主页链接。');
    await shell.openExternal(links[link]);
  });
  handle('mimo:check-update', async () => {
    const release = await check();
    return { available: isNewerVersion(release.version, currentVersion), version: release.version };
  });
  handle('mimo:download-update', async (version: string) => {
    checkCooldown();
    const release = manifest;
    if (!app.isPackaged || !release || version !== release.version || !isNewerVersion(version, currentVersion)) {
      throw new Error('请在发行版中重新检查更新。');
    }
    if (downloadInFlight || launching) throw new Error('已有更新操作正在进行。');
    downloadInFlight = true;
    try {
      const name = assetName(version, kind);
      let destination: string;
      if (kind === 'portable') {
        const choice = await dialog.showSaveDialog(window, {
          title: '保存新版便携包', defaultPath: path.join(app.getPath('downloads'), name),
          filters: [{ name: '便携版 ZIP', extensions: ['zip'] }],
        });
        if (choice.canceled || !choice.filePath) return { canceled: true, kind };
        destination = choice.filePath;
      } else {
        const directory = path.join(app.getPath('userData'), 'updates');
        await mkdir(directory, { recursive: true });
        destination = path.join(directory, name);
      }
      let lastProgress = 0;
      await downloadUpdate(release, kind, destination, (received, total) => {
        const now = Date.now();
        if (window.isDestroyed() || (received !== total && now - lastProgress < 100)) return;
        lastProgress = now;
        window.webContents.send('mimo:update-progress', { received, total });
      }, fetchPublic);
      if (kind === 'installer') ready = { file: destination, release };
      return { canceled: false, kind };
    } catch (error) {
      if (error instanceof UpdateRateLimitError) retryAt = error.retryAt;
      throw error;
    } finally { downloadInFlight = false; }
  });
  handle('mimo:install-update', async (version: string) => {
    const pending = ready;
    if (!pending || pending.release.version !== version || launching || downloadInFlight) throw new Error('请先下载更新。');
    launching = true;
    try {
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(pending.file)) hash.update(chunk);
      if (hash.digest('hex') !== pending.release.installer.sha256.toLowerCase()) {
        ready = undefined;
        throw new Error('安装包校验失败，请重新下载。');
      }
      const error = await shell.openPath(pending.file);
      if (error) throw new Error('安装程序启动失败，请从发行页下载安装包。');
      app.quit();
    } finally { launching = false; }
  });
}
