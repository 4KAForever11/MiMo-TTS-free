import { test, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseScript } from './subtitles';
import { exportDub, type DubRequest } from '../electron/dubbing';

test('reads SRT, VTT with comments, styles and cue settings', () => {
  const expected = [{start: 1350, end: 2100, text: '你好 世界'}];
  expect(parseScript('a.SRT', '\ufeff1\r\n00:00:01,350 --> 00:00:02,100\r\n你好\r\n世界')).toEqual(expected);
  expect(parseScript('b.vtt', 'WEBVTT\n\nNOTE hi\n\n01\n00:01.350 --> 00:02.100 align:start\n<i>你好</i> 世界')).toEqual(expected);
  expect(() => parseScript('c.srt', '00:02.000 --> 00:01.000\nhi')).toThrow('第 1 段');
});

test('TXT respects paragraph breaks and ignores blank lines', () => {
  expect(parseScript('a.txt', 'A\nB\n \nC')).toHaveLength(3);
  expect(parseScript('a.txt', 'A\nB\n \nC', true)).toEqual([{text:'A B'}, {text:'C'}]);
});

const request: DubRequest = {voice:{mode:'preset'}, gap: 300, cues: [{text:'A'}, {text:'B'}]};
const sample = Buffer.concat([Buffer.from('524946468400000057415645666d74201000000001000100c05d000080bb0000020010006461746160000000','hex'), Buffer.alloc(96,1)]);
const speak = async () => ({data:'data:audio/wav;base64,' + sample.toString('base64')});

test('preserves full clips, subtitle leading silence, overlap and final padding', async () => {
  const warnings: string[] = [];
  const {folder} = await exportDub(tmpdir(), {...request, cues: [
    {text:'A', start:1, end:2}, {text:'B', start:2, end:10}
  ]}, speak, p => warnings.push(p.warning), () => false);
  const track = await readFile(join(folder,'完整配音.wav'));
  expect(warnings).toEqual(['','超时 1 ms','顺延 1 ms']);
  expect(track.readUInt32LE(40)).toEqual(480);
  expect(track.subarray(44)).toEqual(Buffer.concat([Buffer.alloc(48), Buffer.alloc(192,1), Buffer.alloc(240)]));
});

test('inserts TXT gap and keeps numbered WAV files', async () => {
  const {folder} = await exportDub(tmpdir(), request, speak, () => {}, () => false);
  expect(await readFile(join(folder,'00002.wav'))).toEqual(sample);
  expect((await readFile(join(folder,'完整配音.wav'))).length).toBe(44+304*48);
});

test.each(['cancel','failure'])('keeps playable partial track after %s', async mode => {
  let folder = '';
  let done = 0;
  const result = exportDub(tmpdir(), request, async () => {
    if (done) throw new Error('offline');
    return speak();
  }, p => { folder = p.folder; done = p.done; }, () => mode === 'cancel' && done === 1);
  if (mode === 'failure') await expect(result).rejects.toThrow('第 2 段');
  else expect((await result).done).toBe(1);
  expect(await readFile(join(folder,'部分配音.wav'))).toEqual(sample);
});
