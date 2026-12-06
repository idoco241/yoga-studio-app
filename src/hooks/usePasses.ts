import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/src/lib/supabase';

export interface PassProduct {
  id: string;
  name: string;
  kind: 'single' | 'punch' | 'unlimited';
  credits: number | null;
  validityDays: number;
  price: number;
}

export interface ClientPass {
  id: string;
  name: string;
  kind: 'single' | 'punch' | 'unlimited';
  creditsTotal: number | null;
  creditsRemaining: number | null;
  expiresAt: Date;
}

export interface LedgerEntry {
  id: string;
  delta: number;
  reason: string;
  note: string | null;
  createdAt: Date;
}

/** Active catalog of passes. */
export function usePassProducts() {
  const [data, setData] = useState<PassProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('pass_products')
      .select('id, name_he, kind, credits, validity_days, price')
      .eq('active', true)
      .order('sort_order')
      .then(({ data: rows, error: err }) => {
        if (cancelled) return;
        if (err) setError(err.message);
        setData((rows ?? []).map((r: any) => ({
          id: r.id,
          name: r.name_he,
          kind: r.kind,
          credits: r.credits,
          validityDays: r.validity_days,
          price: Number(r.price),
        })));
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  return { data, loading, error };
}

/**
 * Passes that can still be used (not expired, lessons left) for one client.
 * RLS lets a client read only their own; staff can read anyone's.
 */
export function useClientPasses(clientId: string | undefined) {
  const [data, setData] = useState<ClientPass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!clientId) return;
    const { data: rows, error: err } = await supabase
      .from('client_passes')
      .select('id, kind, credits_total, credits_remaining, expires_at, pass_products(name_he)')
      .eq('client_id', clientId)
      .gt('expires_at', new Date().toISOString())
      .or('credits_remaining.is.null,credits_remaining.gt.0')
      .order('expires_at');
    if (err) {
      setError(err.message);
    } else {
      setError(null);
      setData((rows ?? []).map((r: any) => ({
        id: r.id,
        name: r.pass_products?.name_he ?? '',
        kind: r.kind,
        creditsTotal: r.credits_total,
        creditsRemaining: r.credits_remaining,
        expiresAt: new Date(r.expires_at),
      })));
    }
    setLoading(false);
  }, [clientId]);

  useEffect(() => { refetch(); }, [refetch]);

  return { data, loading, error, refetch };
}

/** Most recent credit movements for one client. */
export function useLedger(clientId: string | undefined, limit = 30) {
  const [data, setData] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!clientId) return;
    const { data: rows } = await supabase
      .from('credit_ledger')
      .select('id, delta, reason, note, created_at')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
      .limit(limit);
    setData((rows ?? []).map((r: any) => ({
      id: r.id,
      delta: r.delta,
      reason: r.reason,
      note: r.note,
      createdAt: new Date(r.created_at),
    })));
    setLoading(false);
  }, [clientId, limit]);

  useEffect(() => { refetch(); }, [refetch]);

  return { data, loading, refetch };
}

export interface Purchase {
  id: string;
  name: string;
  amount: number;
  paidAt: Date;
  receiptUrl: string | null;
}

/** Paid online orders for one client, with the iCount receipt link. */
export function usePurchases(clientId: string | undefined) {
  const [data, setData] = useState<Purchase[]>([]);

  const refetch = useCallback(async () => {
    if (!clientId) return;
    const { data: rows } = await supabase
      .from('pass_orders')
      .select('id, amount, paid_at, icount_doc_url, pass_products(name_he)')
      .eq('client_id', clientId)
      .eq('status', 'paid')
      .order('paid_at', { ascending: false });
    setData((rows ?? []).map((r: any) => ({
      id: r.id,
      name: r.pass_products?.name_he ?? '',
      amount: Number(r.amount),
      paidAt: new Date(r.paid_at),
      receiptUrl: r.icount_doc_url,
    })));
  }, [clientId]);

  useEffect(() => { refetch(); }, [refetch]);

  return { data, refetch };
}
