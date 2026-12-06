import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { neDictionary } from '@/i18n/neDictionary';

/**
 * Guards the Nepali dictionary against drifting away from the dashboard and pathology screens: every
 * English key a component shows must have a Nepali entry, or a Nepali desk sees English on its
 * home page. The keys are read straight out of the source files, so a new label fails here until
 * `dictionaries/dashboard.ts` (or `pathology.ts`) learns it.
 */
const here = dirname(fileURLToPath(import.meta.url));
const features = join(here, '..');
const roots = [here, join(features, 'pathology')];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

// A single- or double-quoted literal; group 1 is the quote, group 2 the text (escapes kept).
const LITERAL = String.raw`(['"])((?:\.|(?!\1).)*?)\1`;
/** `t('…')` and `tRich('…')` calls. */
const CALL = new RegExp(String.raw`\bt(?:Rich)?\(\s*` + LITERAL, 'g');
/**
 * Props the dashboard primitives translate themselves — SectionHeader/QueueShell `title`,
 * `description` and `emptyMessage`, StatTile and WorkflowPipeline `label`, DashboardHeader
 * `subtitle` and `primaryAction.label`, HospitalCareFlow `hint` — so a raw English literal there
 * is a dictionary key too.
 */
const PROP = new RegExp(String.raw`\b(?:title|description|subtitle|emptyMessage|label|hint)(?:=|:\s*)` + LITERAL, 'g');

function keysIn(source: string): string[] {
  const keys = new Set<string>();
  for (const pattern of [CALL, PROP]) {
    for (const match of source.matchAll(pattern)) {
      const key = (match[2] ?? '').replace(/\\(['"])/g, '$1');
      if (/[A-Za-z]/.test(key)) keys.add(key);
    }
  }
  return [...keys];
}

describe('dashboard and pathology screens have Nepali for every key they show', () => {
  for (const root of roots) {
    for (const file of sourceFiles(root)) {
      it(relative(features, file).split('\\').join('/'), () => {
        const missing = keysIn(readFileSync(file, 'utf8')).filter((key) => !(key in neDictionary));
        expect(missing).toEqual([]);
      });
    }
  }
});
