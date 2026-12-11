export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export const UPI_ID_PLACEHOLDER = 'e.g., shujaat.ali97@ybl or 9876543210@oksbi';

export const UPI_ID_ERROR_MESSAGE =
  'Please enter a valid UPI ID (e.g., shujaat.ali97@ybl or 9876543210@oksbi)';

export const isValidUpiId = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return UPI_ID_REGEX.test(trimmed);
};
