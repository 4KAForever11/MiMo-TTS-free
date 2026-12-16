/// <reference types="vite/client" />

interface Window {
  mimo: {
    dub: (request: import('../electron/dubbing').DubRequest) => Promise<{ done: number; folder: string } | null>;
    stopDub: () => Promise<void>;
    openDub: () => Promise<void>;
    onDubProgress: (callback: (value: import('../electron/dubbing').DubProgress) => void) => () => void;
    getAppInfo: () => Promise<{version: string; kind: 'installer' | 'portable'; packaged: boolean}>;
    openProjectLink: (link: import('../electron/update-ipc').ProjectLink) => Promise<void>;
    checkUpdate: () => Promise<{available: boolean; version: string}>;
    downloadUpdate: (version: string) => Promise<{canceled: boolean; kind: 'installer' | 'portable'}>;
    installUpdate: (version: string) => Promise<void>;
    onUpdateProgress: (callback: (progress: import('../electron/update-ipc').UpdateProgress) => void) => () => void;
    getApiKeyStatus: () => Promise<import('../electron/preload').ApiKeyStatus>;
    setApiKey: (key: string) => Promise<import('../electron/preload').ApiKeyStatus>;
    synthesize: (request: import('../electron/speech').SpeechRequest) => Promise<{ data: string; model: string }>;
    saveAudio: (audio: import('../electron/preload').AudioPayload) => Promise<{ canceled: boolean; filePath?: string }>;
  };
}
