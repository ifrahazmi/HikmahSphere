import '@testing-library/jest-dom';
import React from 'react';
import { render, act } from '@testing-library/react';
import { readMobileModalViewport, useMobileModalViewport } from './useMobileModalViewport';

const TestModalWrapper: React.FC<{ isOpen: boolean }> = ({ isOpen }) => {
  const style = useMobileModalViewport(isOpen);
  return <div data-testid="modal-backdrop" style={style} />;
};

describe('useMobileModalViewport', () => {
  const originalInnerWidth = window.innerWidth;
  const originalVisualViewport = (window as any).visualViewport;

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
    jest.restoreAllMocks();
  });

  it('returns null when viewport is desktop-sized or visualViewport is unavailable', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1024 });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: { height: 700, offsetTop: 0, addEventListener: jest.fn(), removeEventListener: jest.fn() },
    });
    expect(readMobileModalViewport()).toBeNull();

    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: undefined });
    expect(readMobileModalViewport()).toBeNull();
  });

  it('tracks visualViewport height and offsetTop on mobile viewports when open', () => {
    const listeners: Record<string, Array<() => void>> = {};
    const mockVv = {
      height: 740,
      offsetTop: 0,
      addEventListener: jest.fn((event: string, cb: () => void) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(cb);
      }),
      removeEventListener: jest.fn(),
    };

    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: mockVv });
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    const { getByTestId, rerender, unmount } = render(<TestModalWrapper isOpen={true} />);
    const backdrop = getByTestId('modal-backdrop');
    expect(backdrop).toHaveStyle({ top: '0px', height: '740px' });

    act(() => {
      mockVv.height = 410;
      mockVv.offsetTop = 24;
      listeners.resize?.forEach((cb) => cb());
    });
    expect(backdrop).toHaveStyle({ top: '24px', height: '410px' });

    rerender(<TestModalWrapper isOpen={false} />);
    expect(backdrop.style.height).toBe('');

    unmount();
    expect(mockVv.removeEventListener).toHaveBeenCalled();
  });
});
