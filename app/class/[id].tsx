import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Alert, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { classImageSource } from '@/src/lib/classImages';
import { PillButton, Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { supabase } from '@/src/lib/supabase';
import { useBalance, isRefundable } from '@/src/hooks/useBalance';
import { useAuth } from '@/src/lib/auth';

interface ClassDetail {
  id: string;
  title: string;
  description: string | null;
  category: string;
  imageUrl: string | null;
  scheduledAt: Date;
  durationMinutes: number;
  maxCapacity: number;
  instructorName: string;
  confirmedCount: number;
  myBookingId: string | null;
  myBookingStatus: 'confirmed' | 'waitlist' | 'cancelled' | null;
}

function formatDateTime(date: Date): string {
  return date.toLocaleString('he-IL', {
    weekday: 'long', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

export default function ClassDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  // Staff don't book; they manage the roster
  const isStaff = profile?.role === 'owner' || profile?.role === 'instructor';
  const { t } = useLocale();
  const insets = useSafeAreaInsets();

  const [cls, setCls] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  // Captured once: render must stay pure, and the server re-checks start time anyway
  const [openedAt] = useState(() => Date.now());
  const { data: balance, loading: balanceLoading, refetch: refetchBalance } = useBalance();

  function applyRow(row: any) {
    setCls({
      id: row.id,
      title: row.title,
      description: row.description ?? null,
      category: row.category,
      imageUrl: row.image_url ?? null,
      scheduledAt: new Date(row.scheduled_at),
      durationMinutes: row.duration_minutes,
      maxCapacity: row.max_capacity,
      instructorName: row.instructor_name ?? '',
      confirmedCount: row.confirmed_count ?? 0,
      myBookingId: row.my_booking_id ?? null,
      myBookingStatus: row.my_booking_status ?? null,
    });
  }

  const fetchClass = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    const { data, error } = await supabase.rpc('get_class_by_id', { p_class_id: id });
    if (!error && data && data.length > 0) applyRow(data[0]);
    if (showSpinner) setLoading(false);
  }, [id]);

  useEffect(() => {
    setLoading(true);
    fetchClass(false).then(() => setLoading(false));
  }, [fetchClass]);

  async function handleBook() {
    if (!cls) return;
    setBooking(true);
    const { data, error } = await supabase.rpc('book_class', { p_class_id: cls.id });
    if (error) {
      setBooking(false);
      // Balance on screen was stale (pass expired or used elsewhere) — send them to buy one
      if (error.message.includes('no_credits')) {
        refetchBalance();
        router.push('/passes' as any);
        return;
      }
      Alert.alert('Error', error.message);
      return;
    }
    const status = data as 'confirmed' | 'waitlist';
    // Optimistic update — count and badge change instantly
    setCls((prev) => prev ? {
      ...prev,
      confirmedCount: status === 'confirmed' ? prev.confirmedCount + 1 : prev.confirmedCount,
      myBookingStatus: status,
    } : null);
    setBooking(false);
    // Silent background refresh to get the real booking ID
    fetchClass();
    refetchBalance();
  }

  async function handleCancel() {
    if (!cls?.myBookingId) return;

    // Tell the client up front whether the lesson credit comes back
    const consequence = cls.myBookingStatus === 'waitlist'
      ? t.cancelWaitlist
      : isRefundable(cls.scheduledAt, balance.cancelCutoffHours)
        ? t.cancelRefund
        : t.cancelForfeit(balance.cancelCutoffHours);
    const confirmed = await new Promise<boolean>((resolve) => {
      Alert.alert(t.cancelBookingTitle, consequence, [
        { text: 'No',  style: 'cancel',      onPress: () => resolve(false) },
        { text: 'Yes', style: 'destructive', onPress: () => resolve(true)  },
      ]);
    });
    if (!confirmed) return;

    const wasConfirmed = cls.myBookingStatus === 'confirmed';
    setBooking(true);
    const { error } = await supabase.rpc('cancel_booking', { p_booking_id: cls.myBookingId });
    if (error) {
      setBooking(false);
      Alert.alert('Error', error.message);
      return;
    }
    // Optimistic update
    setCls((prev) => prev ? {
      ...prev,
      confirmedCount: wasConfirmed ? Math.max(0, prev.confirmedCount - 1) : prev.confirmedCount,
      myBookingStatus: null,
      myBookingId: null,
    } : null);
    setBooking(false);
    fetchClass();
    refetchBalance();
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!cls) {
    return (
      <View style={styles.centered}>
        <Text style={styles.notFound}>Class not found</Text>
      </View>
    );
  }

  const isFull = cls.confirmedCount >= cls.maxCapacity;
  const alreadyBooked = cls.myBookingStatus === 'confirmed' || cls.myBookingStatus === 'waitlist';

  // What booking this class would cost. The server re-checks; this is for display.
  const coveredByUnlimited = balance.unlimitedUntil !== null && balance.unlimitedUntil >= cls.scheduledAt;
  const canPay = coveredByUnlimited || balance.credits > 0;
  const hasStarted = cls.scheduledAt.getTime() <= openedAt;

  const topPad = insets.top + spacing[4];
  const bottomPad = (Platform.OS === 'android' ? insets.bottom : 0) + spacing[6];

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={{ paddingBottom: bottomPad }}
      showsVerticalScrollIndicator={false}
    >
      {/* Back button */}
      <TouchableOpacity style={[styles.back, { paddingTop: topPad }]} onPress={() => router.back()}>
        <Icon name="chevron-left" size={22} color={colors.fg} />
        <Text style={styles.backLabel}>Back</Text>
      </TouchableOpacity>

      {/* Class picture (chosen by staff in the class form) */}
      {(() => {
        const source = classImageSource(cls.imageUrl);
        return source
          ? <Image source={source} style={styles.hero} contentFit="cover" transition={150} />
          : <View style={styles.hero} />;
      })()}

      <View style={styles.body}>
        {/* Category pill */}
        <View style={styles.categoryPill}>
          <Text style={styles.categoryText}>{cls.category}</Text>
        </View>

        <Text style={styles.title}>{cls.title}</Text>

        {cls.description ? (
          <Text style={styles.description}>{cls.description}</Text>
        ) : null}

        {/* Meta cards */}
        <Card style={styles.metaCard}>
          <MetaRow icon="calendar" label={formatDateTime(cls.scheduledAt)} />
          <MetaRow icon="time" label={`${cls.durationMinutes} min`} />
          <MetaRow icon="person" label={cls.instructorName} last />
        </Card>

        {/* Capacity */}
        <View style={styles.capacityRow}>
          <Icon name="users" size={16} color={colors.fgMuted} />
          <Text style={styles.capacityText}>
            {cls.confirmedCount}/{cls.maxCapacity}
            {isFull ? ' — Full' : ''}
          </Text>
        </View>

        {/* Booking status / action */}
        {alreadyBooked ? (
          <View style={styles.bookedBox}>
            <Icon
              name={cls.myBookingStatus === 'waitlist' ? 'time' : 'checkmark-circle'}
              size={20}
              color={cls.myBookingStatus === 'waitlist' ? colors.gold : colors.primary}
            />
            <Text style={styles.bookedText}>
              {cls.myBookingStatus === 'waitlist' ? "You're on the waitlist" : "You're registered"}
            </Text>
          </View>
        ) : null}

        {/* Cost of booking — only relevant before the client has booked */}
        {!alreadyBooked && !hasStarted && !balanceLoading ? (
          <View style={styles.costRow}>
            <Icon name="ticket-outline" size={16} color={canPay ? colors.primary : colors.fgMuted} />
            <Text style={[styles.costText, !canPay && styles.costTextMuted]}>
              {coveredByUnlimited
                ? t.coveredByUnlimited
                : canPay
                  ? t.usesOneLesson(balance.credits)
                  : t.needPassToBook}
            </Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          {isStaff ? (
            <PillButton size="lg" fullWidth variant="outline" onPress={() => router.push(`/roster/${id}` as any)}>
              {t.roster}
            </PillButton>
          ) : hasStarted ? null : !alreadyBooked ? (
            canPay || balanceLoading ? (
              <PillButton
                size="lg"
                fullWidth
                onPress={handleBook}
                disabled={booking || balanceLoading}
              >
                {booking ? 'Processing...' : isFull ? 'Join Waitlist' : t.book}
              </PillButton>
            ) : (
              <PillButton size="lg" fullWidth onPress={() => router.push('/passes' as any)}>
                {t.buyPass}
              </PillButton>
            )
          ) : (
            <PillButton
              size="lg"
              fullWidth
              variant="outline"
              onPress={handleCancel}
              disabled={booking}
            >
              {booking ? 'Processing...' : t.cancel}
            </PillButton>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function MetaRow({ icon, label, last }: { icon: string; label: string; last?: boolean }) {
  return (
    <View style={[styles.metaRow, !last && styles.metaRowBorder]}>
      <Icon name={icon as any} size={16} color={colors.fgMuted} />
      <Text style={styles.metaLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  notFound: { fontSize: fontSize.sm, color: colors.fgMuted },

  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[3],
  },
  backLabel: { fontFamily: fonts.sans, fontSize: fontSize.sm, color: colors.fg },

  hero: {
    height: 200,
    backgroundColor: '#D3C2A4',
    marginHorizontal: spacing[6],
    borderRadius: radii.md,
    overflow: 'hidden',
  },

  body: { padding: spacing[6] },

  categoryPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing[3],
    paddingVertical: 4,
    borderRadius: radii.full,
    marginBottom: spacing[3],
    marginTop: spacing[4],
  },
  categoryText: { fontFamily: fonts.sansMd, fontSize: 11, color: colors.primary },

  title: {
    fontFamily: fonts.serif,
    fontSize: fontSize['3xl'],
    color: colors.fg,
    lineHeight: 40,
    marginBottom: spacing[3],
  },
  description: {
    fontSize: fontSize.sm,
    color: colors.fgMuted,
    lineHeight: 22,
    marginBottom: spacing[4],
  },

  metaCard: { padding: 0, marginBottom: spacing[4], overflow: 'hidden' },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[4],
  },
  metaRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  metaLabel: { fontSize: fontSize.sm, color: colors.fg, flex: 1 },

  capacityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginBottom: spacing[5],
  },
  capacityText: { fontSize: fontSize.sm, color: colors.fgMuted },

  bookedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.muted,
    padding: spacing[3],
    borderRadius: radii.md,
    marginBottom: spacing[3],
  },
  bookedText: { fontSize: fontSize.sm, color: colors.fg, flex: 1 },

  costRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginBottom: spacing[3],
  },
  costText: { fontSize: fontSize.sm, color: colors.fg, flex: 1 },
  costTextMuted: { color: colors.fgMuted },

  actions: { gap: spacing[3] },
});
