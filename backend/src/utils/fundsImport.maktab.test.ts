import { describe, expect, it } from '@jest/globals';
import { normalizeMaktabFileRow, normalizeZakatFileRow } from './fundsImport';

describe('fundsImport Maktab fundCategory & word UPI support', () => {
  it('normalizes Maktab fundCategory variants and preserves word-based UPI IDs', () => {
    const zakatRow = normalizeMaktabFileRow(
      {
        Type: 'Collection',
        'Fund Category': 'Zakat',
        'Party Name': 'Shujaat Ali',
        'Party Type': 'Individual',
        Frequency: 'Monthly',
        Amount: 2500,
        'Payment Date': '2026-05-01',
        'Payment Method': 'UPI Transfer',
        'Sender UPI ID': 'shujaat.ali97@ybl',
        'Reference ID': '1234567890',
      },
      1
    );

    expect(zakatRow.errors).toEqual([]);
    expect(zakatRow.fundCategory).toBe('Zakat');
    expect(zakatRow.paymentMethod).toBe('UPI Transfer');
    expect(zakatRow.senderUpiId).toBe('shujaat.ali97@ybl');
    expect(zakatRow.contributionFrequency).toBe('Monthly');

    const sadaqahRow = normalizeMaktabFileRow(
      {
        type: 'collection',
        fundCategory: 'sadqah',
        partyName: 'Fatima',
        amount: 1000,
        paymentDate: '2026-05-02',
        paymentMethod: 'Cash',
      },
      2
    );
    expect(sadaqahRow.fundCategory).toBe('Sadaqah');

    const interestRow = normalizeMaktabFileRow(
      {
        type: 'collection',
        Purpose: 'Bank Interest',
        partyName: 'Bank Account',
        amount: 450,
        paymentDate: '2026-05-03',
        paymentMethod: 'Bank Transfer',
        bankName: 'SBI',
      },
      3
    );
    expect(interestRow.fundCategory).toBe('Interest');

    const fallbackRow = normalizeMaktabFileRow(
      {
        type: 'spending',
        partyName: 'Ustad Ahmad',
        amount: 3000,
        paymentDate: '2026-05-04',
        paymentMethod: 'Cash',
      },
      4
    );
    expect(fallbackRow.fundCategory).toBe('Other');
    expect(fallbackRow.warnings).toContain('Missing fund category; defaulted to Other');
  });

  it('keeps word-based UPI IDs as UPI Transfer in Zakat import too', () => {
    const row = normalizeZakatFileRow(
      {
        Type: 'Collection',
        Purpose: 'Zakat',
        'Party Name': 'Zaid Khan',
        Amount: 5000,
        'Payment Date': '2026-05-05',
        'Payment Method': 'UPI Transfer',
        'Sender UPI ID': 'zaid.khan99@okaxis',
        'Reference ID': '99887766',
      },
      1
    );

    expect(row.errors).toEqual([]);
    expect(row.paymentMethod).toBe('UPI Transfer');
    expect(row.senderUpiId).toBe('zaid.khan99@okaxis');
  });
});
