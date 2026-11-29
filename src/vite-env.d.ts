/// <reference types="vite/client" />

interface Window {
  mimo: {
    synthesize: (request: import('../electron/preload').SynthesisRequest) => Promise<{ data: string; model: string }>;
    saveAudio: (audio: import('../electron/preload').AudioPayload) => Promise<{ canceled: boolean; filePath?: string }>;
  };
}
