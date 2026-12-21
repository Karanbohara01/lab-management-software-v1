import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModulePicker } from './ModulePicker';
import { MODULE_LABEL } from './types';
import type { ModuleName, OrganizationType } from './types';

// Copied independently from `OrganizationType.presetModules()`
// (backend/src/main/java/np/com/lims/platform/entity/OrganizationType.java) rather than imported
// from the component under test, so this actually cross-checks the two instead of only checking
// the component against itself.
const HOSPITAL_PRESET: ModuleName[] = [
  'PATHOLOGY', 'PHARMACY', 'RADIOLOGY', 'OPD', 'IPD', 'DENTAL', 'DERMATOLOGY',
  'BILLING', 'ACCOUNTING', 'INVENTORY', 'HR', 'COMMISSION', 'COMMUNICATION', 'APPOINTMENTS',
];
const POLYCLINIC_PRESET: ModuleName[] = [
  'PATHOLOGY', 'OPD', 'PHARMACY', 'BILLING', 'ACCOUNTING', 'INVENTORY', 'APPOINTMENTS', 'COMMUNICATION',
];

/** Controlled harness — mirrors how `OrganizationFormModal` will hold the two pieces of state. */
function Harness({
  initialType,
  initialValue,
  onTypeChange,
  onChange,
}: {
  initialType: OrganizationType;
  initialValue: ModuleName[];
  onTypeChange?: (type: OrganizationType) => void;
  onChange?: (modules: ModuleName[]) => void;
}) {
  const [type, setType] = useState(initialType);
  const [value, setValue] = useState(initialValue);
  return (
    <ModulePicker
      type={type}
      value={value}
      onTypeChange={(t) => {
        setType(t);
        onTypeChange?.(t);
      }}
      onChange={(m) => {
        setValue(m);
        onChange?.(m);
      }}
    />
  );
}

describe('ModulePicker', () => {
  it('replaces the selection with the preset when the type changes', () => {
    // Starts with a selection that matches neither preset, to prove the switch REPLACES rather
    // than merges: DENTAL (left over from some earlier tweak) must disappear, not survive.
    render(<Harness initialType="PATHOLOGY_LAB" initialValue={['DENTAL']} />);

    const typeSelect = screen.getByLabelText('Clinic type');
    fireEvent.change(typeSelect, { target: { value: 'POLYCLINIC' } });

    for (const module of POLYCLINIC_PRESET) {
      expect(screen.getByLabelText(MODULE_LABEL[module])).toBeChecked();
    }
    // Not in the Polyclinic preset, and not left over from the stale PATHOLOGY_LAB selection either.
    expect(screen.getByLabelText(MODULE_LABEL.DENTAL)).not.toBeChecked();
    expect(screen.getByLabelText(MODULE_LABEL.HR)).not.toBeChecked();
  });

  it('switching to Custom clears every module instead of leaving the previous ones ticked', () => {
    render(<Harness initialType="HOSPITAL" initialValue={HOSPITAL_PRESET} />);

    fireEvent.change(screen.getByLabelText('Clinic type'), { target: { value: 'CUSTOM' } });

    for (const module of HOSPITAL_PRESET) {
      expect(screen.getByLabelText(MODULE_LABEL[module])).not.toBeChecked();
    }
    expect(screen.getByText(/every module off/i)).toBeInTheDocument();
  });

  it('keeps the type as CUSTOM when a single module is unticked', async () => {
    const user = userEvent.setup();
    const onTypeChange = vi.fn();
    const onChange = vi.fn();
    render(
      <Harness
        initialType="CUSTOM"
        initialValue={['PATHOLOGY', 'BILLING']}
        onTypeChange={onTypeChange}
        onChange={onChange}
      />,
    );

    await user.click(screen.getByLabelText(MODULE_LABEL.PATHOLOGY));

    expect(onTypeChange).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith(['BILLING']);
    expect(screen.getByLabelText(MODULE_LABEL.PATHOLOGY)).not.toBeChecked();
    expect(screen.getByLabelText(MODULE_LABEL.BILLING)).toBeChecked();
    // The type selector itself must still read Custom — unticking one module never silently
    // re-types the clinic to something else (or back to a preset type).
    expect(screen.getByLabelText('Clinic type')).toHaveValue('CUSTOM');
  });

  it('never offers CORE as a checkbox', () => {
    render(<Harness initialType="HOSPITAL" initialValue={HOSPITAL_PRESET} />);

    expect(screen.queryByLabelText(MODULE_LABEL.CORE)).toBeNull();
    expect(screen.queryByText(MODULE_LABEL.CORE)).toBeNull();
    // Every other optional module is offered, and CORE is not one of the 14 boxes shown.
    expect(screen.getAllByRole('checkbox')).toHaveLength(14);
  });
});
