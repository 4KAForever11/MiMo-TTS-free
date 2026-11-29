import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import type { AudioPayload, SynthesisRequest } from './preload';

const API_URL = 'https://api.xiaomimimo.com/v1/chat/completions';
const DEV_URL = process.env.VITE_DEV_SERVER_URL;

function loadToken() {
  const candidates = [
    path.join(process.cwd(), '.env'),
    path.join(app.getAppPath(), '.env'),
    path.join(process.resourcesPath, '.env'),
    path.join(app.getPath('userData'), '.env'),
    path.join(path.dirname(process.execPath), '.env'),
  ];
  for (const file of candidates) {
    try {
      const result = dotenv.parse(require('node:fs').readFileSync(file));
      if (result.mimo_token) return result.mimo_token;
    } catch {
      // Try the next location.
    }
  }
  return process.env.mimo_token;
}

function decodeAudio(value: unknown) {
  if (typeof value !== 'string' || !value) throw new Error('MiMo 返回中没有可播放的音频数据。');
  return value.startsWith('data:') ? value : `data:audio/wav;base64,${value}`;
}

async function synthesize(request: SynthesisRequest) {
  const token = loadToken();
  if (!token) throw new Error('未找到 API Token，请确认项目根目录存在 .env 文件。');
  if (!request.text.trim()) throw new Error('请输入需要合成的文本。');

  const isDesign = request.mode === 'design';
  const payload = {
    model: request.model || (isDesign ? 'mimo-v2.5-tts-voicedesign' : 'mimo-v2.5-tts'),
    messages: [
      { role: 'user', content: isDesign ? (request.voiceDescription || '自然、清晰、亲切的中文声音') : '请将下面的文字转换为语音。' },
      { role: 'assistant', content: request.text },
    ],
    audio: {
      format: 'wav',
      ...(isDesign ? { voice_description: request.voiceDescription || '自然、清晰、亲切的中文声音' } : { voice: request.voice || 'mimo_default' }),
    },
  };

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': token },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.error?.message || body?.message || `请求失败（${response.status}）`;
    throw new Error(message);
  }
  const audio = body?.choices?.[0]?.message?.audio?.data;
  return { data: decodeAudio(audio), model: payload.model };
}

ipcMain.handle('mimo:synthesize', (_event, request: SynthesisRequest) => synthesize(request));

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
    minWidth: 1060,
    minHeight: 700,
    backgroundColor: '#f4f1ec',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  if (DEV_URL) await window.loadURL(DEV_URL);
  else await window.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
