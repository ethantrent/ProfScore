/**
 * ProfScore API — University Config (loaded from shared JSON)
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

interface UniversityConfig {
  id: string;
  name: string;
  rmpSchoolName: string;
  domains: string[];
  injector: string;
  selectors: Record<string, string>;
  nameFormat: string;
}

let _universities: UniversityConfig[] = [];

try {
  const configPath = resolve(__dirname, '../../src/config/universities.json');
  const raw = readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw);
  _universities = parsed.universities || [];
  console.log(`[ProfScore API] Loaded ${_universities.length} university configs`);
} catch (error) {
  console.error('[ProfScore API] Failed to load universities.json:', error);
}

export const universities = _universities;

export function findUniversityByDomain(hostname: string): UniversityConfig | null {
  for (const uni of _universities) {
    for (const domain of uni.domains) {
      if (hostname === domain || hostname.endsWith('.' + domain)) {
        return uni;
      }
    }
  }
  return null;
}
