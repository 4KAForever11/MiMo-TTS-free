export type Cue = { text: string; start?: number; end?: number };

function milliseconds(value: string) {
  const parts = /^(?:(\d+):)?([0-5]\d):([0-5]\d)[,.](\d{1,3})$/.exec(value);
  if (!parts) return NaN;
  return ((Number(parts[1] || 0) * 60 + Number(parts[2])) * 60 + Number(parts[3])) * 1000
    + Number(parts[4].padEnd(3, '0'));
}

export function parseScript(name: string, input: string, paragraphs = false): Cue[] {
  const source = input.replace(/\r\n?/g, '\n').trim();
  const cues: Cue[] = [];
  if (/\.txt$/i.test(name)) {
    for (const part of source.split(paragraphs ? /\n[ \t]*\n+/ : /\n/)) {
      const text = part.replace(/\n/g, ' ').trim();
      if (text) cues.push({ text });
    }
  } else if (/\.(srt|vtt)$/i.test(name)) {
    for (const block of source.split(/\n[ \t]*\n+/)) {
      const lines = block.trim().split('\n');
      if (/\.vtt$/i.test(name) && /^(WEBVTT|NOTE|STYLE|REGION)(\s|$)/.test(lines[0])) continue;
      if (!lines[0].includes('-->')) lines.shift();
      const timing = /^(\S+)\s*-->\s*(\S+)/.exec(lines.shift()?.trim() || '');
      const start = milliseconds(timing?.[1] || '');
      const end = milliseconds(timing?.[2] || '');
      const text = lines.join(' ').replace(/<[^>]*>|\{\\[^}]*\}/g, '')
        .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
      if (!(end > start) || !text || text.includes('-->') || start < (cues.at(-1)?.start ?? 0)) {
        throw new Error(`第 ${cues.length + 1} 段字幕有误，请检查时间码、正文和段间空行。`);
      }
      cues.push({ start, end, text });
    }
  } else throw new Error('请选择 SRT、VTT 或 TXT 文件。');
  if (!cues.length) throw new Error('没有找到可朗读的内容。');
  return cues;
}
