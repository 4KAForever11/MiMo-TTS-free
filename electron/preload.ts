import { contextBridge, ipcRenderer } from 'electron';
import type { SpeechRequest } from './speech';
import type { DubRequest, DubProgress } from './dubbing';

import type { ProjectLink, UpdateProgress } from './update-ipc';

async function invoke(channel: string, ...args: unknown[]) {
  try {
    return await ipcRenderer.invoke(channel, ...args);
  } catch (error) {
    const message = error instanceof Error ? error.message : '操作失败，请重试。';
    throw new Error(message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''));
  }
}

contextBridge.exposeInMainWorld('mimo', {
  getAppInfo: () => invoke('mimo:app-info'),
  openProjectLink: (link: ProjectLink) => invoke('mimo:project-link', link),
  checkUpdate: () => invoke('mimo:check-update'),
  downloadUpdate: (version: string) => invoke('mimo:download-update', version),
  installUpdate: (version: string) => invoke('mimo:install-update', version),
  onUpdateProgress: (callback: (progress: UpdateProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: UpdateProgress) => callback(progress);
    ipcRenderer.on('mimo:update-progress', listener);
    return () => { ipcRenderer.removeListener('mimo:update-progress', listener); };
  },
  getApiKeyStatus: () => invoke('mimo:get-api-key-status'),
  setApiKey: (key: string) => invoke('mimo:set-api-key', key),
  synthesize: (request: SpeechRequest) => invoke('mimo:synthesize', request),
  dub: (request: DubRequest) => invoke('mimo:dub', request),
  stopDub: () => invoke('mimo:stop-dub'),
  openDub: () => invoke('mimo:open-dub'),
  onDubProgress: (callback: (value: DubProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: DubProgress) => callback(value);
    ipcRenderer.on('mimo:dub-progress', listener);
    return () => { ipcRenderer.removeListener('mimo:dub-progress', listener); };
  },
  saveAudio: (audio: AudioPayload) => invoke('mimo:save-audio', audio),
});

export type ApiKeyStatus = { configured: boolean; source: string };

export type AudioPayload = {
  data: string;
  filename?: string;
};
