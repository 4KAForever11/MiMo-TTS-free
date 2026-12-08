import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from 'electron';
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { apiKeyFilePath, readStoredApiKey, saveStoredApiKey } from './api-key-store';
import { synthesizeSpeech, type SpeechRequest } from './speech';
import type { AudioPayload } from './preload';

import { registerUpdateIpc } from './update-ipc';
import { repairDesktopIcons, shortcutIconName } from './desktop-icons';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

function readEnvironmentFile(filePath: string) {
  try {
    const parsed = dotenv.parse(readFileSync(filePath));
    const key = parsed.MIMO_API_KEY || parsed.mimo_token;
    return key?.trim() || undefined;
  } catch {
    return undefined;
  }
}

async function resolveApiKey() {
  const storedKey = await readStoredApiKey(apiKeyFilePath(app.getPath('userData')), safeStorage);
  if (storedKey) return { key: storedKey, source: '应用 API 设置' };

  const environmentKey = process.env.MIMO_API_KEY || process.env.mimo_token;
  if (environmentKey?.trim()) return { key: environmentKey.trim(), source: 'Windows 环境变量' };

  if (!app.isPackaged) {
    const projectKey = readEnvironmentFile(path.join(process.cwd(), '.env'));
    if (projectKey) return { key: projectKey, source: '项目 .env 文件' };
  }

  const appDirectoryKey = readEnvironmentFile(path.join(path.dirname(process.execPath), '.env'));
  if (appDirectoryKey) return { key: appDirectoryKey, source: '应用目录 .env 文件' };

  const userKey = readEnvironmentFile(path.join(app.getPath('userData'), '.env'));
  return { key: userKey, source: userKey ? '用户目录 .env 文件' : '' };
}

ipcMain.handle('mimo:get-api-key-status', async () => {
  const { key, source } = await resolveApiKey();
  return { configured: Boolean(key), source };
});

ipcMain.handle('mimo:set-api-key', async (_event, value: unknown) => {
  await saveStoredApiKey(apiKeyFilePath(app.getPath('userData')), value, safeStorage);
  return { configured: true, source: '应用 API 设置' };
});

async function synthesize(request: SpeechRequest) {
  const { key } = await resolveApiKey();
  if (!key) throw new Error('尚未配置 MiMo API Key。请点击顶部“API 设置”填写密钥。');

  return synthesizeSpeech(request, key);
}

ipcMain.handle('mimo:synthesize', (_event, request: SpeechRequest) => synthesize(request));

ipcMain.handle('mimo:save-audio', async (_event, audio: AudioPayload) => {
  const result = await dialog.showSaveDialog({
    title: '导出 WAV 音频',
    defaultPath: audio.filename || 'mimo-voice.wav',
    filters: [{ name: 'WAV 音频', extensions: ['wav'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const base64 = audio.data.replace(/^data:audio\/wav;base64,/, '');
  await writeFile(result.filePath, Buffer.from(base64, 'base64'));
  return { canceled: false, filePath: result.filePath };
});

async function createWindow() {
  const window = new BrowserWindow({
    width: 1420,
    height: 900,
    autoHideMenuBar: true,
    minWidth: 720,
    minHeight: 700,
    backgroundColor: '#f4f1ec',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  registerUpdateIpc(window);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  if (!app.isPackaged && DEV_URL) await window.loadURL(DEV_URL);
  else await window.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
}

app.whenReady().then(() => {
  if (process.platform === 'win32' && app.isPackaged) {
    const icon = path.join(process.resourcesPath, shortcutIconName);
    void repairDesktopIcons(app.getPath('desktop'), process.execPath, icon, shell)
      .catch(() => console.warn('无法访问桌面快捷方式或应用图标。'));
  }
  return createWindow();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
