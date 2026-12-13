import '@testing-library/jest-dom';
import React from 'react';
import { render } from '@testing-library/react';
import RecordCollection from './RecordCollection';
import RecordSpending from './RecordSpending';
import RecordMaktabCollection from '../Maktab/RecordMaktabCollection';
import RecordMaktabSpending from '../Maktab/RecordMaktabSpending';
import AccountRecoveryModal from '../AccountRecoveryModal';
import ForcePasswordChangeModal from '../ForcePasswordChangeModal';
import { EMPTY_MAKTAB_BY_CATEGORY } from '../../utils/maktabCategories';

const mockUseAuth = jest.fn();

jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
  },
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe('Mobile popup & date input containment', () => {
  const originalInnerWidth = window.innerWidth;
  const originalVisualViewport = (window as any).visualViewport;

  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      passwordChangeRequired: true,
      completePasswordChange: jest.fn(),
    });
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 375,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: {
        height: 430,
        offsetTop: 0,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: originalVisualViewport,
    });
    jest.clearAllMocks();
  });

  it('constrains date inputs and modal viewport height across Zakat & Maktab entry popups', () => {
    const zakatBalances = { zakat: 5000, sadaqah: 2000 };

    const views = [
      render(<RecordCollection onClose={jest.fn()} />),
      render(<RecordSpending purposeBalances={zakatBalances} onClose={jest.fn()} />),
      render(<RecordMaktabCollection onClose={jest.fn()} />),
      render(
        <RecordMaktabSpending
          currentBalance={5000}
          categoryBalances={EMPTY_MAKTAB_BY_CATEGORY}
          onClose={jest.fn()}
        />
      ),
    ];

    views.forEach(({ container, unmount }) => {
      const overlay = container.firstElementChild as HTMLElement;
      expect(overlay).toHaveStyle({ top: '0px', height: '430px' });

      const dateInput = container.querySelector('input[type="date"]') as HTMLInputElement;
      expect(dateInput).toBeInTheDocument();
      expect(dateInput).toHaveClass('w-full', 'min-w-0', 'max-w-full', 'box-border', 'overflow-hidden');
      expect(dateInput.parentElement).toHaveClass('min-w-0');

      const scrollBody = container.querySelector('form > div.overflow-y-auto') as HTMLElement;
      expect(scrollBody).toHaveClass('min-h-0', 'flex-1', 'overflow-x-hidden');
      unmount();
    });
  });

  it('keeps AccountRecoveryModal and ForcePasswordChangeModal scrollable and bounded on mobile keyboards', () => {
    const recovery = render(<AccountRecoveryModal open={true} onClose={jest.fn()} />);
    const recoveryOverlay = recovery.container.firstElementChild as HTMLElement;
    expect(recoveryOverlay).toHaveStyle({ top: '0px', height: '430px' });
    const recoveryDialog = recovery.getByRole('dialog');
    expect(recoveryDialog).toHaveClass('flex', 'flex-col', 'overflow-hidden', 'min-w-0');
    recovery.unmount();

    const forcePwd = render(<ForcePasswordChangeModal />);
    const forceOverlay = forcePwd.container.firstElementChild as HTMLElement;
    expect(forceOverlay).toHaveStyle({ top: '0px', height: '430px' });
    const forceDialog = forcePwd.getByRole('dialog');
    expect(forceDialog).toHaveClass('flex', 'flex-col', 'overflow-y-auto', 'overflow-x-hidden', 'min-w-0');
    forcePwd.unmount();
  });
});
