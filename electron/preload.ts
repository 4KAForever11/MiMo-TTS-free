import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('mimo', {
  synthesize: (request: SynthesisRequest) => ipcRenderer.invoke('mimo:synthesize', request),
  saveAudio: (audio: AudioPayload) => ipcRenderer.invoke('mimo:save-audio', audio),
});

export type SynthesisRequest = {
  text: string;
  mode: 'preset' | 'design';
  voice?: string;
  voiceDescription?: string;
  model?: string;
};

export type AudioPayload = {
  data: string;
  filename?: string;
};
