export type Voice = { id: string; name: string; label: string; tone: string; sample: string; color: string };

export const VOICES: Voice[] = [
  { id: '冰糖', name: '冰糖', label: '甜润女声', tone: '柔和 / 细腻', sample: '晚安，愿你今晚做一个轻松的好梦。', color: '#bb8b63' },
  { id: '茉莉', name: '茉莉', label: '知性女声', tone: '自然 / 从容', sample: '声音是文字的另一种温度。', color: '#738c74' },
  { id: '苏打', name: '苏打', label: '阳光男声', tone: '活泼 / 明亮', sample: '今天也要保持好心情，去发现一些新鲜事！', color: '#b45f80' },
  { id: '白桦', name: '白桦', label: '成熟男声', tone: '温暖 / 稳重', sample: '你好，这是一段沉稳自然的声音试听。', color: '#5c7f70' },
  { id: 'Mia', name: 'Mia', label: '清澈女声', tone: '亲和 / 清晰', sample: 'Hello, this is a short voice preview from MiMo.', color: '#dd6b4d' },
  { id: 'Milo', name: 'Milo', label: '稳重男声', tone: '自然 / 从容', sample: 'Hello, this is Milo from MiMo TTS Studio.', color: '#87715d' },
];

export const DEFAULT_TEXT = '欢迎使用 MiMo TTS Studio。\n\n输入一段文字，选择喜欢的声音，点击合成即可生成自然流畅的语音。';
export const PREVIEW_TEXT = '你好，这是一段音色试听。';

export function countCharacters(text: string) {
  return [...text].length;
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds)) return '00:00';
  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}
