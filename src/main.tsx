import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Download, Headphones, Loader2, Moon, Pause, Play, Plus, RotateCcw, Send, Sparkles, Sun, Volume2, WandSparkles } from 'lucide-react';
import { DEFAULT_TEXT, formatDuration, PREVIEW_TEXT, VOICES, countCharacters, type Voice } from './mimo';
import './styles.css';

type Theme = 'light' | 'dark';
type Mode = 'preset' | 'design';

function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('mimo-theme') as Theme) || 'light');
  const [mode, setMode] = useState<Mode>('preset');
  const [text, setText] = useState(DEFAULT_TEXT);
  const [selectedVoice, setSelectedVoice] = useState<Voice>(VOICES[0]);
  const [designPrompt, setDesignPrompt] = useState('温柔、清晰、自然的中文女声，语速适中');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState('mimo-voice.wav');
  const [status, setStatus] = useState('准备就绪');
  const [savedPath, setSavedPath] = useState('');
  const [error, setError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('mimo-theme', theme);
  }, [theme]);

  const activeVoiceLabel = mode === 'preset' ? `${selectedVoice.name} · ${selectedVoice.label}` : designPrompt || '自定义音色';
  const canSynthesize = text.trim().length > 0 && !isSynthesizing;
  const statusTone = error ? 'error' : status === '合成完成' ? 'success' : 'neutral';

  function setAudio(data: string, name: string) {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(data);
    setAudioName(name);
    setProgress(0);
    setIsPlaying(false);
    setStatus('合成完成');
    setError('');
  }

  async function synthesize(nextText = text, previewVoice?: Voice) {
    if (!nextText.trim()) return;
    setError('');
    if (previewVoice) setPreviewing(previewVoice.id);
    else setIsSynthesizing(true);
    setStatus(previewVoice ? `正在试听 ${previewVoice.name}` : '正在生成 WAV 音频');
    try {
      const result = await window.mimo.synthesize({
        text: nextText,
        mode: previewVoice ? 'preset' : mode,
        voice: previewVoice?.id || (mode === 'preset' ? selectedVoice.id : undefined),
        voiceDescription: mode === 'design' ? designPrompt : undefined,
      });
      if (previewVoice) {
        const preview = new Audio(result.data);
        preview.onended = () => setPreviewing(null);
        preview.onerror = () => { setPreviewing(null); setError('试听音频播放失败。'); };
        await preview.play();
      } else {
        setAudio(result.data, `mimo-${new Date().toISOString().slice(0, 10)}.wav`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '请求失败，请稍后重试。');
      setStatus('等待操作');
    } finally {
      setIsSynthesizing(false);
      setPreviewing(null);
    }
  }

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play(); else audio.pause();
  }

  async function saveAudio() {
    if (!audioUrl) return;
    const result = await window.mimo.saveAudio({ data: audioUrl, filename: audioName });
    if (!result.canceled && result.filePath) {
      setSavedPath(result.filePath);
      setStatus('已保存到本地');
    }
  }

  const percent = duration ? Math.min(100, (progress / duration) * 100) : 0;
  const footerText = useMemo(() => `${countCharacters(text).toLocaleString('zh-CN')} 字符`, [text]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark"><Sparkles size={17} strokeWidth={2.4} /></div>
          <div><div className="brand-name">MiMo TTS</div><div className="brand-subtitle">Studio</div></div>
        </div>
        <div className="topbar-meta"><span className="online-dot" /> MiMo API <span className="meta-separator">·</span> 本地安全模式</div>
        <button className="icon-button theme-toggle" aria-label="切换主题" title="切换主题" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      </header>

      <main className="workspace">
        <aside className="sidebar">
          <div className="sidebar-heading"><div><div className="eyebrow">VOICE LIBRARY</div><h1>选择音色</h1></div><button className="small-icon-button" title="刷新音色" aria-label="刷新音色"><RotateCcw size={15} /></button></div>
          <div className="voice-list">
            {VOICES.map((voice) => (
              <div className={`voice-row ${selectedVoice.id === voice.id && mode === 'preset' ? 'selected' : ''}`} key={voice.id} onClick={() => { setSelectedVoice(voice); setMode('preset'); }}>
                <div className="voice-avatar" style={{ '--voice-color': voice.color } as React.CSSProperties}>{voice.name.slice(0, 1)}</div>
                <div className="voice-copy"><div className="voice-name">{voice.name}<span className="voice-tag">{voice.label}</span></div><div className="voice-tone">{voice.tone}</div></div>
                <button className={`play-voice ${previewing === voice.id ? 'loading' : ''}`} onClick={(event) => { event.stopPropagation(); void synthesize(PREVIEW_TEXT, voice); }} aria-label={`试听 ${voice.name}`} title={`试听 ${voice.name}`}>
                  {previewing === voice.id ? <Loader2 size={15} className="spin" /> : <Headphones size={15} />}
                </button>
              </div>
            ))}
          </div>
          <button className={`design-voice ${mode === 'design' ? 'selected' : ''}`} onClick={() => setMode('design')}>
            <div className="design-icon"><WandSparkles size={17} /></div><div><div>设计一个音色</div><span>用文字描述想要的声音</span></div><Plus size={16} />
          </button>
          <div className="sidebar-note"><Volume2 size={15} /><span>点击耳机图标试听<br />每个音色的声音质感</span></div>
        </aside>

        <section className="editor-pane">
          <div className="editor-header"><div><div className="eyebrow">TEXT TO SPEECH</div><h2>把文字变成声音</h2></div><div className="model-chip"><span className="chip-dot" /> {mode === 'design' ? 'mimo-v2.5-tts-voicedesign' : 'mimo-v2.5-tts'}</div></div>
          <div className="selected-voice-strip"><div className="strip-label">当前音色</div><div className="strip-voice"><div className="mini-avatar" style={{ '--voice-color': selectedVoice.color } as React.CSSProperties}>{mode === 'design' ? '✦' : selectedVoice.name.slice(0, 1)}</div><strong>{activeVoiceLabel}</strong></div><button className="text-action" onClick={() => setMode(mode === 'preset' ? 'design' : 'preset')}>{mode === 'preset' ? '设计音色' : '返回音色库'} <WandSparkles size={14} /></button></div>
          {mode === 'design' && <div className="design-prompt"><label htmlFor="design-prompt">描述声音</label><input id="design-prompt" value={designPrompt} onChange={(event) => setDesignPrompt(event.target.value)} placeholder="例如：温柔、低沉、有磁性的男声" /></div>}
          <div className="editor-card"><textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="在这里输入文字…" aria-label="待合成文本" /><div className="editor-footer"><span>{footerText}</span><span>WAV · 高质量音频</span></div></div>
          {error && <div className="error-banner" role="alert">{error}</div>}
          <div className="editor-actions"><button className="ghost-button" onClick={() => setText('')}><RotateCcw size={15} /> 清空</button><button className="primary-button" disabled={!canSynthesize} onClick={() => void synthesize()}>{isSynthesizing ? <><Loader2 size={17} className="spin" /> 生成中…</> : <><Send size={16} /> 开始合成</>}</button></div>
          <div className={`status-line ${statusTone}`}><span className="status-pulse" /> {status}</div>
        </section>

        <section className="output-pane">
          <div className="output-heading"><div><div className="eyebrow">OUTPUT</div><h2>音频结果</h2></div><button className="icon-button" aria-label="导出 WAV" title="导出 WAV" disabled={!audioUrl} onClick={() => void saveAudio()}><Download size={18} /></button></div>
          <div className={`result-stage ${audioUrl ? 'has-audio' : ''}`}>
            {audioUrl ? <><div className="result-icon"><Volume2 size={28} /></div><div className="result-title">你的声音已经准备好了</div><div className="result-subtitle">{savedPath || audioName}</div><audio ref={(node) => { audioRef.current = node; }} src={audioUrl} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)} onTimeUpdate={(event) => setProgress(event.currentTarget.currentTime)} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onEnded={() => setIsPlaying(false)} /><button className="main-play" onClick={togglePlayback} aria-label={isPlaying ? '暂停播放' : '播放音频'}>{isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}</button><div className="timeline"><span>{formatDuration(progress)}</span><div className="track"><div className="track-fill" style={{ width: `${percent}%` }} /></div><span>{formatDuration(duration)}</span></div><button className="export-button" onClick={() => void saveAudio()}><Download size={15} /> 选择保存位置</button></> : <><div className="empty-wave"><span /><span /><span /><span /><span /><span /><span /></div><div className="empty-title">还没有音频</div><div className="empty-copy">合成后，音频会出现在这里<br />你可以先试听，再选择本地保存位置</div></>}
          </div>
          <div className="output-tip"><div className="tip-marker" /><div><strong>试听很重要</strong><p>先用耳机试听细节，再决定是否导出。每一次合成都由 MiMo API 实时生成。</p></div></div>
        </section>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
