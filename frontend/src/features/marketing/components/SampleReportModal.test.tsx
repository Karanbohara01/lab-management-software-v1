import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SampleReportModal } from './SampleReportModal';

describe('SampleReportModal', () => {
  afterEach(cleanup);

  it('renders nothing when closed', () => {
    render(
      <MemoryRouter>
        <SampleReportModal open={false} onClose={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('switches between CBC & Biochemistry and Urine Culture S/R/I tabs and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <SampleReportModal open onClose={onClose} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Hemoglobin \(HGB\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Urine Culture/i }));
    expect(screen.getByText(/Sensitive Antibiotics/i)).toBeInTheDocument();
    expect(screen.getByText(/Polymyxin-B/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
