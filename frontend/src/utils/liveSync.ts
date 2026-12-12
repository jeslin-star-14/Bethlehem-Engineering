import { useEffect, useRef } from 'react';
import { getServerClockOffsetMs } from '../api/client';

export const LIVE_REFRESH_EVENT = 'bethlehem:live-refresh';
export const PORTAL_TIMEZONE = 'Asia/Kolkata';

export function getSynchronizedNow(): Date {
  return new Date(Date.now() + getServerClockOffsetMs());
}

export function formatIstClock(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: PORTAL_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

export function triggerLivePageRefresh(): void {
  window.dispatchEvent(new CustomEvent(LIVE_REFRESH_EVENT));
}

/**
 * Silently refreshes live section data on mount, staggered jittered intervals
 * (preventing 1,000-user stampedes at scheduled times like 6:00 PM),
 * focus/visibility resume, and in-page manual refresh — without page reload.
 */
export function useLiveAutoRefresh(
  fetchLatest: () => void,
  {
    enabled = true,
    intervalMs = 12000,
  }: {
    enabled?: boolean;
    intervalMs?: number;
  } = {}
): void {
  const callbackRef = useRef(fetchLatest);
  callbackRef.current = fetchLatest;

  useEffect(() => {
    if (!enabled) return;

    const run = () => {
      if (document.visibilityState === 'visible') {
        callbackRef.current();
      }
    };

    callbackRef.current();

    // Spread requests across a ~3.5s random client window for high-concurrency slots
    const jitter = Math.floor(Math.random() * 3500);
    const timerId = window.setInterval(run, intervalMs + jitter);

    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', run);
    window.addEventListener(LIVE_REFRESH_EVENT, run);

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener(LIVE_REFRESH_EVENT, run);
    };
  }, [enabled, intervalMs]);
}
