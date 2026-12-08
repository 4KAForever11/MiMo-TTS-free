import { readdir, access } from 'node:fs/promises';
import path from 'node:path';
import type { ShortcutDetails } from 'electron';

export const shortcutIconName = 'mimo-studio-1.ico';

export async function repairDesktopIcons(
  desktop: string, executable: string, icon: string,
  shell: {
    readShortcutLink(file: string): ShortcutDetails;
    writeShortcutLink(file: string, operation: 'update', details: ShortcutDetails): boolean;
  },
) {
  await access(icon);
  const normalize = (value: string) => path.win32.normalize(value).toLowerCase();
  const target = normalize(executable);
  for (const entry of await readdir(desktop, { withFileTypes: true })) {
    if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.lnk') continue;
    const file = path.join(desktop, entry.name);
    try {
      const link = shell.readShortcutLink(file);
      if (!link.target || normalize(link.target) !== target) continue;
      if (link.icon && (normalize(link.icon) !== target || link.iconIndex !== 0)) continue;
      shell.writeShortcutLink(file, 'update', { target: link.target, icon, iconIndex: 0 });
    } catch {
      // 桌面同步期间快捷方式可能被移动，继续处理其余文件。
      continue;
    }
  }
}
