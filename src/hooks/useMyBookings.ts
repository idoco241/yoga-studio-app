import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

export interface MyBooking {
  id: string;
  classId: string;
  status: 'confirmed' | 'waitlist';
  title: string;
  instructor: string;
  scheduledAt: Date;
  durationMinutes: number;
  /** Marked by staff on the roster (false also means "not marked yet") */
  attended: boolean;
}

export function useMyBookings() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [data, setData] = useState<MyBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);

    const { data: rows, error: err } = await supabase
      .from('bookings')
      .select(`
        id, class_id, status, attended,
        classes(title, scheduled_at, duration_minutes,
          profiles!instructor_id(display_name))
      `)
      // RLS lets staff read every booking, so always scope to the signed-in user
      .eq('client_id', userId)
      .in('status', ['confirmed', 'waitlist'])
      .order('created_at', { ascending: false });

    if (err) { setError(err.message); setLoading(false); return; }

    const bookings: MyBooking[] = (rows ?? []).map((row: any) => ({
      id: row.id,
      classId: row.class_id,
      status: row.status,
      title: row.classes?.title ?? '',
      instructor: row.classes?.profiles?.display_name ?? '',
      scheduledAt: new Date(row.classes?.scheduled_at),
      durationMinutes: row.classes?.duration_minutes ?? 0,
      attended: row.attended === true,
    })).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());

    setData(bookings);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  return { data, loading, error, refetch: load };
}
