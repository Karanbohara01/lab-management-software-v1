#!/usr/bin/env node
/**
 * i18n-coverage.cjs — Nepali translation coverage report for src/features/**.
 *
 * What it does
 * ------------
 * For every top-level folder under `src/features`, this scans all `.ts`/`.tsx` files beneath it
 * for calls shaped like `t('English source text')` or `t("English source text")` (the house
 * `useT()` pattern — see src/i18n/translate.ts), collects the distinct English literals passed
 * to `t(...)`, and checks how many of them have a Nepali entry somewhere in the merged
 * dictionary: `src/i18n/ne.ts` plus every file under `src/i18n/dictionaries/`. It prints one row
 * per feature — keys used, how many are translated, the percentage, and how many are missing —
 * then a totals row.
 *
 * This is a lightweight regex scan, not a TypeScript/Babel parse: it is meant to catch obvious,
 * large gaps cheaply in CI, not to be a complete static analysis. It will under-count in a few
 * known ways (acceptable for a coverage *signal*, not a correctness gate):
 *   - only `t('...')` / `t("...")` calls are counted — not `tOpts(...)`, `tRich(...)`, or a key
 *     built from a dynamic expression (`t(item.label)`), since there is no literal to read there.
 *   - the dictionary side is parsed with a simple regex over `'key': 'value'` / `key: 'value'`
 *     lines (a bare-identifier key is allowed too, matching the `ne.ts` style), permitting one
 *     line break between the `:` and the value so the long-key/wrapped-value style used in
 *     `ne.ts` still parses. It is not a full object-literal parser.
 *
 * Usage
 * -----
 *   node scripts/i18n-coverage.cjs [--min=<percent>] [--strict]
 *
 *   --min=<percent>   Coverage percentage a feature must reach once it has at least 20 distinct
 *                      `t('...')` keys used (features with fewer keys are reported but never fail
 *                      the run on coverage alone). Default: 90.
 *   --strict           Additionally scans every file under src/features for a JSX attribute shaped
 *                      like `label="Some Capitalized English Words"` — a plain hardcoded string
 *                      where a translated label was expected (`label={t('...')}`) — and fails the
 *                      run if any turn up. Off by default because a handful of `label` attributes
 *                      legitimately hold non-English, non-UI values (icon names, test ids).
 *
 * Exit code: 0 if nothing above fails; 1 if any feature with >= 20 keys falls under --min, or
 * (with --strict) any untranslated-looking label attribute was found. Either failure also prints
 * the offending rows/lines to stderr so CI output explains itself without re-running locally.
 *
 * No npm dependencies — plain Node (`fs`, `path`) only, intentionally, so it can run before
 * `npm install` in CI and needs no lockfile entry. Intended to be wired into `package.json` as an
 * `npm run i18n:coverage` script; this file does not modify `package.json` itself.
 */
'use strict';

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  let min = 90;
  let strict = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--strict') {
      strict = true;
    } else if (arg.startsWith('--min=')) {
      min = Number(arg.slice('--min='.length));
    } else if (arg === '--min') {
      min = Number(argv[i + 1]);
      i++;
    }
  }
  if (!Number.isFinite(min)) min = 90;
  return { min, strict };
}

/** Minimal unescape for the common sequences that show up in these source files. */
function unescapeSimple(s) {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

function listFilesRecursive(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

// Matches t('...') / t("...") — the first (string-literal) argument of a call to a function
// named exactly `t`, which is what `const t = useT()` is always named per house style.
const T_CALL_RE = /\bt\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g;

// Matches one dictionary entry: a quoted-or-bare key, a colon, and a quoted string value — with
// at most one line break allowed between the colon and the value, to tolerate ne.ts's
// long-key-on-its-own-line style (`'A very long key…':\n    'नेपाली मूल्य',`).
const DICT_ENTRY_RE =
  /^[ \t]*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|([A-Za-z_$][A-Za-z0-9_$]*))[ \t]*:[ \t]*(?:\r?\n[ \t]*)?(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/gm;

// Matches a JSX `label="Capitalized English Words"` attribute — a plausible sign of a label
// that was hardcoded instead of translated via `label={t('...')}`.
const UNTRANSLATED_LABEL_RE = /\blabel\s*=\s*"([A-Z][A-Za-z0-9 ,.'’\-/&]*)"/g;

function extractTCalls(src) {
  const keys = new Set();
  let m;
  T_CALL_RE.lastIndex = 0;
  while ((m = T_CALL_RE.exec(src))) {
    const raw = m[1] !== undefined ? m[1] : m[2];
    keys.add(unescapeSimple(raw));
  }
  return keys;
}

function extractDictKeys(src) {
  const keys = new Set();
  let m;
  DICT_ENTRY_RE.lastIndex = 0;
  while ((m = DICT_ENTRY_RE.exec(src))) {
    const raw = m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3];
    keys.add(unescapeSimple(raw));
  }
  return keys;
}

function findUntranslatedLabels(src) {
  const found = [];
  let m;
  UNTRANSLATED_LABEL_RE.lastIndex = 0;
  while ((m = UNTRANSLATED_LABEL_RE.exec(src))) {
    found.push(m[1]);
  }
  return found;
}

function formatPct(pct) {
  return pct === null ? '—' : `${pct.toFixed(1)}%`;
}

function printTable(rows) {
  const headers = ['Feature', 'Keys used', 'Translated', '%', 'Missing'];
  const data = rows.map((r) => [
    r.feature,
    String(r.total),
    String(r.translated),
    formatPct(r.pct),
    String(r.missing),
  ]);
  const widths = headers.map((h, i) => Math.max(h.length, ...data.map((row) => row[i].length)));
  const printRow = (cols) =>
    console.log(
      cols
        .map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i])))
        .join('  '),
    );
  printRow(headers);
  printRow(widths.map((w) => '-'.repeat(w)));
  for (const row of data) printRow(row);
}

function main() {
  const { min, strict } = parseArgs(process.argv.slice(2));
  const root = path.resolve(__dirname, '..');
  const featuresDir = path.join(root, 'src', 'features');
  const i18nDir = path.join(root, 'src', 'i18n');

  const dictFiles = [
    path.join(i18nDir, 'ne.ts'),
    ...listFilesRecursive(path.join(i18nDir, 'dictionaries'), ['.ts']),
  ];
  const dictKeys = new Set();
  for (const f of dictFiles) {
    if (!fs.existsSync(f)) continue;
    for (const k of extractDictKeys(fs.readFileSync(f, 'utf8'))) dictKeys.add(k);
  }

  const features = fs
    .readdirSync(featuresDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  const rows = [];
  const coverageFailures = [];
  const strictViolations = [];

  for (const feature of features) {
    const dir = path.join(featuresDir, feature);
    const files = listFilesRecursive(dir, ['.ts', '.tsx']);
    const used = new Set();
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      for (const k of extractTCalls(src)) used.add(k);
      if (strict) {
        for (const label of findUntranslatedLabels(src)) {
          strictViolations.push(`${path.relative(root, f)}: label="${label}"`);
        }
      }
    }
    const total = used.size;
    let translated = 0;
    for (const k of used) if (dictKeys.has(k)) translated++;
    const missing = total - translated;
    const pct = total === 0 ? null : Math.round((translated / total) * 1000) / 10;
    rows.push({ feature, total, translated, pct, missing });
    if (total >= 20 && pct !== null && pct < min) {
      coverageFailures.push(`${feature}: ${formatPct(pct)} translated (${translated}/${total}), below --min=${min}`);
    }
  }

  const totals = rows.reduce(
    (acc, r) => ({ total: acc.total + r.total, translated: acc.translated + r.translated }),
    { total: 0, translated: 0 },
  );
  const totalsPct = totals.total === 0 ? null : Math.round((totals.translated / totals.total) * 1000) / 10;
  rows.push({
    feature: 'TOTAL',
    total: totals.total,
    translated: totals.translated,
    pct: totalsPct,
    missing: totals.total - totals.translated,
  });

  console.log(`Nepali dictionary: ${dictKeys.size} keys across ${dictFiles.filter((f) => fs.existsSync(f)).length} file(s).`);
  console.log('');
  printTable(rows);

  let failed = false;

  if (coverageFailures.length) {
    failed = true;
    console.error('');
    console.error(`Below --min=${min}% coverage (features with >= 20 keys used):`);
    for (const line of coverageFailures) console.error(`  - ${line}`);
  }

  if (strict && strictViolations.length) {
    failed = true;
    console.error('');
    console.error('Likely untranslated JSX labels (--strict):');
    for (const line of strictViolations) console.error(`  - ${line}`);
  }

  process.exit(failed ? 1 : 0);
}

main();
