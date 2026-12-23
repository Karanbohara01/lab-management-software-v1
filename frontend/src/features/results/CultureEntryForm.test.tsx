import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CultureEntryForm } from './CultureEntryForm';
import { resultsApi } from './api';
import { antibioticsApi } from '@/features/microbiology/api';
import type { ResultDetail } from './types';

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('@/hooks/useUnsavedChanges', () => ({
  useUnsavedChanges: () => ({ dialog: null }),
}));

const SAMPLE_RESULT = {
  id: 42,
  orderId: 9,
  orderNumber: 'ORD000092',
  sampleId: 11,
  accessionNumber: 'S000118',
  patientId: 3,
  patientMrn: 'P000091',
  patientName: 'Mrs. Man Kumari Rana',
  patientGender: 'FEMALE',
  patientAgeYears: 76,
  testId: 10,
  testCode: 'URC',
  testName: 'Urine Culture & Sensitivity',
  departmentId: 4,
  departmentName: 'Microbiology',
  resultMode: 'CULTURE',
  status: 'PENDING',
  priority: 'ROUTINE',
  dueAt: null,
  overdue: false,
  autoVerified: false,
  hasAbnormal: false,
  hasCritical: false,
  criticalAckRequired: false,
  complete: false,
  missingParameters: [],
  comment: null,
  culture: null,
  values: [],
  history: [],
  criticalCallbacks: [],
} as unknown as ResultDetail;

describe('CultureEntryForm', () => {
  beforeEach(() => {
    vi.spyOn(antibioticsApi, 'list').mockResolvedValue([
      { id: 1, code: 'CST', name: 'Colistin', drugClass: 'Polymyxin', active: true },
      { id: 2, code: 'IPM', name: 'Imipenem', drugClass: 'Carbapenem', active: true },
      { id: 3, code: 'MEM', name: 'Meropenem', drugClass: 'Carbapenem', active: true },
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('always provides a Result text box and saves written resultText + Quick S/R/I antibiotics', async () => {
    const saveSpy = vi.spyOn(resultsApi, 'saveCulture').mockResolvedValue(SAMPLE_RESULT);
    const onSaved = vi.fn();

    render(
      <MemoryRouter>
        <CultureEntryForm result={SAMPLE_RESULT} editable onSaved={onSaved} />
      </MemoryRouter>,
    );

    // Result input is immediately visible even on default No growth
    const resultInput = screen.getByLabelText('Result');
    expect(resultInput).toBeInTheDocument();

    // Switch to Significant growth -> auto-opens Isolate 1 + Quick S/R/I table
    fireEvent.click(screen.getByRole('button', { name: 'Significant growth' }));
    fireEvent.change(resultInput, {
      target: { value: 'Escherichia coli isolated in high count (>10^5 CFU/ml)' },
    });

    // Add Sensitive, Resistant, and Intermediate antibiotics via quick columns
    const sensInput = screen.getByLabelText('Sensitive Antibiotics');
    fireEvent.change(sensInput, { target: { value: 'Colistin' } });
    fireEvent.keyDown(sensInput, { key: 'Enter' });

    fireEvent.change(sensInput, { target: { value: 'Polymyxin-B' } });
    fireEvent.keyDown(sensInput, { key: 'Enter' });

    const resInput = screen.getByLabelText('Resistant Antibiotics');
    fireEvent.change(resInput, { target: { value: 'Imipenem' } });
    fireEvent.keyDown(resInput, { key: 'Enter' });

    const intInput = screen.getByLabelText('Intermediate Antibiotics');
    fireEvent.change(intInput, { target: { value: 'Meropenem' } });
    fireEvent.keyDown(intInput, { key: 'Enter' });

    fireEvent.click(screen.getByRole('button', { name: 'Save culture result' }));

    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1));
    expect(saveSpy).toHaveBeenCalledWith(
      42,
      expect.objectContaining({
        growth: 'GROWTH',
        resultText: 'Escherichia coli isolated in high count (>10^5 CFU/ml)',
        isolates: [
          expect.objectContaining({
            susceptibilities: expect.arrayContaining([
              expect.objectContaining({ antibioticName: 'Colistin', interpretation: 'S' }),
              expect.objectContaining({ antibioticName: 'Polymyxin-B', interpretation: 'S' }),
              expect.objectContaining({ antibioticName: 'Imipenem', interpretation: 'R' }),
              expect.objectContaining({ antibioticName: 'Meropenem', interpretation: 'I' }),
            ]),
          }),
        ],
      }),
    );
    expect(onSaved).toHaveBeenCalled();
  });

  it('renders the written Result and 3-column Sensitive/Resistant/Intermediate table in read-only view', () => {
    const entered: ResultDetail = {
      ...SAMPLE_RESULT,
      status: 'APPROVED',
      culture: {
        growth: 'GROWTH',
        growthDescription: 'Significant growth — see isolate(s) below',
        resultText: 'Escherichia coli isolated in high count (>10^5 CFU/ml)',
        isolates: [
          {
            sequenceNo: 1,
            organismName: 'Escherichia coli',
            colonyCount: '>10^5 CFU/ml',
            significance: 'PATHOGEN',
            note: null,
            susceptibilities: [
              { antibioticId: 1, antibioticName: 'Colistin', interpretation: 'S', mic: null, zone: null, method: null },
              { antibioticId: 2, antibioticName: 'Imipenem', interpretation: 'R', mic: null, zone: null, method: null },
              { antibioticId: 3, antibioticName: 'Meropenem', interpretation: 'I', mic: null, zone: null, method: null },
            ],
          },
        ],
      },
    };

    render(
      <MemoryRouter>
        <CultureEntryForm result={entered} editable={false} onSaved={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Escherichia coli isolated in high count (>10^5 CFU/ml)')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Sensitive Antibiotics' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Resistant Antibiotics' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Intermediate Antibiotics' })).toBeInTheDocument();
    expect(screen.getByText('Colistin')).toBeInTheDocument();
    expect(screen.getByText('Imipenem')).toBeInTheDocument();
    expect(screen.getByText('Meropenem')).toBeInTheDocument();
  });
});
