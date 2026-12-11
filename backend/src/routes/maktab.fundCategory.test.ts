import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import MaktabPayment from '../models/MaktabPayment';
import { logUserActivity } from '../middleware/activityLogger';
import router from './maktab';

const mockSave = jest.fn<() => Promise<unknown>>();
const mockPaymentFindById = jest.fn<(...args: unknown[]) => Promise<any>>();
const mockPaymentFind = jest.fn<(...args: unknown[]) => any>();
const mockPaymentCountDocuments = jest.fn<(...args: unknown[]) => Promise<number>>();
const mockHasDuplicateRefId = jest.fn<(...args: unknown[]) => Promise<boolean>>();
const mockGetTotals = jest.fn<() => Promise<any>>();
const mockGetTotalsByFundCategory = jest.fn<() => Promise<any>>();
const mockFindOrCreateContributor = jest.fn<(...args: unknown[]) => Promise<any>>();

jest.mock('../models/MaktabPayment', () => {
  const ctor: any = jest.fn((doc: Record<string, unknown>) => ({
    ...doc,
    _id: 'maktab-tx-1',
    save: mockSave,
  }));
  ctor.findById = (...args: unknown[]) => mockPaymentFindById(...args);
  ctor.find = (...args: unknown[]) => mockPaymentFind(...args);
  ctor.countDocuments = (...args: unknown[]) => mockPaymentCountDocuments(...args);
  ctor.hasDuplicateRefId = (...args: unknown[]) => mockHasDuplicateRefId(...args);
  ctor.getTotals = () => mockGetTotals();
  ctor.getTotalsByFundCategory = () => mockGetTotalsByFundCategory();
  return {
    __esModule: true,
    MAKTAB_FUND_CATEGORIES: ['Zakat', 'Sadaqah', 'Interest', 'Other'],
    default: ctor,
  };
});

jest.mock('../models/MaktabContributor', () => ({
  __esModule: true,
  default: {
    findById: jest.fn(),
    findOrCreateContributor: (...args: unknown[]) => mockFindOrCreateContributor(...args),
  },
}));

jest.mock('../middleware/activityLogger', () => ({
  logUserActivity: jest.fn(async () => undefined),
}));

jest.mock('../services/objectStorage', () => ({
  createObjectKey: jest.fn(),
  deleteStoredObject: jest.fn(),
  getPrivateObjectUrl: jest.fn(),
  parseStoredObjectRef: jest.fn(),
  uploadObject: jest.fn(),
}));

const getFinalHandler = (path: string, method: 'get' | 'post' | 'put') => {
  const layer = (router as any).stack.find(
    (entry: any) => entry.route?.path === path && entry.route.methods[method]
  );
  if (!layer) {
    throw new Error(`${method.toUpperCase()} ${path} route not found`);
  }
  const handlers = layer.route.stack;
  return handlers[handlers.length - 1].handle as (req: any, res: any) => Promise<void>;
};

const createMockRes = () => {
  const res: any = {
    statusCode: 200,
    body: null,
    status: jest.fn((code: number) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((payload: unknown) => {
      res.body = payload;
      return res;
    }),
  };
  return res;
};

describe('Maktab routes fundCategory & word UPI support', () => {
  const mockedMaktabCtor = MaktabPayment as unknown as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSave.mockResolvedValue(undefined);
    mockHasDuplicateRefId.mockResolvedValue(false);
    mockFindOrCreateContributor.mockResolvedValue({
      _id: 'contrib-1',
      totalContributed: 0,
      contributionCount: 0,
      lastContributionDate: new Date(),
      save: jest.fn<() => Promise<unknown>>().mockResolvedValue(undefined),
    });
    mockGetTotals.mockResolvedValue({
      totalCollected: 7500,
      totalSpent: 1500,
      currentBalance: 6000,
      byCategory: {
        zakat: { collected: 1000, spent: 500, currentBalance: 500 },
        sadaqah: { collected: 5000, spent: 1000, currentBalance: 4000 },
        interest: { collected: 500, spent: 0, currentBalance: 500 },
        other: { collected: 1000, spent: 0, currentBalance: 1000 },
      },
    });
    mockGetTotalsByFundCategory.mockResolvedValue({
      zakat: { collected: 1000, spent: 500, currentBalance: 500 },
      sadaqah: { collected: 5000, spent: 1000, currentBalance: 4000 },
      interest: { collected: 500, spent: 0, currentBalance: 500 },
      other: { collected: 1000, spent: 0, currentBalance: 1000 },
    });
  });

  it('POST /transaction saves collection with selected fundCategory and word UPI ID', async () => {
    const handler = getFinalHandler('/transaction', 'post');
    const req = {
      user: { userId: 'admin-1', email: 'admin@example.com' },
      body: {
        type: 'collection',
        fundCategory: 'Zakat',
        contributorName: 'Shujaat Ali',
        contributorType: 'Individual',
        contributionFrequency: 'One-time',
        amount: '2500',
        paymentDate: '2026-05-01',
        paymentMethod: 'UPI Transfer',
        senderUpiId: 'shujaat.ali97@ybl',
        transactionRefId: '12345678',
      },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(201);
    expect(mockedMaktabCtor).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'collection',
        fundCategory: 'Zakat',
        senderUpiId: 'shujaat.ali97@ybl',
        amount: 2500,
      })
    );
    expect(logUserActivity).toHaveBeenCalled();
    expect(mockFindOrCreateContributor).toHaveBeenCalledWith('Shujaat Ali', 'Individual');
  });

  it('POST /transaction blocks spending if selected fundCategory balance is insufficient even when other categories have funds', async () => {
    const handler = getFinalHandler('/transaction', 'post');
    const req = {
      user: { userId: 'admin-1', email: 'admin@example.com' },
      body: {
        type: 'spending',
        fundCategory: 'Zakat',
        recipientName: 'Student Scholarship',
        recipientType: 'Student',
        category: 'Books/Stationery',
        amount: '1200',
        paymentDate: '2026-05-01',
        paymentMethod: 'Cash',
      },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe('INSUFFICIENT_BALANCE');
    expect(res.body.message).toContain('Insufficient Zakat balance');
    expect(res.body.data.availableBalance).toBe(500);
  });

  it('GET /stats and GET /stats/split return per-category Maktab breakdown', async () => {
    const statsHandler = getFinalHandler('/stats', 'get');
    const splitHandler = getFinalHandler('/stats/split', 'get');

    const statsRes = createMockRes();
    await statsHandler({}, statsRes);
    expect(statsRes.statusCode).toBe(200);
    expect(statsRes.body.data.byCategory.interest.currentBalance).toBe(500);

    const splitRes = createMockRes();
    await splitHandler({}, splitRes);
    expect(splitRes.statusCode).toBe(200);
    expect(splitRes.body.data.zakat.currentBalance).toBe(500);
    expect(splitRes.body.data.sadaqah.currentBalance).toBe(4000);
  });

  it('GET /payments supports filtering by fundCategory including legacy Other docs', async () => {
    const handler = getFinalHandler('/payments', 'get');
    const skip = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]);
    const limit = jest.fn().mockReturnValue({ skip });
    const sort = jest.fn().mockReturnValue({ limit });
    const populate = jest.fn().mockReturnValue({ sort });
    mockPaymentFind.mockReturnValue({ populate });
    mockPaymentCountDocuments.mockResolvedValue(0);

    const res = createMockRes();
    await handler({ query: { fundCategory: 'Other' } }, res);

    expect(res.statusCode).toBe(200);
    expect(mockPaymentFind).toHaveBeenCalledWith({
      $or: [
        { fundCategory: 'Other' },
        { fundCategory: { $exists: false } },
        { fundCategory: null },
      ],
    });
  });

  it('PUT /payment/:id updates fundCategory and accepts word UPI IDs', async () => {
    const handler = getFinalHandler('/payment/:id', 'put');
    const existingDoc: any = {
      _id: 'maktab-tx-1',
      type: 'collection',
      fundCategory: 'Other',
      amount: 1000,
      paymentDate: new Date('2026-04-15'),
      paymentMethod: 'UPI Transfer',
      transactionRefId: '123456',
      save: jest.fn<() => Promise<any>>(),
    };
    existingDoc.save.mockResolvedValue(existingDoc);
    mockPaymentFindById.mockResolvedValue(existingDoc);

    const res = createMockRes();
    await handler(
      {
        params: { id: 'maktab-tx-1' },
        body: {
          fundCategory: 'Interest',
          senderUpiId: 'shujaat.ali97@ybl',
        },
      },
      res
    );

    expect(res.statusCode).toBe(200);
    expect(existingDoc.fundCategory).toBe('Interest');
    expect(existingDoc.senderUpiId).toBe('shujaat.ali97@ybl');
  });

  it('GET /public/recent-gifts returns only properly written personal contributions and excludes MD A/MD N/LATI/Interest', async () => {
    const handler = getFinalHandler('/public/recent-gifts', 'get');
    const lean = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([
      {
        contributorName: 'Md Arsalan',
        contributorType: 'Individual',
        fundCategory: 'Sadaqah',
        amount: 1300,
        paymentDate: new Date('2026-12-09'),
        paymentMethod: 'UPI Transfer',
        bankName: 'Union Bank',
      },
      {
        contributorName: 'MD N',
        contributorType: 'Individual',
        fundCategory: 'Sadaqah',
        amount: 1500,
        paymentDate: new Date('2026-12-02'),
        paymentMethod: 'UPI Transfer',
        bankName: 'Yes Bank',
      },
      {
        contributorName: 'LATI',
        contributorType: 'Individual',
        fundCategory: 'Sadaqah',
        amount: 200,
        paymentDate: new Date('2026-12-01'),
        paymentMethod: 'UPI Transfer',
        bankName: 'Axis Bank',
      },
      {
        contributorName: 'Farhaan Umar',
        contributorType: 'Individual',
        fundCategory: 'Sadaqah',
        amount: 500,
        paymentDate: new Date('2026-12-02'),
        paymentMethod: 'UPI Transfer',
        bankName: 'SBI',
      },
    ]);
    const select = jest.fn().mockReturnValue({ lean });
    const limit = jest.fn().mockReturnValue({ select });
    const sort = jest.fn().mockReturnValue({ limit });
    mockPaymentFind.mockReturnValue({ sort });

    const res = createMockRes();
    await handler({}, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.gifts).toHaveLength(2);
    expect(res.body.data.gifts.map((g: any) => g.amount)).toEqual([1300, 500]);
  });
});
