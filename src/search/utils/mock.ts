import * as fs from 'fs';
import * as path from 'path';

export function loadMockJson(fileName: string): any {
  const candidates = [
    path.join(__dirname, '..', 'mock', fileName), // when running from dist
    path.join(__dirname, '..', '..', 'mock', fileName),
    path.join(process.cwd(), 'dist', 'src', 'mock', fileName),
    path.join(process.cwd(), 'src', 'mock', fileName), // when running via ts-node
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, 'utf-8');
        return JSON.parse(content);
      }
    } catch {
      // continue
    }
  }
  throw new Error(`Mock JSON not found: ${fileName}`);
}
