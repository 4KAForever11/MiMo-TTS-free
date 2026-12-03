/// <reference types="vite/client" />

interface Window {
  mimo: {
    getApiKeyStatus: () => Promise<import('../electron/preload').ApiKeyStatus>;
    setApiKey: (key: string) => Promise<import('../electron/preload').ApiKeyStatus>;
    synthesize: (request: import('../electron/speech').SpeechRequest) => Promise<{ data: string; model: string }>;
    saveAudio: (audio: import('../electron/preload').AudioPayload) => Promise<{ canceled: boolean; filePath?: string }>;
  };
}
