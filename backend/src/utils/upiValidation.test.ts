import { describe, expect, it } from '@jest/globals';
import { isValidUpiId, UPI_ID_ERROR_MESSAGE } from './upiValidation';

describe('upiValidation', () => {
  it('accepts word-based and numeric UPI IDs', () => {
    expect(isValidUpiId('shujaat.ali97@ybl')).toBe(true);
    expect(isValidUpiId('  shujaat.ali97@ybl  ')).toBe(true);
    expect(isValidUpiId('md_ali-01@okicici')).toBe(true);
    expect(isValidUpiId('9876543210@oksbi')).toBe(true);
    expect(isValidUpiId('maktab.fund@hdfcbank')).toBe(true);
  });

  it('rejects malformed UPI IDs', () => {
    expect(isValidUpiId('')).toBe(false);
    expect(isValidUpiId('shujaat')).toBe(false);
    expect(isValidUpiId('shujaat@')).toBe(false);
    expect(isValidUpiId('@ybl')).toBe(false);
    expect(isValidUpiId('shujaat ali@ybl')).toBe(false);
    expect(isValidUpiId('shujaat@123')).toBe(false);
    expect(isValidUpiId(null)).toBe(false);
    expect(UPI_ID_ERROR_MESSAGE).toContain('shujaat.ali97@ybl');
  });
});
