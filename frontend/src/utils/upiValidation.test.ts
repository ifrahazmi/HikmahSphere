import { isValidUpiId, UPI_ID_ERROR_MESSAGE } from './upiValidation';

describe('frontend upiValidation', () => {
  it('accepts word-based UPI IDs like shujaat.ali97@ybl alongside numeric UPI IDs', () => {
    expect(isValidUpiId('shujaat.ali97@ybl')).toBe(true);
    expect(isValidUpiId('user_name-1@okicici')).toBe(true);
    expect(isValidUpiId('9876543210@oksbi')).toBe(true);
  });

  it('rejects invalid UPI IDs', () => {
    expect(isValidUpiId('')).toBe(false);
    expect(isValidUpiId('shujaat')).toBe(false);
    expect(isValidUpiId('@ybl')).toBe(false);
    expect(isValidUpiId('shujaat ali@ybl')).toBe(false);
    expect(UPI_ID_ERROR_MESSAGE).toContain('shujaat.ali97@ybl');
  });
});
