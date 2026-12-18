export const urduMonths = [
  'محرم', 'صفر', 'ربیع الاول', 'ربیع الثانی', 'جمادی الاول', 'جمادی الثانی',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذوالقعدہ', 'ذوالحجہ',
];

const digits = (value: string) => value.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

export function formatUrduHijri(hijri: { day: string; month: { number: number }; year: string }) {
  const month = urduMonths[hijri?.month?.number - 1];
  if (!month || !Number(hijri.day) || !Number(hijri.year)) throw new Error('Invalid Hijri date');
  return digits(`${Number(hijri.day)} ${month} ${hijri.year}ھ`);
}
