import { describe, expect, it } from 'vitest';
import { compressClinicalImage } from './compressImage';

describe('compressClinicalImage', () => {
  it('returns non-image files unchanged', async () => {
    const pdf = new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' });
    const out = await compressClinicalImage(pdf);
    expect(out).toBe(pdf);
  });

  it('returns small images under 250 KB unchanged without re-encoding', async () => {
    const bytes = new Uint8Array(1024);
    const smallImg = new File([bytes], 'lesion.jpg', { type: 'image/jpeg' });
    const out = await compressClinicalImage(smallImg);
    expect(out).toBe(smallImg);
  });
});
