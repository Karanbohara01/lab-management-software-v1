import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MobileLandingBar } from './MobileLandingBar';

function renderBar(initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <MobileLandingBar />
    </MemoryRouter>,
  );
}

describe('MobileLandingBar', () => {
  afterEach(cleanup);

  it('renders the 5 primary mobile app navigation items', () => {
    renderBar();
    const nav = screen.getByRole('navigation', { name: /mobile app navigation/i });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suite' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Demo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pricing' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('opens the bottom-sheet Demo dialog when Demo is tapped', () => {
    renderBar();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Demo' }));
    expect(screen.getByRole('dialog', { name: /how would you like to get started/i })).toBeInTheDocument();
  });
});
