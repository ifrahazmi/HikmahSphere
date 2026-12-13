import React from 'react';
import { createPortal } from 'react-dom';
import { MapPin, X, ShieldAlert, Search, RefreshCw } from 'lucide-react';

export interface LocationPermissionModalProps {
  isOpen: boolean;
  isBlockedByBrowser?: boolean;
  isRequesting?: boolean;
  errorMessage?: string | null;
  onAllow: () => void;
  onDeny: () => void;
  onSearchCity?: () => void;
}

const LocationPermissionModal: React.FC<LocationPermissionModalProps> = ({
  isOpen,
  isBlockedByBrowser = false,
  isRequesting = false,
  errorMessage,
  onAllow,
  onDeny,
  onSearchCity,
}) => {
  if (!isOpen) {
    return null;
  }

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-permission-modal-title"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:px-6 sm:py-4 overflow-hidden overscroll-contain"
    >
      <div
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
        onClick={onDeny}
        aria-hidden="true"
      />
      <div
        className="relative w-full min-w-0 max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 px-5 sm:px-6 py-4 sm:py-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 rounded-2xl bg-white/15 p-2.5">
                {isBlockedByBrowser ? (
                  <ShieldAlert className="h-6 w-6 text-amber-200" />
                ) : (
                  <MapPin className="h-6 w-6" />
                )}
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-100">
                  Prayer Location
                </p>
                <h2
                  id="location-permission-modal-title"
                  className="mt-1 text-xl font-bold leading-tight"
                >
                  {isBlockedByBrowser
                    ? 'Allow Location in Browser'
                    : 'Allow Location Access'}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDeny}
              className="rounded-lg p-1 text-white/80 transition hover:bg-white/10 hover:text-white"
              aria-label="Close location permission popup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain space-y-4 px-5 sm:px-6 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {isBlockedByBrowser ? (
            <>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-950">
                <p className="font-semibold">Location permission was previously denied in your browser.</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-900">
                  Browsers require you to re-enable site location permission before allowing automatic GPS detection again:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-900">
                  <li>
                    <strong>Chrome / Edge (Desktop &amp; Android):</strong> Tap the lock or site settings icon next to the URL, set <strong>Location</strong> to <strong>Allow</strong>, then click <strong>Allow Location</strong> below.
                  </li>
                  <li>
                    <strong>iPhone / Safari / PWA:</strong> Open <strong>Settings &rarr; Privacy &amp; Security &rarr; Location Services &rarr; Safari Websites</strong> (or Website Settings &rarr; Location &rarr; Allow).
                  </li>
                </ul>
              </div>
              {errorMessage && (
                <p className="text-xs font-medium text-rose-600">{errorMessage}</p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm leading-6 text-gray-700">
                Allow HikmahSphere to access your location to show accurate Prayer Times, Qibla direction, and nearby mosques for your city.
              </p>
              <ul className="space-y-2 text-sm text-gray-600">
                <li className="flex items-start gap-2.5">
                  <span className="mt-2 h-2 w-2 flex-none rounded-full bg-emerald-500" />
                  <span>Saved securely to your account so you won&apos;t be asked again on every visit.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-2 h-2 w-2 flex-none rounded-full bg-emerald-500" />
                  <span>Quietly checks every 2 hours so prayer times update automatically when you travel.</span>
                </li>
              </ul>
              {errorMessage && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errorMessage}
                </p>
              )}
            </>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={onDeny}
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
            >
              Deny
            </button>
            {onSearchCity && (
              <button
                type="button"
                onClick={onSearchCity}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                <Search className="h-4 w-4" />
                Search city
              </button>
            )}
            <button
              type="button"
              onClick={onAllow}
              disabled={isRequesting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:from-emerald-700 hover:to-teal-700 disabled:cursor-wait disabled:opacity-70"
            >
              {isRequesting && <RefreshCw className="h-4 w-4 animate-spin" />}
              {isBlockedByBrowser ? 'Allow Location / Try Again' : 'Allow Location'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export default LocationPermissionModal;

