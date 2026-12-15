import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestFormModal } from './TestFormModal';
import { testCatalogApi } from './api';
import { parameterMasterApi } from './parameterMaster/api';
import type { TestDetail } from './types';

vi.mock('./api', () => ({
  testCatalogApi: {
    list: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
}));

vi.mock('./parameterMaster/api', () => ({
  parameterMasterApi: {
    list: vi.fn(),
  },
}));

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

const SAMPLE_TEST: TestDetail = {
  id: 42,
  code: 'LFT',
  name: 'Liver Function Test',
  type: 'ANALYTE',
  resultMode: 'PARAMETRIC',
  reportLayout: 'STANDARD',
  cutoffLegendJson: null,
  clinicalInterpretation: null,
  departmentId: 1,
  departmentName: 'Biochemistry',
  category: 'Liver',
  specimenType: 'BLOOD_SERUM',
  specimenRequirements: null,
  method: null,
  loincCode: null,
  price: 900,
  commissionCalcType: null,
  commissionRate: null,
  b2bDiscountType: null,
  b2bDiscountValue: null,
  turnaroundHours: 4,
  specimenHandling: {
    containerType: null,
    minVolumeMl: null,
    stabilityNote: null,
    fastingRequired: false,
    fastingHours: null,
    referral: false,
    referralLab: null,
  },
  autoVerifyEnabled: false,
  active: true,
  members: [],
  parameters: [
    {
      id: 1,
      code: 'BIL_T',
      name: 'Bilirubin Total',
      unit: 'mg/dL',
      dataType: 'NUMERIC',
      displayOrder: 1,
      decimalPlaces: 2,
      calculationFormula: null,
      allowedValues: null,
      absurdLow: null,
      absurdHigh: null,
      method: null,
      loincCode: null,
      groupHeading: null,
      deltaCheckPercent: null,
      calculated: false,
      referenceRanges: [],
    },
    {
      id: 2,
      code: 'SGOT',
      name: 'SGOT (AST)',
      unit: 'U/L',
      dataType: 'NUMERIC',
      displayOrder: 2,
      decimalPlaces: 0,
      calculationFormula: null,
      allowedValues: null,
      absurdLow: null,
      absurdHigh: null,
      method: null,
      loincCode: null,
      groupHeading: null,
      deltaCheckPercent: null,
      calculated: false,
      referenceRanges: [],
    },
    {
      id: 3,
      code: 'SGPT',
      name: 'SGPT (ALT)',
      unit: 'U/L',
      dataType: 'NUMERIC',
      displayOrder: 3,
      decimalPlaces: 0,
      calculationFormula: null,
      allowedValues: null,
      absurdLow: null,
      absurdHigh: null,
      method: null,
      loincCode: null,
      groupHeading: null,
      deltaCheckPercent: null,
      calculated: false,
      referenceRanges: [],
    },
  ],
};

describe('TestFormModal parameter reordering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(testCatalogApi.list).mockResolvedValue({
      content: [],
      page: 0,
      size: 500,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    });
    vi.mocked(parameterMasterApi.list).mockResolvedValue({
      content: [],
      page: 0,
      size: 500,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    });
    vi.mocked(testCatalogApi.update).mockResolvedValue(SAMPLE_TEST);
  });

  it('swaps parameters up and down and submits updated displayOrder', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <TestFormModal
        open={true}
        onClose={onClose}
        test={SAMPLE_TEST}
        departments={[{ id: 1, code: 'BIO', name: 'Biochemistry', description: null, active: true }]}
        onSaved={onSaved}
      />,
    );

    // Move parameter #3 (SGPT) up to #2, then move parameter #1 (Bilirubin Total) down to #2
    // Initial: [Bilirubin Total, SGOT, SGPT]
    // After #3 up: [Bilirubin Total, SGPT, SGOT]
    // After #1 down: [SGPT, Bilirubin Total, SGOT]
    expect(screen.getByLabelText('Move parameter 1 up')).toBeDisabled();
    expect(screen.getByLabelText('Move parameter 3 down')).toBeDisabled();

    await user.click(screen.getByLabelText('Move parameter 3 up'));
    await user.click(screen.getByLabelText('Move parameter 1 down'));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(testCatalogApi.update).toHaveBeenCalledTimes(1);
    });

    const [, payload] = vi.mocked(testCatalogApi.update).mock.calls[0]!;
    expect(payload.parameters.map((p) => ({ code: p.code, displayOrder: p.displayOrder }))).toEqual([
      { code: 'SGPT', displayOrder: 1 },
      { code: 'BIL_T', displayOrder: 2 },
      { code: 'SGOT', displayOrder: 3 },
    ]);
  });
});
