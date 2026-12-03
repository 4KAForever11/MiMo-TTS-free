export type SpeechRequest = {
  text: string;
  mode: 'preset' | 'design' | 'clone';
  voice?: string;
  voiceDescription?: string;
  sample?: string;
};

type SpeechMessage = { role: 'user' | 'assistant'; content: string };

export type SpeechPayload = {
  model: string;
  messages: SpeechMessage[];
  audio: { format: 'wav'; voice?: string };
};

export const SPEECH_API_URL = 'https://api.xiaomimimo.com/v1/chat/completions';
export const MAX_CLONE_VOICE_LENGTH = 10_000_000;
const REQUEST_TIMEOUT_MS = 60_000;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const DATA_URI_PATTERN = /^data:(audio\/(?:wav|mpeg|mp3));base64,([A-Za-z0-9+/]+={0,2})$/;

class SafeSpeechError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidBase64(value: string) {
  return value.length > 0 && value.length % 4 === 0 && BASE64_PATTERN.test(value) && Buffer.from(value, 'base64').toString('base64') === value;
}

function validateSample(sample: string) {
  const match = DATA_URI_PATTERN.exec(sample);
  if (!match || !isValidBase64(match[2] ?? '')) {
    throw new Error('请选择有效的 WAV 或 MP3 音色样本。');
  }
  if ((match[2] ?? '').length > MAX_CLONE_VOICE_LENGTH) {
    throw new Error('WAV 或 MP3 音色样本编码后不能超过 10 MB。');
  }
}

export function buildSpeechPayload(request: SpeechRequest): SpeechPayload {
  if (!isRecord(request) || typeof request.text !== 'string' || !request.text.trim()) {
    throw new Error('请输入需要合成的文本。');
  }

  switch (request.mode) {
    case 'preset': {
      if (request.voice !== undefined && typeof request.voice !== 'string') {
        throw new Error('请选择有效的预置音色。');
      }
      return {
        model: 'mimo-v2.5-tts',
        messages: [{ role: 'assistant', content: request.text }],
        audio: { format: 'wav', voice: request.voice?.trim() || 'mimo_default' },
      };
    }
    case 'design':
      if (typeof request.voiceDescription !== 'string' || !request.voiceDescription.trim()) {
        throw new Error('请输入音色描述。');
      }
      return {
        model: 'mimo-v2.5-tts-voicedesign',
        messages: [
          { role: 'user', content: request.voiceDescription },
          { role: 'assistant', content: request.text },
        ],
        audio: { format: 'wav' },
      };
    case 'clone':
      if (typeof request.sample !== 'string') {
        throw new Error('请选择 WAV 或 MP3 音色样本。');
      }
      validateSample(request.sample);
      return {
        model: 'mimo-v2.5-tts-voiceclone',
        messages: [
          { role: 'user', content: '' },
          { role: 'assistant', content: request.text },
        ],
        audio: { format: 'wav', voice: request.sample },
      };
    default:
      throw new Error('请选择有效的语音合成模式。');
  }
}

function parseAudioData(value: unknown) {
  if (typeof value !== 'string' || !value) {
    throw new SafeSpeechError('MiMo 返回的音频数据无效。');
  }

  const dataUri = DATA_URI_PATTERN.exec(value);
  if (dataUri) {
    if (!isValidBase64(dataUri[2] ?? '')) {
      throw new SafeSpeechError('MiMo 返回的音频数据无效。');
    }
    return value;
  }

  if (!isValidBase64(value)) {
    throw new SafeSpeechError('MiMo 返回的音频数据无效。');
  }
  return `data:audio/wav;base64,${value}`;
}

export async function synthesizeSpeech(
  request: SpeechRequest,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<{ data: string; model: string }> {
  const payload = buildSpeechPayload(request);
  if (typeof key !== 'string' || !key.trim()) {
    throw new Error('请先配置 MiMo API Key。');
  }

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const apiRequest = (async () => {
    let response: Response;
    try {
      response = await fetcher(SPEECH_API_URL, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'api-key': key.trim() },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch {
      throw new SafeSpeechError('无法连接 MiMo 服务，请检查网络后重试。');
    }

    if (!response.ok) {
      if (response.status === 401) {
        throw new SafeSpeechError('MiMo API Key 无效或已失效，请在顶部 API 设置更新密钥后重试。');
      }
      throw new SafeSpeechError(`MiMo 请求失败（HTTP ${response.status}）。`);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new SafeSpeechError('MiMo 返回的数据格式无效。');
    }

    if (!isRecord(body) || !Array.isArray(body.choices)) {
      throw new SafeSpeechError('MiMo 返回的音频数据无效。');
    }
    const firstChoice = body.choices[0];
    if (!isRecord(firstChoice) || !isRecord(firstChoice.message) || !isRecord(firstChoice.message.audio)) {
      throw new SafeSpeechError('MiMo 返回的音频数据无效。');
    }

    return { data: parseAudioData(firstChoice.message.audio.data), model: payload.model };
  })();

  const timeout = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new SafeSpeechError('语音合成请求超时，请稍后重试。'));
    }, REQUEST_TIMEOUT_MS);
  });

  try {
    return await Promise.race([apiRequest, timeout]);
  } catch (error) {
    if (error instanceof SafeSpeechError) throw error;
    throw new SafeSpeechError('语音合成失败，请稍后重试。');
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}
