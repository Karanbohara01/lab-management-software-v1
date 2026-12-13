import { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Table2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { inventoryApi } from './api';
import type { BomImportResult } from './types';
import { useT } from '@/i18n';

/**
 * Bulk-loads reagent recipes from a spreadsheet.
 *
 * <p>Two steps on purpose. Uploading always previews first, and nothing is written until the
 * operator presses Apply. The import upserts on (test, item), so a file with a stray column or a
 * mis-typed quantity would otherwise overwrite an entire catalogue's recipes with no undo.
 */
export function ImportBomCsvModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [preview, setPreview] = useState<BomImportResult | null>(null);
  const [applied, setApplied] = useState<BomImportResult | null>(null);
  // Kept so Apply can re-send the very file that was previewed, rather than whatever is in the
  // picker by then.
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  useEffect(() => {
    if (open) {
      setPreview(null);
      setApplied(null);
      setPendingFile(null);
      setUploadPercent(0);
    }
  }, [open]);

  const upload = async (file: File, dryRun: boolean) => {
    setUploading(true);
    setUploadPercent(0);
    try {
      const r = await inventoryApi.importBom(file, dryRun, setUploadPercent);
      if (dryRun) {
        setPreview(r);
        setApplied(null);
        setPendingFile(file);
      } else {
        setApplied(r);
        onImported();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Import failed'));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const onFile = (file: File | null | undefined) => {
    if (file) void upload(file, true);
  };

  const result = applied ?? preview;
  const changes = result ? result.created.length + result.updated.length : 0;
  const canApply = !!preview && !applied && !!pendingFile && changes > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Import reagent recipes')}
      description={t('Map each test to the reagents it consumes. Uploading previews the file first — nothing is saved until you apply it.')}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => void inventoryApi.exportBom(true)}>
            <Table2 className="h-4 w-4" aria-hidden />
            {t('Download worksheet')}
          </Button>
          <Button variant="secondary" onClick={() => void inventoryApi.downloadBomTemplate()}>
            <Download className="h-4 w-4" aria-hidden />
            {t('Blank template')}
          </Button>
          {canApply ? (
            <Button
              loading={uploading}
              onClick={() => {
                if (pendingFile) void upload(pendingFile, false);
              }}
            >
              {t('Apply {count} changes', { count: changes })}
            </Button>
          ) : (
            <Button onClick={onClose}>{t('Done')}</Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.txt,.tsv"
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <div
          className="flex flex-col items-center gap-2 rounded-md border-2 border-dashed border-border px-4 py-8 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFile(e.dataTransfer.files?.[0]);
          }}
        >
          <FileSpreadsheet className="h-8 w-8 text-muted" aria-hidden />
          <p className="text-sm text-muted">{t('Drag a CSV file here, or')}</p>
          <Button variant="secondary" loading={uploading} onClick={() => fileInput.current?.click()}>
            {uploading ? t('Uploading {percent}%', { percent: uploadPercent }) : t('Choose file')}
          </Button>
          <p className="text-caption text-muted">
            {t('Columns: testCode, itemCode, quantityPerTest')}
          </p>
        </div>

        {result && (
          <div className="space-y-3">
            {!applied && (
              <Alert tone="info">
                {/* "0 rows read" beside "147 skipped" reads as a contradiction. When nothing was
                    filled in, the count of rows carrying a recipe is not the useful number. */}
                {result.rowsRead > 0
                  ? t('Preview only — {rows} rows read. Nothing has been saved yet.', {
                      rows: result.rowsRead,
                    })
                  : t('Preview only — nothing has been saved yet.')}
                {result.rowsSkipped > 0 &&
                  ' ' +
                    t('{skipped} tests were left unmapped and skipped.', {
                      skipped: result.rowsSkipped,
                    })}
              </Alert>
            )}
            <div className="grid grid-cols-4 gap-3">
              <div className="rounded-lg border border-border px-3 py-2.5">
                <dt className="text-label uppercase text-muted">{t('Created')}</dt>
                <dd className={`text-heading-4 tabular-nums ${result.created.length > 0 ? 'text-success' : 'text-muted'}`}>
                  {result.created.length}
                </dd>
              </div>
              <div className="rounded-lg border border-border px-3 py-2.5">
                <dt className="text-label uppercase text-muted">{t('Updated')}</dt>
                <dd className={`text-heading-4 tabular-nums ${result.updated.length > 0 ? 'text-warning' : 'text-muted'}`}>
                  {result.updated.length}
                </dd>
              </div>
              <div className="rounded-lg border border-border px-3 py-2.5">
                <dt className="text-label uppercase text-muted">{t('Unchanged')}</dt>
                <dd className="text-heading-4 tabular-nums text-muted">{result.unchanged.length}</dd>
              </div>
              <div className="rounded-lg border border-border px-3 py-2.5">
                <dt className="text-label uppercase text-muted">{t('Errors')}</dt>
                <dd className={`text-heading-4 tabular-nums ${result.errors.length > 0 ? 'text-danger' : 'text-muted'}`}>
                  {result.errors.length}
                </dd>
              </div>
            </div>

            {result.errors.length > 0 && (
              <div className="max-h-64 overflow-auto rounded-md border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-surface-muted text-left text-label uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2">{t('Row')}</th>
                      <th className="px-3 py-2">{t('Test')}</th>
                      <th className="px-3 py-2">{t('Reagent')}</th>
                      <th className="px-3 py-2">{t('Problem')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.errors.map((e, i) => (
                      <tr key={i} className="align-top">
                        <td className="px-3 py-2 font-mono text-caption text-muted">{e.rowNumber}</td>
                        <td className="px-3 py-2 font-mono text-xs">{e.testCode || '—'}</td>
                        <td className="px-3 py-2 font-mono text-xs">{e.itemCode || '—'}</td>
                        <td className="px-3 py-2 text-xs">{e.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {result.errors.length > 0 && !applied && changes > 0 && (
              <Alert tone="warning">
                {t('Applying will import the good rows and skip the ones listed above.')}
              </Alert>
            )}
            {applied && applied.errors.length === 0 && (
              <Alert tone="success">{t('All rows imported successfully.')}</Alert>
            )}
            {/* "Nothing to apply" has two very different causes, and saying the wrong one is
                worse than saying nothing: a file where every recipe is already configured, versus
                a worksheet nobody has filled in yet. */}
            {!applied && changes === 0 && result.errors.length === 0 && result.rowsRead === 0 && (
              <Alert tone="info">
                {t('No quantities filled in yet. Enter quantityPerTest for the tests you want stock tracked on, then upload again.')}
              </Alert>
            )}
            {!applied && changes === 0 && result.errors.length === 0 && result.rowsRead > 0 && (
              <Alert tone="info">{t('Every row already matches what is configured — nothing to apply.')}</Alert>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
