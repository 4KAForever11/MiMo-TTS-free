import { useRef, useState } from 'react';
import { ArrowUpRight, Info, Loader2, Volume2, X } from 'lucide-react';
import { version as previewVersion } from '../package.json';

const authorUrl = 'https://github.com/4KAForever11';
const projectUrl = authorUrl + '/MiMo-TTS-free';
const links = [
  { id: 'project', label: '项目主页', url: projectUrl, detail: 'MiMo-TTS-free' },
  { id: 'author', label: '作者主页', url: authorUrl, detail: '4KAForever11' },
  { id: 'releases', label: '版本发布', url: projectUrl + '/releases/latest', detail: 'GitHub Releases' },
] as const;

type AppInfo = Awaited<ReturnType<typeof window.mimo.getAppInfo>>;
type Operation = 'check' | 'download' | 'install';

function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function About({ onOpen }: { onOpen: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const readingInfo = useRef(false);
  const running = useRef<Operation | null>(null);
  const bridge = window.mimo;
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [version, setVersion] = useState('');
  const [downloaded, setDownloaded] = useState<AppInfo['kind'] | null>(null);
  const [progress, setProgress] = useState({ received: 0, total: 0 });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function open() {
    onOpen();
    dialog.current?.showModal();
    if (!bridge || info || readingInfo.current) return;
    readingInfo.current = true;
    setError('');
    try {
      setInfo(await bridge.getAppInfo());
    } catch (cause) {
      setError(messageFrom(cause, '无法读取应用版本，请重新打开关于窗口。'));
    } finally {
      readingInfo.current = false;
    }
  }

  async function update(next: Operation) {
    if (running.current || !info) return;
    running.current = next;
    setOperation(next);
    setError('');
    let unsubscribe: (() => void) | undefined;
    try {
      if (next === 'check') {
        setStatus('正在检查更新…');
        const result = await bridge.checkUpdate();
        setVersion(result.available ? result.version : '');
        setDownloaded(null);
        setStatus(result.available ? '发现新版本 v' + result.version : '当前已是最新版本。');
      } else if (next === 'download') {
        setProgress({ received: 0, total: 0 });
        setStatus('正在准备下载 v' + version + '…');
        unsubscribe = bridge.onUpdateProgress(setProgress);
        const result = await bridge.downloadUpdate(version);
        if (result.canceled) {
          setStatus('已取消下载，仍可下载 v' + version + '。');
        } else {
          setDownloaded(result.kind);
          setStatus(result.kind === 'portable'
            ? 'v' + version + ' 的 ZIP 已保存。请退出应用，将完整压缩包解压到新目录，再从新目录启动 MiMo TTS Studio.exe。'
            : 'v' + version + ' 的安装程序已就绪。请先保存需要的音频，继续安装将退出当前应用。');
        }
      } else {
        await bridge.installUpdate(version);
        setStatus('安装程序已启动，正在退出应用。');
      }
    } catch (cause) {
      setStatus('');
      if (next === 'install') setDownloaded(null);
      setError(messageFrom(cause, '更新失败，请重试或前往版本发布页。'));
    } finally {
      unsubscribe?.();
      running.current = null;
      setOperation(null);
    }
  }

  const busy = operation !== null;
  const visibleVersion = bridge ? info?.version : previewVersion;
  const buildLabel = !bridge ? '网页预览' : !info ? '' : !info.packaged ? '开发版' : info.kind === 'installer' ? '安装版' : '便携版';
  const percent = progress.total > 0 ? Math.min(100, Math.floor(progress.received * 100 / progress.total)) : undefined;

  return <>
    <button type="button" className="about-trigger" aria-haspopup="dialog" onClick={() => void open()}>
      <Info size={15} aria-hidden="true" />关于
    </button>
    <dialog ref={dialog} className="about-dialog" aria-labelledby="about-title">
      <div className="about-heading">
        <span className="brand-mark"><Volume2 size={22} aria-hidden="true" /></span>
        <div>
          <h2 id="about-title">关于 MiMo TTS Studio</h2>
          <p>{visibleVersion ? '当前版本 v' + visibleVersion : error ? '版本信息不可用' : '正在读取版本…'}{buildLabel && ' · ' + buildLabel}</p>
        </div>
        <button type="button" className="quiet-icon" aria-label="关闭关于" autoFocus onClick={() => dialog.current?.close()}><X size={17} /></button>
      </div>
      <p className="about-description">使用小米 MiMo 合成语音，支持内置音色、音色设计和声音复刻。</p>
      <nav className="about-links" aria-label="相关链接">
        {links.map(({ id, label, detail, url }) => {
          const content = <><strong>{label}</strong><span>{detail}</span><ArrowUpRight size={15} aria-hidden="true" /></>;
          return bridge
            ? <button type="button" key={id} onClick={() => {
              void bridge.openProjectLink(id).catch(cause => setError(messageFrom(cause, '无法打开链接。')));
            }}>{content}</button>
            : <a key={id} href={url} target="_blank" rel="noreferrer">{content}</a>;
        })}
      </nav>
      <section className="about-updates" aria-labelledby="updates-title">
        <div className="about-update-heading">
          <h3 id="updates-title">软件更新</h3>
          {bridge && <button type="button" className="about-check" disabled={!info || busy} onClick={() => void update('check')}>
            {operation === 'check' && <Loader2 size={14} className="spin" aria-hidden="true" />}检查更新
          </button>}
        </div>
        <p role="status">{operation === 'download' && progress.received > 0 ? '正在下载 v' + version + '…' : status || (!bridge ? '请在桌面应用中检查更新。' : '可在此检查 GitHub 上的最新版本。')}</p>
        {operation === 'download' && <div className="about-progress">
          <progress max={100} value={percent} aria-label="下载进度" />
          <span>{percent === undefined ? (progress.received / 1048576).toFixed(1) + ' MB' : percent + '%'}</span>
        </div>}
        {version && !downloaded && info && (info.packaged
          ? <button type="button" className="primary-button about-update-action" disabled={busy} onClick={() => void update('download')}>
            {operation === 'download' ? '正在下载…' : info.kind === 'portable' ? '下载便携版 ZIP' : '下载安装程序'}
          </button>
          : <p>开发版可通过上方的版本发布页下载。</p>)}
        {downloaded === 'installer' && <button type="button" className="primary-button about-update-action" disabled={busy} onClick={() => void update('install')}>
          {operation === 'install' ? '正在启动安装程序…' : '退出并启动安装程序'}
        </button>}
      </section>
      {error && <p className="error-banner" role="alert">{error}</p>}
    </dialog>
  </>;
}
