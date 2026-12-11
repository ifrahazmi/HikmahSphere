import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RecordMaktabCollection from './RecordMaktabCollection';
import RecordMaktabSpending from './RecordMaktabSpending';
import MaktabManagement from './MaktabManagement';
import FundsManagement from '../Funds/FundsManagement';
import ZakatCalculator from '../../pages/ZakatCalculator';
import toast from 'react-hot-toast';

const mockHasRole = jest.fn();

jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    hasRole: mockHasRole,
    user: { id: 'admin-1', role: 'superadmin' },
  }),
}));

jest.mock('../PageSEO', () => () => null);
jest.mock('../Zakat/DonorSummary', () => () => null);
jest.mock('./MaktabContributorSummary', () => () => null);
jest.mock('../Funds/FundsImportModal', () => () => null);

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const MOCK_MAKTAB_STATS = {
  totalCollected: 9000,
  totalSpent: 2000,
  currentBalance: 7000,
  byCategory: {
    zakat: { collected: 3000, spent: 500, currentBalance: 2500 },
    sadaqah: { collected: 4000, spent: 1000, currentBalance: 3000 },
    interest: { collected: 1000, spent: 500, currentBalance: 500 },
    other: { collected: 1000, spent: 0, currentBalance: 1000 },
  },
};

const MOCK_ZAKAT_SPLIT = {
  zakat: { collected: 10000, spent: 2000, currentBalance: 8000 },
  sadaqah: { collected: 2500, spent: 500, currentBalance: 2000 },
};

const MOCK_MAKTAB_PAYMENTS = [
  {
    _id: 'tx-zakat',
    type: 'collection',
    fundCategory: 'Zakat',
    contributorName: 'Shujaat Ali',
    contributorType: 'Individual',
    contributionFrequency: 'Monthly',
    amount: 3000,
    paymentDate: '2026-05-01T00:00:00.000Z',
    paymentMethod: 'UPI Transfer',
    senderUpiId: 'shujaat.ali97@ybl',
    transactionRefId: '123456',
    createdAt: '2026-05-01T10:00:00.000Z',
  },
  {
    _id: 'tx-interest',
    type: 'collection',
    fundCategory: 'Interest',
    contributorName: 'Bank Interest Disposal',
    contributorType: 'Organization',
    contributionFrequency: 'One-time',
    amount: 1000,
    paymentDate: '2026-05-02T00:00:00.000Z',
    paymentMethod: 'Bank Transfer',
    bankName: 'SBI',
    createdAt: '2026-05-02T10:00:00.000Z',
  },
];

describe('Maktab fund categories, Dashboard/Zakat breakdown, and word UPI support', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasRole.mockImplementation(() => true);
    localStorage.setItem('token', 'test-token');
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('RecordMaktabCollection lets user select Zakat/Sadaqah/Interest/Other and submit word UPI ID shujaat.ali97@ybl', async () => {
    const fetchMock = jest.fn(async (url: RequestInfo | URL) => {
      const urlStr = String(url);
      if (urlStr.includes('/maktab/contributors')) {
        return { ok: true, json: async () => ({ status: 'success', data: [] }) } as Response;
      }
      return { ok: true, json: async () => ({ status: 'success', data: {} }) } as Response;
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const onSuccess = jest.fn();
    render(<RecordMaktabCollection onSuccess={onSuccess} onClose={jest.fn()} />);

    fireEvent.change(screen.getByPlaceholderText(/start typing contributor name/i), {
      target: { value: 'Shujaat Ali' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Zakat' }));
    fireEvent.change(screen.getByPlaceholderText(/enter amount/i), {
      target: { value: '2500' },
    });
    fireEvent.change(screen.getByDisplayValue('Bank Transfer'), {
      target: { value: 'UPI Transfer' },
    });
    fireEvent.change(screen.getByPlaceholderText(/shujaat\.ali97@ybl/i), {
      target: { value: 'shujaat.ali97@ybl' },
    });
    fireEvent.change(screen.getByPlaceholderText(/min 6 digits/i), {
      target: { value: '123456' },
    });

    fireEvent.click(screen.getByRole('button', { name: /record contribution/i }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
    });

    const postCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/maktab/transaction')) as
      | [string, RequestInit]
      | undefined;
    expect(postCall).toBeDefined();
    const sentBody = postCall![1].body as FormData;
    expect(sentBody.get('fundCategory')).toBe('Zakat');
    expect(sentBody.get('senderUpiId')).toBe('shujaat.ali97@ybl');
  });

  it('RecordMaktabSpending validates per-category balance and submits fundCategory + word UPI ID', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      json: async () => ({ status: 'success', data: {} }),
    }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const onSuccess = jest.fn();
    render(
      <RecordMaktabSpending
        currentBalance={7000}
        categoryBalances={MOCK_MAKTAB_STATS.byCategory}
        onSuccess={onSuccess}
        onClose={jest.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/teacher name/i), {
      target: { value: 'Facility Repair' },
    });

    // Select Interest category (balance ₹500)
    fireEvent.click(screen.getByRole('button', { name: /Interest/i }));
    expect(screen.getByText(/Available Interest balance: ₹500/i)).toBeInTheDocument();

    // Try overspending Interest (₹800 > ₹500 even though total balance is ₹7000)
    fireEvent.change(screen.getByPlaceholderText(/enter amount/i), {
      target: { value: '800' },
    });
    fireEvent.click(screen.getByRole('button', { name: /record spending/i }));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Insufficient Interest balance'));

    // Enter valid amount ₹400 via UPI with word UPI ID
    fireEvent.change(screen.getByPlaceholderText(/enter amount/i), {
      target: { value: '400' },
    });
    fireEvent.change(screen.getByDisplayValue('Cash'), {
      target: { value: 'UPI Transfer' },
    });
    fireEvent.change(screen.getByPlaceholderText(/shujaat\.ali97@ybl/i), {
      target: { value: 'shujaat.ali97@ybl' },
    });
    fireEvent.change(screen.getByPlaceholderText(/min 6 digits/i), {
      target: { value: '987654' },
    });

    fireEvent.click(screen.getByRole('button', { name: /record spending/i }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
    });
    const sentBody = (fetchMock.mock.calls[0][1] as RequestInit).body as FormData;
    expect(sentBody.get('fundCategory')).toBe('Interest');
    expect(sentBody.get('senderUpiId')).toBe('shujaat.ali97@ybl');
  });

  it('MaktabManagement renders category breakdown stats and filters by fund category', async () => {
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const urlStr = String(url);
      if (urlStr.includes('/maktab/stats')) {
        return { ok: true, json: async () => ({ status: 'success', data: MOCK_MAKTAB_STATS }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({ status: 'success', data: { payments: MOCK_MAKTAB_PAYMENTS } }),
      } as Response;
    }) as unknown as typeof fetch;

    render(<MaktabManagement />);

    expect(await screen.findByText('₹2,500')).toBeInTheDocument();
    expect(screen.getByText('₹3,000')).toBeInTheDocument();
    expect(screen.getByText('₹500')).toBeInTheDocument();

    // Filter to Interest only
    fireEvent.click(screen.getByRole('button', { name: /Interest \(1\)/i }));
    expect(screen.queryByText('Shujaat Ali')).not.toBeInTheDocument();
    expect(screen.getAllByText('Bank Interest Disposal').length).toBeGreaterThan(0);
  });

  it('Dashboard FundsManagement shows Maktab fund category breakdown and Combined Zakat', async () => {
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const urlStr = String(url);
      if (urlStr.includes('/zakat/stats/split')) {
        return { ok: true, json: async () => ({ status: 'success', data: MOCK_ZAKAT_SPLIT }) } as Response;
      }
      if (urlStr.includes('/maktab/stats')) {
        return { ok: true, json: async () => ({ status: 'success', data: MOCK_MAKTAB_STATS }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({ status: 'success', data: { payments: [] } }),
      } as Response;
    }) as unknown as typeof fetch;

    render(<FundsManagement />);

    expect(await screen.findByText('Maktab Fund Breakdown')).toBeInTheDocument();
    expect(screen.getByText(/Combined Zakat \(Zakat Fund \+ Maktab Zakat\)/i)).toBeInTheDocument();
    expect(await screen.findByText('₹10,500')).toBeInTheDocument(); // 8000 Zakat Fund + 2500 Maktab Zakat
  });

  it('ZakatCalculator (/zakat page) shows Maktab fund categories overview on Zakat Center and stats on Maktab Center', async () => {
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const urlStr = String(url);
      if (urlStr.includes('/zakat/nisab')) {
        return { ok: false, json: async () => ({}) } as Response;
      }
      if (urlStr.includes('/zakat/stats/split')) {
        return { ok: true, json: async () => ({ status: 'success', data: MOCK_ZAKAT_SPLIT }) } as Response;
      }
      if (urlStr.includes('/maktab/stats')) {
        return { ok: true, json: async () => ({ status: 'success', data: MOCK_MAKTAB_STATS }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({ status: 'success', data: { payments: MOCK_MAKTAB_PAYMENTS } }),
      } as Response;
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter>
        <ZakatCalculator />
      </MemoryRouter>
    );

    // Switch to Zakat Center tab
    fireEvent.click(screen.getByRole('button', { name: /Zakat Center/i }));
    expect(await screen.findByText('Maktab Fund Categories Overview')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText('₹2,500').length).toBeGreaterThanOrEqual(1);
    });

    // Switch to Maktab Center tab via quick button
    fireEvent.click(screen.getByRole('button', { name: /Open Maktab Center/i }));
    expect(await screen.findByText('Maktab Collection Management')).toBeInTheDocument();
    expect(screen.getByText('Total Collected')).toBeInTheDocument();
  });
});
