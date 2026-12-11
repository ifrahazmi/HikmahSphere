import { describe, expect, it } from '@jest/globals';
import { isEligiblePublicGift, isProperPersonName } from './publicGiftsFilter';

describe('publicGiftsFilter', () => {
  it('accepts properly written person names and rejects abbreviated bank narration codes', () => {
    expect(isProperPersonName('Md Arsalan')).toBe(true);
    expect(isProperPersonName('Md Aquib Jawed')).toBe(true);
    expect(isProperPersonName('Farhaan Umar')).toBe(true);
    expect(isProperPersonName('Hammad Ul Haque')).toBe(true);
    expect(isProperPersonName('Hammad Ul H Haque')).toBe(true);
    expect(isProperPersonName('Nasehuddin Azmi')).toBe(true);
    expect(isProperPersonName('Shujaat Ali')).toBe(true);
    expect(isProperPersonName('Shahid Chowdhury')).toBe(true);
    expect(isProperPersonName('Afzal')).toBe(true);

    expect(isProperPersonName('MD A')).toBe(false);
    expect(isProperPersonName('MD I')).toBe(false);
    expect(isProperPersonName('MD N')).toBe(false);
    expect(isProperPersonName('Md A')).toBe(false);
    expect(isProperPersonName('LATI')).toBe(false);
    expect(isProperPersonName('SHUJ')).toBe(false);
    expect(isProperPersonName('Unknown')).toBe(false);
    expect(isProperPersonName('HDFC Bank Interest')).toBe(false);
    expect(isProperPersonName('Account Opening Balance')).toBe(false);
    expect(isProperPersonName('IDfy Verification')).toBe(false);
  });

  it('excludes Interest, non-Individual, and Int.Pd/IDfy rows from public recent gifts', () => {
    expect(
      isEligiblePublicGift({
        contributorName: 'Md Arsalan',
        contributorType: 'Individual',
        fundCategory: 'Sadaqah',
        amount: 1300,
        notes: 'UPI/634382844449/CR/MD A/UBIN/parwez76@okaxis/UPI',
      })
    ).toBe(true);

    expect(
      isEligiblePublicGift({
        contributorName: 'MD N',
        contributorType: 'Individual',
        fundCategory: 'Sadaqah',
        amount: 1500,
      })
    ).toBe(false);

    expect(
      isEligiblePublicGift({
        contributorName: 'Ifrahuddin Azmi',
        contributorType: 'Individual',
        fundCategory: 'Other',
        amount: 26,
        notes: '189955661441:Int.Pd:01-04-2026 to 30-06-2026',
      })
    ).toBe(false);

    expect(
      isEligiblePublicGift({
        contributorName: 'HDFC Bank Interest',
        contributorType: 'Organization',
        fundCategory: 'Interest',
        amount: 88,
      })
    ).toBe(false);
  });
});
