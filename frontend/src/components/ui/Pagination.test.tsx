import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Pagination, pageWindow } from './Pagination';

describe('pageWindow', () => {
  it('lists every page when they all fit', () => {
    expect(pageWindow(0, 5)).toEqual([0, 1, 2, 3, 4]);
  });

  it('always keeps the first and last page reachable', () => {
    const w = pageWindow(20, 40);
    expect(w[0]).toBe(0);
    expect(w[w.length - 1]).toBe(39);
  });

  it('shows the current page with one either side', () => {
    expect(pageWindow(20, 40)).toEqual([0, null, 19, 20, 21, null, 39]);
  });

  it('does not open a gap right next to the first page', () => {
    // An ellipsis standing in for a single hidden page is more confusing than the number it
    // replaced, so near the start the window simply runs on from page 1.
    expect(pageWindow(1, 40)).toEqual([0, 1, 2, 3, null, 39]);
  });

  it('stays a fixed-size control however many pages there are', () => {
    // The whole point is not rendering four hundred buttons. Width varies by one at the ends,
    // where an ellipsis is not needed — what matters is that it is bounded.
    for (const total of [8, 40, 400, 5000]) {
      for (const p of [0, 1, Math.floor(total / 2), total - 2, total - 1]) {
        expect(pageWindow(p, total).length).toBeLessThanOrEqual(7);
      }
    }
  });

  it('keeps a full window near the end instead of running off it', () => {
    expect(pageWindow(39, 40)).toEqual([0, null, 36, 37, 38, 39]);
  });

  it('never emits a page outside the range', () => {
    for (const total of [8, 9, 20, 40]) {
      for (let p = 0; p < total; p++) {
        for (const entry of pageWindow(p, total)) {
          if (entry !== null) {
            expect(entry).toBeGreaterThanOrEqual(0);
            expect(entry).toBeLessThan(total);
          }
        }
      }
    }
  });
});

describe('Pagination', () => {
  const base = { page: 0, totalPages: 5, totalElements: 100, onPageChange: vi.fn() };

  it('renders nothing when there is nothing to page', () => {
    const { container } = render(<Pagination {...base} totalElements={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('hides itself for a single page when there is no size selector', () => {
    const { container } = render(<Pagination {...base} totalPages={1} totalElements={5} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('stays visible for a single page when the size selector is on', () => {
    // Otherwise the selector is a one-way door: choose 100, the list collapses to one page, and
    // the control for choosing a smaller size disappears with it.
    render(
      <Pagination
        {...base}
        totalPages={1}
        totalElements={5}
        pageSize={100}
        pageSizeOptions={[20, 50, 100]}
        onPageSizeChange={vi.fn()}
      />,
    );
    expect(screen.getByLabelText('Per page')).toBeInTheDocument();
  });

  it('marks the current page for assistive tech', () => {
    render(<Pagination {...base} page={2} />);
    expect(screen.getByRole('button', { name: 'Page 3' })).toHaveAttribute('aria-current', 'page');
  });

  it('jumps straight to a chosen page', () => {
    const onPageChange = vi.fn();
    render(<Pagination {...base} onPageChange={onPageChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Page 4' }));

    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('goes to the last page, not one past it', () => {
    const onPageChange = vi.fn();
    render(<Pagination {...base} onPageChange={onPageChange} />);

    fireEvent.click(screen.getByLabelText('Last page'));

    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it('disables first and previous on the first page', () => {
    render(<Pagination {...base} page={0} />);
    expect(screen.getByLabelText('First page')).toBeDisabled();
    expect(screen.getByLabelText('Previous page')).toBeDisabled();
  });

  it('disables next and last on the final page', () => {
    render(<Pagination {...base} page={4} />);
    expect(screen.getByLabelText('Next page')).toBeDisabled();
    expect(screen.getByLabelText('Last page')).toBeDisabled();
  });

  it('reports a chosen page size', () => {
    const onPageSizeChange = vi.fn();
    render(
      <Pagination
        {...base}
        pageSize={20}
        pageSizeOptions={[20, 50, 100]}
        onPageSizeChange={onPageSizeChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('Per page'), { target: { value: '50' } });

    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });
});
