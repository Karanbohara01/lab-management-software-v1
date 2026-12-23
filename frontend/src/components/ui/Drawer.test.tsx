import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { Drawer } from './Drawer';

describe('Drawer', () => {
  it('renders nothing when closed', () => {
    const { queryByRole } = render(
      <Drawer open={false} onClose={vi.fn()} title="Quick view">
        Body
      </Drawer>,
    );
    expect(queryByRole('dialog')).toBeNull();
  });

  it('renders title, body, footer and closes on Escape or close button', () => {
    const onClose = vi.fn();
    const { getByRole, getByText, getByLabelText } = render(
      <Drawer open={true} onClose={onClose} title="Patient summary" footer={<button>Action</button>}>
        <p>Clinical notes</p>
      </Drawer>,
    );

    expect(getByRole('dialog')).toBeInTheDocument();
    expect(getByText('Patient summary')).toBeInTheDocument();
    expect(getByText('Clinical notes')).toBeInTheDocument();
    expect(getByText('Action')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(getByLabelText('Close'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
