import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, ChevronDown, Download, FileAudio, Headphones, KeyRound, Loader2, Moon, Pause, Play, Plus, Send, Settings2, Sun, Upload, Volume2, WandSparkles, X } from 'lucide-react';
import { DEFAULT_TEXT, formatDuration, PREVIEW_TEXT, VOICES, countCharacters, type Voice } from './mimo';
import { About } from './About';
import { Dubbing } from './Dubbing';
import { Film, Text } from 'lucide-react';
import './styles.css';

type Theme = 'light' | 'dark';
type Mode = 'preset' | 'design' | 'clone';
type ApiKeyStatus = { configured: boolean; source: string };
type SynthesisOptions = { text: string; mode: Mode; voice?: string; voiceDescription?: string; sample?: string };
type DesktopApi = typeof window.mimo & {
  getApiKeyStatus: () => Promise<ApiKeyStatus>;
  setApiKey: (key: string) => Promise<ApiKeyStatus>;
  synthesize: (request: SynthesisOptions) => Promise<{ data: string; model: string }>;
};

const MAX_SAMPLE_BYTES = 10_000_000;
const hasDesktopBridge = typeof window.mimo !== 'undefined';
const api = window.mimo as DesktopApi;
const modeItems: Array<{ id: Mode; label: string }> = [
  { id: 'preset', label: '内置音色' },
  { id: 'design', label: '音色设计' },
  { id: 'clone', label: '声音复刻' },
];

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function App() {
  const [video, setVideo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => localStorage.getItem('mimo-theme') === 'dark' ? 'dark' : 'light');
  const [mode, setMode] = useState<Mode>('preset');
  const [text, setText] = useState(DEFAULT_TEXT);
  const [selectedVoice, setSelectedVoice] = useState<Voice>(VOICES[0]);
  const [designPrompt, setDesignPrompt] = useState('温柔、清晰、自然的中文女声，语速适中');
  const [sampleData, setSampleData] = useState('');
  const [sampleName, setSampleName] = useState('');
  const [sampleBytes, setSampleBytes] = useState(0);
  const [readingSample, setReadingSample] = useState(false);
  const [keyStatus, setKeyStatus] = useState<ApiKeyStatus | null>(null);
  const [keySettingsOpen, setKeySettingsOpen] = useState(false);
  const [newApiKey, setNewApiKey] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [keyError, setKeyError] = useState('');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState('mimo-voice.wav');
  const [audioModel, setAudioModel] = useState('');
  const [status, setStatus] = useState(hasDesktopBridge ? '准备就绪' : '此预览仅展示界面，请在桌面应用中使用语音功能。');
  const [savedPath, setSavedPath] = useState('');
  const [savingAudio, setSavingAudio] = useState(false);
  const [error, setError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewRequestRef = useRef(0);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('mimo-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!hasDesktopBridge) {
      setKeyStatus({ configured: false, source: '' });
      return;
    }
    let active = true;
    api.getApiKeyStatus().then((result) => {
      if (active) setKeyStatus(result);
    }).catch(() => {
      if (active) setKeyStatus({ configured: false, source: '' });
    });
    return () => { active = false; };
  }, []);

  const canSynthesize = hasDesktopBridge && text.trim().length > 0 && !isSynthesizing && !readingSample
    && (mode !== 'design' || designPrompt.trim().length > 0)
    && (mode !== 'clone' || sampleData.length > 0);
  const statusTone = error ? 'error' : savedPath || status === '合成完成' ? 'success' : 'neutral';
  const footerText = useMemo(() => countCharacters(text).toLocaleString('zh-CN') + ' 字符', [text]);
  const percent = duration ? Math.min(100, (progress / duration) * 100) : 0;
  const sourceText = keyStatus?.configured ? (/env|environment/i.test(keyStatus.source) ? '来自环境配置' : /user|local|saved|setting/i.test(keyStatus.source) ? '已保存到本机' : keyStatus.source || '已配置') : '尚未配置 API Key';
  const keyErrorActionable = /401|403|invalid.{0,12}key|api.{0,8}key|unauthorized|无效.{0,8}(?:密钥|key)/i.test(error);

  async function synthesize(nextText = text, previewVoice?: Voice) {
    if (!hasDesktopBridge) return;
    if (!nextText.trim()) return;
    setError('');
    const previewRequest = previewVoice ? ++previewRequestRef.current : 0;
    if (previewVoice) {
      previewAudioRef.current?.pause();
      setPreviewing(previewVoice.id);
      setStatus('正在试听 ' + previewVoice.name);
    } else {
      previewRequestRef.current += 1;
      previewAudioRef.current?.pause();
      setPreviewing(null);
      setIsSynthesizing(true);
      setStatus('正在生成 WAV 音频');
    }
    try {
      const request: SynthesisOptions = {
        text: nextText,
        mode: previewVoice ? 'preset' : mode,
        voice: previewVoice?.id || (mode === 'preset' ? selectedVoice.id : undefined),
        voiceDescription: mode === 'design' ? designPrompt.trim() : undefined,
        sample: !previewVoice && mode === 'clone' ? sampleData : undefined,
      };
      const result = await api.synthesize(request);
      if (previewVoice) {
        if (previewRequest !== previewRequestRef.current) return;
        const preview = new Audio(result.data);
        previewAudioRef.current = preview;
        preview.onended = () => { if (previewRequest === previewRequestRef.current) { setPreviewing(null); setStatus('试听完成'); } };
        preview.onerror = () => {
          if (previewRequest !== previewRequestRef.current) return;
          setPreviewing(null);
          setError('试听音频播放失败。');
          setStatus('等待操作');
        };
        await preview.play();
      } else {
        audioRef.current?.pause();
        setAudioUrl(result.data);
        setAudioName('mimo-' + new Date().toISOString().slice(0, 10) + '.wav');
        setAudioModel(result.model);
        setProgress(0);
        setDuration(0);
        setIsPlaying(false);
        setSavedPath('');
        setStatus('合成完成');
      }
    } catch (cause) {
      if (previewVoice && previewRequest !== previewRequestRef.current) return;
      const message = cause instanceof Error ? cause.message : '请求失败，请稍后重试。';
      setError(message);
      setStatus('等待操作');
      if (previewVoice && previewRequest === previewRequestRef.current) setPreviewing(null);
    } finally {
      if (!previewVoice) setIsSynthesizing(false);
    }
  }

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => setError('音频播放失败，请重新合成后再试。'));
    else audio.pause();
  }

  async function saveAudio() {
    if (!hasDesktopBridge || !audioUrl || savingAudio) return;
    setSavingAudio(true);
    try {
      const result = await window.mimo.saveAudio({ data: audioUrl, filename: audioName });
      if (!result.canceled && result.filePath) {
        setSavedPath(result.filePath);
        setStatus('已保存到本地');
        setError('');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存音频失败，请重试。');
    } finally {
      setSavingAudio(false);
    }
  }

  function readSample(file?: File) {
    setError('');
    setSampleData('');
    setSampleName('');
    setSampleBytes(0);
    if (!file) return;
    if (file.size === 0) { setError('样本文件为空，请重新选择。'); return; }
    const extension = file.name.split('.').pop()?.toLowerCase();
    const mimeType = file.type === 'audio/mpeg' || extension === 'mp3' ? 'audio/mpeg'
      : ['audio/wav', 'audio/wave', 'audio/x-wav'].includes(file.type) || extension === 'wav' ? 'audio/wav' : '';
    if (!mimeType) {
      setError('请选择 WAV 或 MP3 音频文件。');
      return;
    }
    const estimatedSize = 4 * Math.ceil(file.size / 3);
    if (estimatedSize > MAX_SAMPLE_BYTES) {
      setError('音频编码后需小于 10,000,000 字节。请选择更小的 WAV 或 MP3 文件。');
      return;
    }
    setReadingSample(true);
    const reader = new FileReader();
    reader.onload = () => {
      const data = typeof reader.result === 'string' ? reader.result : '';
      const dataPrefix = 'data:' + mimeType + ';base64,';
      const encodedSize = data.startsWith(dataPrefix) ? data.slice(dataPrefix.length).length : MAX_SAMPLE_BYTES + 1;
      if (!data.startsWith(dataPrefix) || encodedSize > MAX_SAMPLE_BYTES) {
        setError('音频编码后需小于 10,000,000 字节。请选择更小的 WAV 或 MP3 文件。');
      } else {
        setSampleData(data);
        setSampleName(file.name);
      setSampleBytes(encodedSize);
      }
      setReadingSample(false);
    };
    reader.onerror = () => {
      setError('无法读取这个音频文件，请重新选择。');
      setReadingSample(false);
    };
    reader.readAsDataURL(new Blob([file], { type: mimeType }));
  }

  async function saveApiKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasDesktopBridge) {
      setKeyError('请在 MiMo TTS 桌面应用中设置 API Key。');
      return;
    }
    if (!newApiKey.trim() || savingKey) return;
    setSavingKey(true);
    setKeyError('');
    try {
      const result = await api.setApiKey(newApiKey.trim());
      setKeyStatus(result);
      setNewApiKey('');
      setKeySettingsOpen(false);
      setError('');
      setStatus('API Key 已更新');
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : '保存 API Key 失败，请重试。');
    } finally {
      setSavingKey(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand-lockup" href="#workspace" aria-label="MiMo TTS Studio 首页">
          <span className="brand-mark"><Volume2 size={17} strokeWidth={2.25} /></span>
          <span className="brand-name">MiMo <span>TTS Studio</span></span>
        </a>
        <nav className="mode-nav" aria-label="音色模式">
          {modeItems.map((item) => (
            <button key={item.id} disabled={busy} className={'mode-tab ' + (mode === item.id ? 'active' : '')} aria-pressed={mode === item.id} onClick={() => { setMode(item.id); setError(''); }}>
              {item.id === 'design' ? <WandSparkles size={15} /> : item.id === 'clone' ? <Plus size={15} /> : <Headphones size={15} />}{item.label}
            </button>
          ))}
        </nav>
        <div className="topbar-actions">
          <div className="key-settings-wrap">
            <button className={'key-settings-button ' + (keyStatus?.configured ? 'configured' : 'unconfigured')} onClick={() => { setKeySettingsOpen(!keySettingsOpen); setKeyError(''); }} aria-expanded={keySettingsOpen} aria-haspopup="dialog">
              <span className="key-indicator" />
              <span className="key-button-copy"><strong>{keyStatus?.configured ? 'API Key 已配置' : '配置 API Key'}</strong><small>{keyStatus === null ? '读取状态中' : sourceText}</small></span><ChevronDown size={15} />
            </button>
            {keySettingsOpen && <div className="key-popover" role="dialog" aria-labelledby="key-title">
              <div className="popover-heading"><div><h2 id="key-title">MiMo API 设置</h2><p>{keyStatus?.configured ? sourceText : '添加 API Key 以开始语音生成'}</p></div><button className="quiet-icon" aria-label="关闭设置" onClick={() => setKeySettingsOpen(false)}><X size={16} /></button></div>
              {hasDesktopBridge ? <form onSubmit={(event) => void saveApiKey(event)}>
                <label htmlFor="new-api-key">新的 API Key</label>
                <input id="new-api-key" type="password" autoComplete="new-password" value={newApiKey} onChange={(event) => setNewApiKey(event.target.value)} placeholder="输入新的 API Key" required />
                {keyError && <p className="key-error" role="alert">{keyError}</p>}
                <p className="key-note"><KeyRound size={13} /> 密钥通过应用的安全设置保存。</p>
                <button type="submit" className="save-key-button" disabled={!newApiKey.trim() || savingKey}>{savingKey ? <Loader2 size={15} className="spin" /> : <Check size={15} />}{savingKey ? '正在保存…' : '保存密钥'}</button>
              </form> : <p className="desktop-only-note">请在 MiMo TTS 桌面应用中设置 API Key，并使用语音功能。</p>}
            </div>}
          </div>
          <span className="topbar-divider" />
          <About onOpen={() => setKeySettingsOpen(false)} />
          <button className="theme-toggle" aria-label={theme === 'light' ? '切换到深色主题' : '切换到浅色主题'} title="切换主题" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          </button>
        </div>
      </header>

      <main className="workspace" id="workspace">
        <section className="composer" aria-labelledby="workspace-title">
          <div className="page-heading">
            <div className="dub-tabs" id="workspace-title" role="group" aria-label="创作模式">
              <button disabled={busy} aria-pressed={!video} onClick={() => setVideo(false)}><Text size={16}/>文字转语音</button>
              <button disabled={isSynthesizing || readingSample} aria-pressed={video} onClick={() => { audioRef.current?.pause(); setVideo(true); }}><Film size={16}/>视频配音</button>
            </div>
          </div>
          <div inert={busy}>

          {mode === 'preset' && <section className="voice-section" aria-label="选择内置音色">
            <div className="section-heading"><h2>选择音色</h2><span>{VOICES.length} 种声音</span></div>
            <div className="voice-grid">
              {VOICES.map((voice) => (
                <div className={'voice-option ' + (selectedVoice.id === voice.id ? 'selected' : '')} key={voice.id}>
                  <button className="voice-select" onClick={() => setSelectedVoice(voice)} aria-pressed={selectedVoice.id === voice.id}>
                    <span className="voice-initial" style={{ '--voice-color': voice.color } as React.CSSProperties}>{voice.name.slice(0, 1)}</span>
                    <span className="voice-copy"><strong>{voice.name}</strong><small>{voice.label}</small></span>
                    {selectedVoice.id === voice.id && <Check size={14} className="voice-check" />}
                  </button>
                  <button className="voice-preview" disabled={isSynthesizing} onClick={() => void synthesize(PREVIEW_TEXT, voice)} aria-label={'试听 ' + voice.name} title={'试听 ' + voice.name}>
                    {previewing === voice.id ? <Loader2 size={15} className="spin" /> : <Play size={14} />}
                  </button>
                </div>
              ))}
            </div>
          </section>}

          {mode === 'design' && <section className="mode-settings" aria-labelledby="design-title">
            <div className="section-heading"><h2 id="design-title">描述想要的声音</h2><WandSparkles size={16} /></div>
            <label className="field-label" htmlFor="design-prompt">声音描述</label>
            <textarea className="description-input" id="design-prompt" value={designPrompt} onChange={(event) => setDesignPrompt(event.target.value)} placeholder="例如：温柔、低沉、有磁性的男声，语速舒缓" rows={2} />
          </section>}

          {mode === 'clone' && <section className="mode-settings clone-settings" aria-labelledby="clone-title">
            <div className="section-heading"><h2 id="clone-title">添加参考音频</h2><FileAudio size={16} /></div>
            <input ref={uploadRef} className="visually-hidden" type="file" accept="audio/wav,audio/wave,audio/x-wav,audio/mpeg,.wav,.mp3" onChange={(event) => { readSample(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} aria-describedby="sample-limits" />
            <button className={'upload-area ' + (sampleData ? 'has-sample' : '')} onClick={() => uploadRef.current?.click()} disabled={readingSample}>
              {readingSample ? <Loader2 size={19} className="spin" /> : sampleData ? <FileAudio size={19} /> : <Upload size={19} />}
              <span><strong>{readingSample ? '正在读取音频…' : sampleName || '选择 WAV 或 MP3 音频'}</strong><small>{sampleData ? '已准备 · 编码 ' + formatBytes(sampleBytes) : '选择清晰的人声参考片段'}</small></span>
              <span className="upload-action">{sampleData ? '更换' : '浏览文件'}</span>
            </button>
            <p className="sample-limits" id="sample-limits">编码后上限 10,000,000 字节，支持 WAV / MP3。提交复刻时，参考音频会发送给小米 MiMo API。</p>
          </section>}

          </div>
          <div hidden={!video}>
            <Dubbing busy={busy} setBusy={setBusy} ready={hasDesktopBridge && !readingSample && !previewing &&
              (mode === 'preset' || (mode === 'design' ? !!designPrompt.trim() : !!sampleData))}
              voice={{mode, voice: mode === 'preset' ? selectedVoice.id : undefined,
                voiceDescription: mode === 'design' ? designPrompt : undefined, sample: mode === 'clone' ? sampleData : undefined}} />
          </div>
          <section hidden={video} className="text-section" aria-labelledby="text-title">
            <div className="section-heading"><h2 id="text-title">合成文本</h2><span>{footerText}</span></div>
            <div className="editor-card">
              <textarea className="text-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="在这里输入文字…" aria-label="待合成文本" />
              <div className="editor-footer"><span>输出格式 WAV</span><button className="clear-text" disabled={!text} onClick={() => setText('')}>清空文字</button></div>
            </div>
          </section>

          {error && <div className="error-banner" role="alert"><span>{error}</span>{keyErrorActionable && <button onClick={() => { setKeySettingsOpen(true); setKeyError(''); }}>检查 API Key <Settings2 size={14} /></button>}</div>}
          {!video && <div className="composer-actions">
            <div className={'status-line ' + statusTone}><span className="status-dot" />{status}</div>
            <button className="primary-button" disabled={!canSynthesize} onClick={() => void synthesize()}>{isSynthesizing ? <><Loader2 size={16} className="spin" /> 正在合成</> : <><Send size={16} /> 生成语音</>}</button>
          </div>}
        </section>

        <aside id="dub-output" hidden={!video} className="output-pane" />
        <aside hidden={video} className="output-pane" aria-labelledby="output-title">
          <div className="output-heading"><div><h2 id="output-title">音频预览</h2><p>试听结果并保存 WAV 文件</p></div><Volume2 size={17} /></div>
          <div className={'result-stage ' + (audioUrl ? 'has-audio' : '')}>
            {audioUrl ? <>
              <div className="result-status"><span className="result-status-dot" />生成完成</div>
              <div className="result-title">{audioName}</div>
              <p className="result-subtitle">{audioModel}</p>
              <audio ref={(node) => { audioRef.current = node; }} src={audioUrl} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)} onTimeUpdate={(event) => setProgress(event.currentTarget.currentTime)} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onEnded={() => setIsPlaying(false)} />
              <button className="main-play" onClick={togglePlayback} aria-label={isPlaying ? '暂停播放' : '播放音频'}>{isPlaying ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}</button>
              <div className="timeline"><span>{formatDuration(progress)}</span><div className="track"><div className="track-fill" style={{ width: percent + '%' }} /></div><span>{formatDuration(duration)}</span></div>
              {savedPath && <p className="saved-path"><Check size={13} />已保存至 {savedPath}</p>}
              <button className="export-button" disabled={savingAudio} onClick={() => void saveAudio()}>{savingAudio ? <Loader2 size={15} className="spin" /> : <Download size={15} />}{savingAudio ? '正在保存…' : savedPath ? '另存 WAV 文件' : '保存 WAV 文件'}</button>
            </> : <>
              <div className="empty-wave" aria-hidden="true"><span /><span /><span /><span /><span /><span /><span /><span /><span /></div>
              <div className="empty-title">等待生成音频</div>
              <p className="empty-copy">写好文本后生成语音，<br />这里会显示试听和保存选项。</p>
            </>}
          </div>
          <div className="output-footnote"><span>WAV</span><p>生成的音频会先在此试听，确认后再保存到本地。</p></div>
        </aside>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
