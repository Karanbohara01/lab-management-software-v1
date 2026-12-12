import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Modal, ModalCancelButton } from './Modal';

function open(props: { confirmClose?: boolean; onClose: () => void }) {
  render(
    <Modal
      open
      onClose={props.onClose}
      confirmClose={props.confirmClose}
      title="Edit referring doctor"
      footer={<ModalCancelButton />}
    >
      <input aria-label="Full name" />
    </Modal>,
  );
}

const escape = () => fireEvent.keyDown(document, { key: 'Escape' });
const askStrip = () => screen.queryByText('Discard your unsaved changes?');

describe('Modal', () => {
  afterEach(cleanup);

  it('closes outright when there is nothing to lose', () => {
    const onClose = vi.fn();
    open({ onClose });

    escape();
    expect(onClose).toHaveBeenCalledOnce();
    expect(askStrip()).toBeNull();
  });

  it('asks before discarding unsaved edits, and keeps the form on "Keep editing"', () => {
    const onClose = vi.fn();
    open({ confirmClose: true, onClose });

    escape();
    expect(onClose).not.toHaveBeenCalled();
    expect(askStrip()).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(askStrip()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Full name')).toBeInTheDocument();
  });

  it('closes on "Discard"', () => {
    const onClose = vi.fn();
    open({ confirmClose: true, onClose });

    escape();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks for the footer Cancel button too, with one prompt rather than two', () => {
    const onClose = vi.fn();
    open({ confirmClose: true, onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getAllByText('Discard your unsaved changes?')).toHaveLength(1);
    // The footer is replaced by the prompt, so Cancel can't be pressed again underneath it.
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('asks when the backdrop and the close button are used', () => {
    const onClose = vi.fn();
    open({ confirmClose: true, onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(askStrip()).not.toBeNull();
  });

  it('keeps focus on the active input when parent state updates re-create onClose', () => {
    function ControlledForm() {
      const [, setClosed] = useState(false);
      const [first, setFirst] = useState('');
      const [second, setSecond] = useState('');
      return (
        <Modal open onClose={() => setClosed(true)} title="Book Session">
          <input aria-label="First field" value={first} onChange={(e) => setFirst(e.target.value)} />
          <input aria-label="Second field" value={second} onChange={(e) => setSecond(e.target.value)} />
        </Modal>
      );
    }

    render(<ControlledForm />);
    const secondInput = screen.getByLabelText('Second field');
    secondInput.focus();
    expect(document.activeElement).toBe(secondInput);

    fireEvent.change(secondInput, { target: { value: 'F' } });
    expect(document.activeElement).toBe(secondInput);
  });
});

describe('Modal cancel buttons', () => {
  afterEach(cleanup);

  it('asks when the modal’s own Cancel is pressed, not just the backdrop', () => {
    // The gap this covers: confirmClose guards Escape, the backdrop and the X, but a call site's
    // own Cancel is a plain button that closes outright unless it is routed through requestClose.
    // Six pathology modals shipped with confirmClose and a bare Cancel — so the one button an
    // operator actually reaches for still discarded a half-filled form in silence.
    const onClose = vi.fn();
    open({ confirmClose: true, onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(askStrip()).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('lets Cancel close outright when there is nothing to lose', () => {
    const onClose = vi.fn();
    open({ onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(askStrip()).toBeNull();
  });
});
