import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('packaged renderer assets', () => {
  it('uses relative asset URLs so file:// Electron builds can load them', () => {
    const indexPath = path.resolve(process.cwd(), 'dist', 'index.html');
    const html = readFileSync(indexPath, 'utf8');
    expect(html).not.toMatch(/(?:src|href)="\/assets\//);
    expect(html).toMatch(/(?:src|href)="\.\/assets\//);
  });
});
