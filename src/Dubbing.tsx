import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, FolderOpen, AudioLines, Square, Upload, FileText } from 'lucide-react';
import { parseScript, type Cue } from './subtitles';
import type { DubRequest } from '../electron/dubbing';

function clock(ms: number) {
  return new Date(ms).toISOString().slice(11, 23);
}

type Props = { voice: DubRequest['voice']; ready: boolean; busy: boolean; setBusy: (busy: boolean) => void };

export function Dubbing({ voice, ready, busy, setBusy }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState({ name: '', source: '' });
  const [cues, setCues] = useState<Cue[]>([]);
  const [paragraphs, setParagraphs] = useState(false);
  const [gap, setGap] = useState(300);
  const [done, setDone] = useState(0);
  const [warnings, setWarnings] = useState<Record<number, string>>({});
  const [folder, setFolder] = useState('');
  const [error, setError] = useState('');
  const [stopping, setStopping] = useState(false);
  const [reading, setReading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const output = document.getElementById('dub-output');
  const txt = /\.txt$/i.test(file.name);
  const empty = cues.findIndex(c => !c.text.trim());

  function clearResult() {
    setWarnings({});
    setFolder('');
    setDone(0);
    setError('');
  }

  function load(name: string, source: string, byParagraph: boolean) {
    const parsed = parseScript(name, source, byParagraph);
    if (dirty && !window.confirm('重新分段会替换已编辑的台词，继续吗？')) return;
    clearResult();
    setDirty(false);
    setFile({ name, source });
    setParagraphs(byParagraph);
    setCues(parsed);
  }

  async function read(selected: File) {
    setReading(true);
    try {
      if (selected.size > 5 * 1024 * 1024) throw new Error('请选择 5 MB 以内的文稿。');
      const bytes = await selected.arrayBuffer();
      let source: string;
      try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch { source = new TextDecoder('gb18030').decode(bytes); }
      load(selected.name, source, false);
    } catch (e) { setError((e as Error).message); }
    finally { setReading(false); }
  }

  async function run() {
    setBusy(true);
    setStopping(false);
    setError('');
    const unsubscribe = window.mimo.onDubProgress(({ done, folder, warning }) => {
      if (!done) clearResult();
      setDone(done);
      setFolder(folder);
      if (warning) setWarnings(old => ({ ...old, [done]: warning }));
    });
    try {
      await window.mimo.dub({ cues, gap, voice });
    } catch (e) { setError((e as Error).message); }
    finally { unsubscribe(); setBusy(false); }
  }

  return <>
    <div className="section-heading"><h2>配音文稿</h2><span>{cues.length} 段</span></div>
    <input hidden ref={input} type="file" accept=".srt,.vtt,.txt" onChange={e => {
      const selected = e.target.files?.[0];
      e.target.value = '';
      if (selected) void read(selected);
    }}/>
    <button className="upload-area" disabled={busy || reading} onClick={() => input.current?.click()}>
      {file.name ? <FileText size={19}/> : <Upload size={19}/>}
      <span><strong>{file.name || '导入字幕或文本'}</strong><small>SRT · VTT · TXT</small></span>
      <span className="upload-action">{file.name ? '更换文件' : '选择文件'}</span>
    </button>
    {!!cues.length && <div className="cue-list">
      {cues.map(({text, start, end}, i) => <label key={i}>
        <span>{done > i ? <Check size={14}/> : i + 1}</span>
        <div>
          {start !== undefined && <small>{clock(start)} → {clock(end!)}</small>}
          <textarea rows={Math.min(5, Math.ceil(text.length / 35) || 1)} disabled={busy} aria-label={`第 ${i+1} 段`} value={text}
            onChange={e => {
              clearResult();
              setDirty(true);
              setCues(cues.map((cue, n) => n === i ? {...cue, text: e.target.value} : cue));
            }}/>
          {warnings[i+1] && <small className="dub-warning">{warnings[i+1]}</small>}
        </div>
      </label>)}
    </div>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {output && createPortal(<div className="dub-panel">
      <div className="output-heading"><div><h2>配音导出</h2><p>分段 WAV + 完整音轨</p></div><AudioLines size={19}/></div>
      {txt ? <>
        <label>分段方式<select disabled={busy || reading} value={paragraphs ? 'block' : 'line'}
          onChange={e => load(file.name, file.source, e.target.value === 'block')}>
          <option value="line">每行一段</option><option value="block">按空行分段</option>
        </select></label>
        <label>段间停顿<input type="range" aria-label="段间停顿" min="0" max="5000" step="100" value={gap} disabled={busy}
          onChange={e => { clearResult(); setGap(Number(e.target.value)); }}/>{gap} ms</label>
      </> : <label>时间轴<span>按字幕起点 · 冲突时顺延</span></label>}
      <label aria-live="polite">{error ? '请检查文稿或导出设置' : empty >= 0 ? `第 ${empty+1} 段为空` : busy ? '正在配音' :
        folder ? done === cues.length ? '导出完成' : '已停止' : '等待导出'}<span>{done} / {cues.length}</span></label>
      <progress value={done} max={cues.length || 1}/>
      {!!Object.keys(warnings).length && <small className="dub-warning">{Object.keys(warnings).length} 段超时或顺延，详见文稿</small>}
      {busy ? <button className="primary-button" disabled={stopping} onClick={() => {
        setStopping(true); void window.mimo.stopDub();
      }}><Square size={14}/>{stopping ? '当前段完成后停止' : '停止配音'}</button> :
        <button className="primary-button" disabled={!ready || reading || !cues.length || empty >= 0} onClick={() => void run()}>
          <AudioLines size={16}/>选择目录并生成</button>}
      {folder && <button className="export-button" title={folder} onClick={() => void window.mimo.openDub().catch(e => setError(e.message))}>
        <FolderOpen size={16}/>打开输出目录</button>}
    </div>, output)}
  </>;
}
