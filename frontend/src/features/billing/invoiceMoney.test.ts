import { describe, expect, it } from 'vitest';
import { netPaid } from './invoiceMoney';

const inv = (amountPaid: number, amountRefunded: number) => ({ amountPaid, amountRefunded });

describe('netPaid', () => {
  it('is what was taken when nothing has been given back', () => {
    expect(netPaid(inv(900, 0))).toBe(900);
  });

  it('drops by a partial refund', () => {
    expect(netPaid(inv(900, 200))).toBe(700);
  });

  // The regression this exists for. amountPaid stays at 900 forever, so a screen reading it alone
  // concludes the lab still holds the money and hides Cancel — stranding the bill with its
  // revenue and output VAT still declared, and no route to the IRD credit note.
  it('is zero once a bill has been refunded in full, even though amountPaid still reads 900', () => {
    const settled = inv(900, 900);
    expect(settled.amountPaid).toBe(900);
    expect(netPaid(settled)).toBe(0);
  });

  it('goes negative when more was refunded than taken, so callers must use <= 0', () => {
    expect(netPaid(inv(900, 1000))).toBe(-100);
    expect(netPaid(inv(900, 1000)) <= 0).toBe(true);
  });

  it('handles a bill that was never paid', () => {
    expect(netPaid(inv(0, 0))).toBe(0);
  });
});
