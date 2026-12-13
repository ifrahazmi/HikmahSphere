import { useEffect, useState, CSSProperties } from 'react';

export interface MobileModalViewport {
  height: number;
  offsetTop: number;
}

const MOBILE_BREAKPOINT_PX = 640;

export const readMobileModalViewport = (): MobileModalViewport | null => {
  if (typeof window === 'undefined' || window.innerWidth >= MOBILE_BREAKPOINT_PX) {
    return null;
  }

  const vv = window.visualViewport;
  if (!vv || !Number.isFinite(vv.height) || vv.height <= 0) {
    return null;
  }

  return {
    height: Math.round(vv.height),
    offsetTop: Math.max(0, Math.round(vv.offsetTop || 0)),
  };
};

export const useMobileModalViewport = (isOpen: boolean): CSSProperties | undefined => {
  const [viewport, setViewport] = useState<MobileModalViewport | null>(null);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
      setViewport(null);
      return;
    }

    let rafId: number | null = null;
    const syncViewport = () => {
      setViewport(readMobileModalViewport());
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncViewport();
      });
    };

    syncViewport();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleSync);
    vv?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
    };
  }, [isOpen]);

  if (!viewport) {
    return undefined;
  }

  return {
    top: `${viewport.offsetTop}px`,
    bottom: 'auto',
    height: `${viewport.height}px`,
  };
};
