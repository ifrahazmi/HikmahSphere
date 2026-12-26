import { Link } from 'react-router-dom';
import { ArrowRightIcon, MoonIcon } from '@heroicons/react/24/outline';
import { useHomePrayer } from '../../hooks/useHomePrayer';

function countdown(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
}

export default function HomePrayerSummary({ userId }: { userId?: string }) {
  const { prayer, now, zone, location, error, hijri, hijriError } = useHomePrayer(userId);
  const time = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' });
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'full' });
  const city = location?.city;
  return (
    <section aria-label="Prayer times" className="mb-8 max-w-3xl rounded-2xl border border-emerald-200/25 bg-emerald-950/60 p-4 shadow-xl shadow-black/10 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <h2 className="flex items-center gap-2 font-semibold text-emerald-100">
          <MoonIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-300" />
          {city && city !== 'Unknown' ? `Prayer times · ${city}` : 'Prayer times'}
        </h2>
        <Link to="/prayers" className="inline-flex items-center gap-1 font-semibold text-emerald-200 hover:underline">
          {location === null ? 'Set location' : 'Full schedule'}
          <ArrowRightIcon aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
      {prayer ? (
        <div className="my-4 grid gap-4 sm:grid-cols-3 sm:items-center">
          <div>
            <p className="text-sm text-emerald-100">Now</p>
            <p className="text-2xl font-semibold">{prayer.current || 'Between prayers'}</p>
            {prayer.start && <p>From {time.format(prayer.start)}</p>}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-3 sm:col-span-2 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            <div>
              <p className="text-sm text-emerald-100">Next prayer</p>
              <p className="text-xl font-semibold">{prayer.next}</p>
              {prayer.target && <p>{time.format(prayer.target)}</p>}
            </div>
            {prayer.target && (
              <div className="text-right">
                <p className="text-sm text-emerald-100">Time left</p>
                <p role="timer" aria-label={`Time until ${prayer.next}`} className="text-2xl font-semibold tabular-nums text-emerald-300 sm:text-3xl">
                  {countdown(prayer.target - now)}
                </p>
              </div>
            )}
          </div>
        </div>
      ) : !error && (
        <p className="my-4" data-hs-prayer-empty="">
          {location === null ? 'Set your location to see local prayer times and the Hijri date.' : 'Loading prayer times…'}
        </p>
      )}
      {error && !prayer && <p className="my-4">Some prayer times are unavailable. Check the full schedule.</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-white/15 pt-3 text-emerald-50">
        <span className="text-sm">{date.format(now)}</span>
        {hijri && <span lang="ur" dir="rtl" className="text-lg leading-loose">{hijri}</span>}
        {hijriError && <span className="text-sm">Hijri date unavailable</span>}
      </div>
    </section>
  );
}
