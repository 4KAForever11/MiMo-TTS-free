import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { repairDesktopIcons, shortcutIconName } from '../electron/desktop-icons';

it('migrates default icons only on links targeting this copy, including renamed shortcuts', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'mimo-desktop-'));
  const target = 'C:\\Apps\\MiMo TTS Studio.exe';
  const icon = path.join(dir, shortcutIconName);
  const links = new Map([
    ['重命名.lnk', { target, icon: '', iconIndex: 0 }],
    ['explicit.LNK', { target, icon: target.toUpperCase(), iconIndex: 0 }],
    ['other.lnk', { target: 'D:\\Other\\MiMo TTS Studio.exe', icon: '', iconIndex: 0 }],
    ['personal.lnk', { target, icon: 'C:\\personal.ico', iconIndex: 0 }],
    ['other-frame.lnk', { target, icon: target, iconIndex: 1 }],
    ['migrated.lnk', { target, icon, iconIndex: 0 }],
  ]);
  try {
    await Promise.all([...links.keys(), shortcutIconName, 'broken.lnk'].map(name => writeFile(path.join(dir, name), '')));
    const shell = {
      readShortcutLink(file: string) {
        const link = links.get(path.basename(file));
        if (!link) throw new Error('unreadable');
        return link;
      },
      writeShortcutLink: vi.fn((file: string, _operation: string, options: {target: string; icon?: string; iconIndex?: number}) => {
        Object.assign(links.get(path.basename(file))!, options);
        return true;
      }),
    };
    await repairDesktopIcons(dir, target, icon, shell);
    await repairDesktopIcons(dir, target, icon, shell);
    expect(shell.writeShortcutLink.mock.calls.map(([file]) => path.basename(file)).sort())
      .toEqual(['explicit.LNK', '重命名.lnk'].sort());
    for (const [,operation,options] of shell.writeShortcutLink.mock.calls) {
      expect(operation).toBe('update');
      expect(options).toEqual({ target, icon, iconIndex: 0 });
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
