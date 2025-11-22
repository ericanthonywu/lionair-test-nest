import * as fs from 'fs';
import * as path from 'path';

// set json to memcache to avoid re-parsing
const jsonCache = new Map<string, any>();

export function loadMockJson(fileName: string): any {
  const cached = jsonCache.get(fileName);
  if (cached) return cached;
  const candidates = [
    path.join(__dirname, '..', 'mock', fileName), // dist
    path.join(__dirname, '..', '..', 'mock', fileName),
    path.join(process.cwd(), 'dist', 'src', 'mock', fileName),
    path.join(process.cwd(), 'src', 'mock', fileName), // ts-node
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, 'utf-8');
        const parsed = JSON.parse(content);
        jsonCache.set(fileName, parsed);
        return parsed;
      }
    } catch {
      console.warn(`Failed to load mock JSON: ${p}`);
    }
  }
  throw new Error(`Mock JSON not found: ${fileName}`);
}
