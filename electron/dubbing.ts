import { mkdtemp, open, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SpeechRequest } from './speech';

export type DubRequest = {
  cues: { text: string; start?: number; end?: number }[];
  voice: Omit<SpeechRequest, 'text'>;
  gap: number;
};
export type DubProgress = { done: number; warning: string; folder: string };

function pcm(wav: Buffer) {
  if (wav.toString('ascii', 0, 4) === 'RIFF' && wav.toString('ascii', 8, 12) === 'WAVE') {
    let valid = false;
    for (let i = 12; i + 8 <= wav.length;) {
      const id = wav.toString('ascii', i, i + 4);
      const length = wav.readUInt32LE(i + 4);
      i += 8;
      if (i + length > wav.length) break;
      if (id === 'fmt ' && length >= 16) {
        valid = wav.readUInt16LE(i) === 1 && wav.readUInt16LE(i + 2) === 1
          && wav.readUInt32LE(i + 4) === 24000 && wav.readUInt16LE(i + 14) === 16;
      }
      if (valid && id === 'data' && length && length % 2 === 0) return wav.subarray(i, i + length);
      i += length + length % 2;
    }
  }
  throw new Error('音频格式异常，需要 24 kHz 单声道 16 位 PCM WAV。');
}

function header(size: number) {
  const bytes = Buffer.from('524946460000000057415645666d74201000000001000100c05d000080bb0000020010006461746100000000', 'hex');
  bytes.writeUInt32LE(size + 36, 4);
  bytes.writeUInt32LE(size, 40);
  return bytes;
}

export async function exportDub(parent: string, { cues, voice, gap }: DubRequest,
  speak: (request: SpeechRequest) => Promise<{ data: string }>,
  progress: (value: DubProgress) => void, stopped: () => boolean) {
  const timed = cues[0]?.start !== undefined;
  if (!cues.length || !Number.isInteger(gap) || gap < 0 || gap > 5000 ||
    cues.some(({ text, start, end }) => !text.trim() || (timed
      ? !(Number.isInteger(start) && Number.isInteger(end) && start! >= 0 && end! > start! && end! <= 86400000)
      : start !== undefined || end !== undefined))) throw new Error('请检查分段内容和时间，时间轴最长 24 小时。');

  const folder = await mkdtemp(path.join(parent, 'MiMo-配音-'));
  const temp = path.join(folder, '完整配音.wav.part');
  const track = await open(temp, 'wx');
  let cursor = 0;
  let size = 0;
  let done = 0;
  let failure: Error | undefined;
  progress({ done, folder, warning: '' });
  try {
    for (const cue of cues) {
      if (stopped()) break;
      let wav: Buffer;
      let samples: Buffer;
      try {
        const result = await speak({ ...voice, text: cue.text.trim() });
        wav = Buffer.from(result.data.split(',')[1], 'base64');
        samples = pcm(wav);
      } catch (error) {
        failure = new Error(`第 ${done + 1} 段生成失败。${(error as Error).message}`);
        break;
      }
      // 24 samples per millisecond, two bytes per sample. Gaps read back as silence.
      const target = cue.start === undefined ? cursor + (done ? gap * 48 : 0) : cue.start * 48;
      const offset = Math.max(cursor, target);
      cursor = offset + samples.length;
      size = Math.max(size, cursor, (cue.end ?? 0) * 48);
      if (size > 0xffffffff - 36) throw new Error('整轨超出 WAV 大小限制，请分批导出。');
      await writeFile(path.join(folder, `${String(done + 1).padStart(5, '0')}.wav`), wav, { flag: 'wx' });
      let written = 0;
      while (written < samples.length) {
        const part = await track.write(samples, written, samples.length - written, 44 + offset + written);
        if (!part.bytesWritten) throw new Error('无法写入音轨，请检查磁盘空间。');
        written += part.bytesWritten;
      }
      const warning = [offset > target && `顺延 ${Math.ceil((offset - target) / 48)} ms`,
        cue.end !== undefined && cursor > cue.end * 48 && `超时 ${Math.ceil(cursor / 48 - cue.end)} ms`].filter(Boolean).join(' · ');
      progress({ done: ++done, folder, warning });
    }
    await track.truncate(44 + size);
    await track.write(header(size), 0, 44, 0);
  } finally {
    await track.close();
  }
  if (done) await rename(temp, path.join(folder, done === cues.length ? '完整配音.wav' : '部分配音.wav'));
  else await unlink(temp);
  if (failure) throw failure;
  return { done, folder };
}
