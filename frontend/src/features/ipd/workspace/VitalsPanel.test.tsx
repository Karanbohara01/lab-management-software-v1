import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RecordVitalsDialog } from './VitalsPanel';
import type { VitalSignRequest } from '../types';

/**
 * Clearing a vital must record "not observed", never a measured zero.
 *
 * <p>Every numeric box used to write `Number(e.target.value)`, and `Number('')` is `0` — so a nurse
 * who typed a temperature and then cleared the box had silently recorded **0 °C**, which the server
 * scores in NEWS2 as a real observation (3 points for hypothermia). The box then redisplayed "0"
 * for good, because `value={form.temperatureC ?? ''}` can never see `undefined` again once a zero
 * is in the form, leaving no way to un-enter a vital short of reloading the workstation.
 */

const BASE: VitalSignRequest = {
  temperatureC: 37,
  pulseBpm: 78,
  spo2Percent: 98,
  bpSystolic: 120,
  bpDiastolic: 80,
  respiratoryRate: 18,
  gcsScore: 15,
  ivIntakeMl: 500,
  oralIntakeMl: 200,
  urineOutputMl: 400,
  recordedBy: 'Sister Gita',
};

/** The inputs carry no `htmlFor`, so reach each one through its own label's wrapper. */
function field(labelText: string): HTMLInputElement {
  const input = screen.getByText(labelText).parentElement?.querySelector('input');
  if (!input) throw new Error(`No input found under the "${labelText}" label`);
  return input as HTMLInputElement;
}

/** Stands in for the workstation page, which owns the form state and feeds it back as `value`. */
function Harness({ onFormChange }: { onFormChange: (f: VitalSignRequest) => void }) {
  const [form, setForm] = useState<VitalSignRequest>(BASE);
  return (
    <RecordVitalsDialog
      form={form}
      onChange={(next) => {
        setForm(next);
        onFormChange(next);
      }}
      onSubmit={(e) => e.preventDefault()}
      onClose={vi.fn()}
    />
  );
}

describe('RecordVitalsDialog', () => {
  it('records an emptied vital as undefined, not as a measured zero', () => {
    const onChange = vi.fn();
    render(
      <RecordVitalsDialog form={BASE} onChange={onChange} onSubmit={vi.fn()} onClose={vi.fn()} />,
    );

    fireEvent.change(field('Temperature (°C)'), { target: { value: '' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0]?.[0] as VitalSignRequest;
    expect(next.temperatureC).toBeUndefined();
    expect(next.temperatureC).not.toBe(0);
    // The cleared key must not reach the server as a reading at all.
    expect(JSON.parse(JSON.stringify(next))).not.toHaveProperty('temperatureC');
  });

  it('empties every numeric vital rather than zeroing it', () => {
    const onChange = vi.fn();
    render(
      <RecordVitalsDialog form={BASE} onChange={onChange} onSubmit={vi.fn()} onClose={vi.fn()} />,
    );

    const cases: Array<[string, keyof VitalSignRequest]> = [
      ['Pulse (bpm)', 'pulseBpm'],
      ['SpO₂ (%)', 'spo2Percent'],
      ['BP Systolic', 'bpSystolic'],
      ['BP Diastolic', 'bpDiastolic'],
      ['Resp. Rate (/m)', 'respiratoryRate'],
      ['IV In (mL)', 'ivIntakeMl'],
      ['Oral In (mL)', 'oralIntakeMl'],
      ['Urine Out (mL)', 'urineOutputMl'],
      ['GCS (3-15)', 'gcsScore'],
    ];

    for (const [label, key] of cases) {
      onChange.mockClear();
      fireEvent.change(field(label), { target: { value: '' } });
      const next = onChange.mock.calls[0]?.[0] as VitalSignRequest;
      expect(next[key], `${label} should clear to undefined`).toBeUndefined();
    }
  });

  it('lets a cleared field actually redisplay as empty', () => {
    render(<Harness onFormChange={vi.fn()} />);

    const pulse = field('Pulse (bpm)');
    expect(pulse.value).toBe('78');

    fireEvent.change(pulse, { target: { value: '' } });

    // Re-read after the controlled re-render: previously this came back as "0".
    expect(field('Pulse (bpm)').value).toBe('');
  });

  it('still records a deliberately typed zero as a real zero', () => {
    const onChange = vi.fn();
    render(
      <RecordVitalsDialog form={BASE} onChange={onChange} onSubmit={vi.fn()} onClose={vi.fn()} />,
    );

    fireEvent.change(field('Urine Out (mL)'), { target: { value: '0' } });

    expect((onChange.mock.calls[0]?.[0] as VitalSignRequest).urineOutputMl).toBe(0);
  });
});
