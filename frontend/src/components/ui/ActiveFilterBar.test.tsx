import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { ActiveFilterBar } from './ActiveFilterBar';

describe('ActiveFilterBar', () => {
  it('renders nothing when there are no active chips', () => {
    const { container } = render(<ActiveFilterBar chips={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders chips and invokes individual remove and clear all callbacks', () => {
    const onRemoveStatus = vi.fn();
    const onRemoveSearch = vi.fn();
    const onClearAll = vi.fn();

    const { getByLabelText, getByText } = render(
      <ActiveFilterBar
        chips={[
          { key: 'status', label: 'Status', value: 'Draft', onRemove: onRemoveStatus },
          { key: 'q', label: 'Search', value: 'Sapkota', onRemove: onRemoveSearch },
        ]}
        onClearAll={onClearAll}
      />,
    );

    expect(getByText('Draft')).toBeInTheDocument();
    expect(getByText('Sapkota')).toBeInTheDocument();

    fireEvent.click(getByLabelText('Remove filter Status'));
    expect(onRemoveStatus).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Clear all'));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });
});
