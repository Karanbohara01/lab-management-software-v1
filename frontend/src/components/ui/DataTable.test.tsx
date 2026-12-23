import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { DataTable } from './DataTable';

describe('DataTable', () => {
  const columns = [
    { key: 'name', header: 'Name', cell: (r: { id: number; name: string; amount: number }) => r.name },
    { key: 'amount', header: 'Amount', cell: (r: { id: number; name: string; amount: number }) => `$${r.amount}`, numeric: true },
  ];

  const rows = [
    { id: 1, name: 'CBC Test', amount: 450 },
    { id: 2, name: 'Lipid Profile', amount: 1200 },
  ];

  it('renders rows and columns properly', () => {
    const { getAllByText } = render(
      <BrowserRouter>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </BrowserRouter>
    );
    expect(getAllByText('CBC Test').length).toBeGreaterThan(0);
    expect(getAllByText('$1200').length).toBeGreaterThan(0);
    expect(getAllByText('Name').length).toBeGreaterThan(0);
    expect(getAllByText('Amount').length).toBeGreaterThan(0);
  });

  it('renders skeleton rows when loading is true', () => {
    const { container } = render(
      <BrowserRouter>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} loading={true} loadingRows={3} />
      </BrowserRouter>
    );
    // Table header is still present
    const ths = container.querySelectorAll('th');
    expect(ths.length).toBe(2);
    // Skeleton elements are rendered
    const skeletons = container.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('renders emptyState when rows is empty and not loading', () => {
    const { getByText } = render(
      <BrowserRouter>
        <DataTable
          columns={columns}
          rows={[]}
          rowKey={(r) => r.id}
          loading={false}
          emptyState={<div>No records found</div>}
        />
      </BrowserRouter>
    );
    expect(getByText('No records found')).toBeInTheDocument();
  });

  describe('row link', () => {
    it('puts the link on the first column by default', () => {
      const { container } = render(
        <BrowserRouter>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} rowHref={(r) => `/x/${r.id}`} />
        </BrowserRouter>,
      );

      expect(container.querySelector('a[href="/x/1"]')?.textContent).toBe('CBC Test');
    });

    it('puts it on the named column instead when asked', () => {
      // With bulk selection on, column 0 is a checkbox — wrapping it nested an
      // <input type="checkbox"> inside an <a>, which is invalid and breaks the checkbox for
      // keyboard users.
      const withSelect = [
        { key: 'select', header: 'Select', cell: () => <input type="checkbox" aria-label="Select row" /> },
        ...columns,
      ];
      const { container } = render(
        <BrowserRouter>
          <DataTable
            columns={withSelect}
            rows={rows}
            rowKey={(r) => r.id}
            rowHref={(r) => `/x/${r.id}`}
            linkColumnKey="name"
          />
        </BrowserRouter>,
      );

      expect(container.querySelector('a[href="/x/1"]')?.textContent).toBe('CBC Test');
      expect(container.querySelector('a input')).toBeNull();
    });
  });

  describe('sorting', () => {
    const sortable = [
      { ...columns[0]!, sortKey: 'name' },
      { ...columns[1]!, sortKey: 'amount' },
    ];

    function renderSortable(props: Record<string, unknown> = {}) {
      const onSortChange = vi.fn();
      const r = render(
        <BrowserRouter>
          <DataTable
            columns={sortable}
            rows={rows}
            rowKey={(row) => row.id}
            onSortChange={onSortChange}
            {...props}
          />
        </BrowserRouter>,
      );
      return { ...r, onSortChange };
    }

    it('marks sortable columns as sortable and the active one by direction', () => {
      const { container } = renderSortable({ sort: 'name,desc' });
      const ths = container.querySelectorAll('th');

      expect(ths[0]).toHaveAttribute('aria-sort', 'descending');
      expect(ths[1]).toHaveAttribute('aria-sort', 'none');
    });

    it('leaves an unsortable column with no aria-sort at all', () => {
      const mixed = [sortable[0]!, columns[1]!];
      const { container } = render(
        <BrowserRouter>
          <DataTable columns={mixed} rows={rows} rowKey={(r) => r.id} onSortChange={vi.fn()} />
        </BrowserRouter>,
      );

      expect(container.querySelectorAll('th')[1]).not.toHaveAttribute('aria-sort');
    });

    it('sorts ascending on first activation', () => {
      const { getByRole, onSortChange } = renderSortable();

      fireEvent.click(getByRole('button', { name: /Name/ }));

      expect(onSortChange).toHaveBeenCalledWith('name,asc');
    });

    it('flips to descending when the active column is activated again', () => {
      const { getByRole, onSortChange } = renderSortable({ sort: 'name,asc' });

      fireEvent.click(getByRole('button', { name: /Name/ }));

      expect(onSortChange).toHaveBeenCalledWith('name,desc');
    });

    it('starts a different column ascending rather than inheriting the direction', () => {
      const { getByRole, onSortChange } = renderSortable({ sort: 'name,desc' });

      fireEvent.click(getByRole('button', { name: /Amount/ }));

      expect(onSortChange).toHaveBeenCalledWith('amount,asc');
    });

    it('keeps the headers when sorting produced no rows', () => {
      // Otherwise sorting into an empty result removes the only control for changing the sort,
      // leaving Back or the URL as the way out.
      const { container, getByText } = render(
        <BrowserRouter>
          <DataTable
            columns={sortable}
            rows={[]}
            rowKey={(r) => r.id}
            onSortChange={vi.fn()}
            emptyState={<div>No records found</div>}
          />
        </BrowserRouter>,
      );

      expect(container.querySelectorAll('th')).toHaveLength(2);
      expect(getByText('No records found')).toBeInTheDocument();
    });
  });

  describe('keyboard row navigation', () => {
    it('steps rows with j/k and activates with Enter', () => {
      const onRowClick = vi.fn();
      const { container } = render(
        <BrowserRouter>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={onRowClick} />
        </BrowserRouter>,
      );

      fireEvent.keyDown(window, { key: 'j' });
      expect(container.querySelector('tr[data-row-idx="0"]')).toHaveAttribute('data-keyboard-active', 'true');

      fireEvent.keyDown(window, { key: 'j' });
      expect(container.querySelector('tr[data-row-idx="1"]')).toHaveAttribute('data-keyboard-active', 'true');

      fireEvent.keyDown(window, { key: 'Enter' });
      expect(onRowClick).toHaveBeenCalledWith(rows[1]);
    });

    it('does not hijack j/k while typing inside an input', () => {
      const onRowClick = vi.fn();
      const { container } = render(
        <BrowserRouter>
          <input aria-label="filter" />
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={onRowClick} />
        </BrowserRouter>,
      );

      const input = container.querySelector('input')!;
      fireEvent.keyDown(input, { key: 'j' });
      expect(container.querySelector('tr[data-keyboard-active="true"]')).toBeNull();
    });
  });
});
