import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { Branding } from '@/features/settings/api';
import { PrintLetterhead } from './PrintLetterhead';

// The letterhead falls back to the signed-in clinic's store, which needs the Redux session.
// These tests hand it branding directly, so the store is stubbed as "still loading".
vi.mock('@/hooks/useBranding', () => ({
  useBranding: () => ({ status: 'loading', branding: null }),
}));

const clinic: Branding = {
  name: 'Himal Diagnostic Centre',
  logoDataUri: null,
  addressLine: 'Lazimpat',
  city: 'Kathmandu',
  phone: '01-4411223',
  email: null,
  panNumber: '301234567',
  accreditationNumber: null,
  reportFooter: null,
  printReportLetterhead: true,
  printInvoiceLetterhead: true,
};

describe('PrintLetterhead', () => {
  it('prints the PAN when the clinic has one', () => {
    const { getByText } = render(<PrintLetterhead branding={clinic} />);
    expect(getByText('Himal Diagnostic Centre')).toBeInTheDocument();
    expect(getByText(/PAN: 301234567/)).toBeInTheDocument();
    expect(getByText(/Lazimpat, Kathmandu/)).toBeInTheDocument();
  });

  it('leaves the PAN out when the clinic has none', () => {
    const { queryByText } = render(<PrintLetterhead branding={{ ...clinic, panNumber: null }} />);
    expect(queryByText(/PAN:/)).not.toBeInTheDocument();
    expect(queryByText(/Tel: 01-4411223/)).toBeInTheDocument();
  });

  it('never prints a placeholder clinic when nothing is known', () => {
    const { container } = render(<PrintLetterhead branding={null} documentTitle="TAX INVOICE" />);
    expect(container.textContent).not.toMatch(/hospital|laboratory|clinic/i);
    expect(container.textContent).toContain('TAX INVOICE');
  });

  it('keeps the header area blank on pre-printed stationery but still shows the title', () => {
    const { container, getByText } = render(
      <PrintLetterhead branding={clinic} preprinted documentTitle="TAX INVOICE" documentSubtitle="INV-001" />,
    );
    expect(container.textContent).not.toContain('Himal Diagnostic Centre');
    expect(container.textContent).not.toContain('301234567');
    expect(getByText('TAX INVOICE')).toBeInTheDocument();
    expect(getByText('INV-001')).toBeInTheDocument();
    // The clinic block is still in the flow so the title band sits where it would with a letterhead.
    expect(container.querySelector('header > div')).not.toBeNull();
  });

  it('renders a one-line name for the label variant', () => {
    const { container } = render(<PrintLetterhead branding={clinic} variant="label" />);
    expect(container.firstElementChild?.tagName).toBe('P');
    expect(container.textContent).toBe('Himal Diagnostic Centre');
  });
});
