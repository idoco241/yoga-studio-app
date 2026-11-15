import { useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from '@/src/lib/supabase';
import type { Translations } from '@/src/i18n';

export interface Balance {
  /** Lessons left across all active class cards */
  credits: number;
  /** End of the active unlimited pass, if any */
  unlimitedUntil: Date | null;
  /** Soonest expiry among cards that still have lessons */
  nextExpiry: Date | null;
  /** Hours before class start until which a cancellation returns the credit */
  cancelCutoffHours: number;
}

export const EMPTY_BALANCE: Balance = {
  credits: 0,
  unlimitedUntil: null,
  nextExpiry: null,
  cancelCutoffHours: 12,
};

export function toBalance(row: any): Balance {
  return {
    credits: row?.credits ?? 0,
    unlimitedUntil: row?.unlimited_until ? new Date(row.unlimited_until) : null,
    nextExpiry: row?.next_expiry ? new Date(row.next_expiry) : null,
    cancelCutoffHours: row?.cancel_cutoff_hours ?? 12,
  };
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });
}

export function hasActivePass(b: Balance): boolean {
  return b.credits > 0 || b.unlimitedUntil !== null;
}

/** One-line summary, e.g. "Unlimited until 14.12.26" or "7 lessons left". */
export function balanceLabel(b: Balance, t: Translations): string {
  if (b.unlimitedUntil) return t.unlimitedUntil(formatDate(b.unlimitedUntil));
  if (b.credits > 0) return t.lessonsLeft(b.credits);
  return t.noActivePass;
}

/** Whether cancelling a class that starts at `scheduledAt` right now returns the credit. */
export function isRefundable(scheduledAt: Date, cutoffHours: number): boolean {
  return scheduledAt.getTime() - Date.now() >= cutoffHours * 3_600_000;
}

/** Current user's balance; refreshes whenever the screen regains focus. */
export function useBalance() {
  const [data, setData] = useState<Balance>(EMPTY_BALANCE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const { data: rows, error: err } = await supabase.rpc('get_my_balance');
    if (err) {
      setError(err.message);
    } else {
      setError(null);
      setData(toBalance(rows?.[0]));
    }
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  return { data, loading, error, refetch };
}
