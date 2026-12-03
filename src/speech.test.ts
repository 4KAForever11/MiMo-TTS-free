import { describe, expect, it, vi } from 'vitest';
import {
  buildSpeechPayload,
  MAX_CLONE_VOICE_LENGTH,
  SPEECH_API_URL,
  synthesizeSpeech,
} from '../electron/speech';

const cloneSample = 'data:audio/wav;base64,UklGRg==';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('buildSpeechPayload', () => {
  it('puts target text in an assistant message for preset voices', () => {
    expect(buildSpeechPayload({ text: '你好', mode: 'preset', voice: '茉莉' })).toEqual({
      model: 'mimo-v2.5-tts',
      messages: [{ role: 'assistant', content: '你好' }],
      audio: { format: 'wav', voice: '茉莉' },
    });
  });

  it('puts the design description in a user message and target text in assistant', () => {
    expect(buildSpeechPayload({
      text: '早上好',
      mode: 'design',
      voiceDescription: '温暖、清晰的女声',
    })).toEqual({
      model: 'mimo-v2.5-tts-voicedesign',
      messages: [
        { role: 'user', content: '温暖、清晰的女声' },
        { role: 'assistant', content: '早上好' },
      ],
      audio: { format: 'wav' },
    });
  });

  it('uses the clone model and accepts WAV and MP3 data URIs within the limit', () => {
    expect(buildSpeechPayload({ text: '你好', mode: 'clone', sample: cloneSample })).toEqual({
      model: 'mimo-v2.5-tts-voiceclone',
      messages: [
        { role: 'user', content: '' },
        { role: 'assistant', content: '你好' },
      ],
      audio: { format: 'wav', voice: cloneSample },
    });
    expect(buildSpeechPayload({
      text: 'Hello',
      mode: 'clone',
      sample: 'data:audio/mpeg;base64,SUQz',
    }).audio.voice).toBe('data:audio/mpeg;base64,SUQz');
  });

  it('accepts the 10 MB Base64 limit without counting the data URI prefix', () => {
    const sample = `data:audio/wav;base64,${'A'.repeat(MAX_CLONE_VOICE_LENGTH)}`;
    expect(buildSpeechPayload({ text: '你好', mode: 'clone', sample }).audio.voice).toBe(sample);
  });

  it('rejects incomplete requests and invalid or oversized clone samples', () => {
    expect(() => buildSpeechPayload({ text: ' ', mode: 'preset' })).toThrow('请输入需要合成的文本');
    expect(() => buildSpeechPayload({ text: 'x', mode: 'design' })).toThrow('请输入音色描述');
    expect(() => buildSpeechPayload({ text: 'x', mode: 'clone' })).toThrow('请选择 WAV 或 MP3 音色样本');
    expect(() => buildSpeechPayload({ text: 'x', mode: 'clone', sample: 'data:audio/ogg;base64,QQ==' }))
      .toThrow('有效的 WAV 或 MP3 音色样本');
    const tooLarge = `data:audio/wav;base64,${'A'.repeat(MAX_CLONE_VOICE_LENGTH + 4)}`;
    expect(() => buildSpeechPayload({ text: 'x', mode: 'clone', sample: tooLarge })).toThrow('不能超过 10 MB');
  });
});

describe('synthesizeSpeech', () => {
  it('sends the documented API key header and parses the audio response', async () => {
    let requestUrl = '';
    let requestInit: RequestInit | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return jsonResponse({
        model: 'mimo-v2.5-tts',
        choices: [{ message: { audio: { data: 'UklGRg==' } } }],
      });
    };

    await expect(synthesizeSpeech({ text: '你好', mode: 'preset' }, 'test-secret', fetcher))
      .resolves.toEqual({ data: 'data:audio/wav;base64,UklGRg==', model: 'mimo-v2.5-tts' });
    expect(requestUrl).toBe(SPEECH_API_URL);
    const headers = new Headers(requestInit?.headers);
    expect(headers.get('api-key')).toBe('test-secret');
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.has('authorization')).toBe(false);
    expect(JSON.parse(String(requestInit?.body))).toEqual(buildSpeechPayload({ text: '你好', mode: 'preset' }));
  });

  it('returns a safe error for server responses without exposing their body', async () => {
    const secret = 'private-error-payload';
    const fetcher: typeof fetch = async () => jsonResponse({ error: { message: secret } }, 401);

    await expect(synthesizeSpeech({ text: '你好', mode: 'preset' }, 'test-secret', fetcher))
      .rejects.toThrow('MiMo API Key 无效或已失效，请在顶部 API 设置更新密钥后重试。');
    await expect(synthesizeSpeech({ text: '你好', mode: 'preset' }, 'test-secret', fetcher))
      .rejects.not.toThrow(secret);
  });

  it('sanitizes network and malformed-response errors', async () => {
    const networkError = new Error('request failed with key test-secret');
    const failedFetch: typeof fetch = async () => { throw networkError; };
    await expect(synthesizeSpeech({ text: '你好', mode: 'preset' }, 'test-secret', failedFetch))
      .rejects.toThrow('无法连接 MiMo 服务');

    const malformedFetch: typeof fetch = async () => jsonResponse({ choices: [] });
    await expect(synthesizeSpeech({ text: '你好', mode: 'preset' }, 'test-secret', malformedFetch))
      .rejects.toThrow('MiMo 返回的音频数据无效');
  });

  it('aborts requests that exceed the timeout', async () => {
    vi.useFakeTimers();
    const fetcher: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    });
    try {
      const pending = synthesizeSpeech({ text: '你好', mode: 'preset' }, 'test-secret', fetcher);
      const assertion = expect(pending).rejects.toThrow('请求超时');
      await vi.advanceTimersByTimeAsync(60_000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });
});
