import { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { PillButton, Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale, type Translations } from '@/src/i18n';
import { useMyBookings, type MyBooking } from '@/src/hooks/useMyBookings';
import { supabase } from '@/src/lib/supabase';
import { useBalance, isRefundable } from '@/src/hooks/useBalance';
import { formatDateTime } from '@/src/lib/format';

/** Past bookings shown before "Show all" */
const PAST_PREVIEW = 5;

function UpcomingCard({ booking, t, onCancel, onViewClass }: {
  booking: MyBooking;
  t: Translations;
  onCancel: () => void;
  onViewClass: () => void;
}) {
  const isWaitlist = booking.status === 'waitlist';
  return (
    <Card style={styles.bookingCard}>
      <View style={styles.cardHeader}>
        <Text style={styles.bookingName}>{booking.title}</Text>
        <View style={[styles.statusBadge, isWaitlist && styles.statusBadgeMuted]}>
          <Text style={[styles.statusText, isWaitlist && styles.statusTextMuted]}>
            {isWaitlist ? t.waitlist : t.confirmed}
          </Text>
        </View>
      </View>
      <Text style={styles.bookingMeta}>{formatDateTime(booking.scheduledAt)}</Text>
      <Text style={styles.bookingMeta}>{t.with(booking.instructor)}</Text>

      <View style={styles.actions}>
        <PillButton variant="outline" size="sm" style={{ flex: 1 }} onPress={onCancel}>
          {t.cancel}
        </PillButton>
        <PillButton size="sm" style={{ flex: 1 }} onPress={onViewClass}>
          {t.details}
        </PillButton>
      </View>
    </Card>
  );
}

function PastRow({ booking, t, onPress }: { booking: MyBooking; t: Translations; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.pastRow} activeOpacity={0.7} onPress={onPress}>
      <View style={styles.pastBody}>
        <Text style={styles.pastName}>{booking.title}</Text>
        <Text style={styles.pastMeta}>
          {formatDateTime(booking.scheduledAt)} · {t.with(booking.instructor)}
        </Text>
      </View>
      {booking.attended && (
        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>{t.attended}</Text>
        </View>
      )}
      <Icon name="chevron-right" size={16} color={colors.fgMuted} />
    </TouchableOpacity>
  );
}

export default function BookingsScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { data: bookings, loading, error, refetch } = useMyBookings();
  const { data: balance } = useBalance();
  const [now, setNow] = useState(() => Date.now());
  const [showAllPast, setShowAllPast] = useState(false);

  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    refetch();
  }, [refetch]));

  // Bookings arrive sorted by class time, soonest first.
  // A class counts as past once it has started (it can no longer be cancelled).
  const upcoming = bookings.filter((b) => b.scheduledAt.getTime() > now);
  // Waitlist entries for a class that already happened never got a spot, so they aren't history
  const past = bookings
    .filter((b) => b.scheduledAt.getTime() <= now && b.status === 'confirmed')
    .reverse();
  const visiblePast = showAllPast ? past : past.slice(0, PAST_PREVIEW);

  const openClass = (b: MyBooking) => router.push(`/class/${b.classId}` as any);

  async function handleCancel(booking: MyBooking) {
    const confirmed = await new Promise<boolean>((resolve) => {
      // Tell the client up front whether the lesson credit comes back
      const consequence = booking.status === 'waitlist'
        ? t.cancelWaitlist
        : isRefundable(booking.scheduledAt, balance.cancelCutoffHours)
          ? t.cancelRefund
          : t.cancelForfeit(balance.cancelCutoffHours);
      Alert.alert(
        t.cancelBookingTitle,
        `${booking.title}\n\n${consequence}`,
        [
          { text: 'No',  style: 'cancel',      onPress: () => resolve(false) },
          { text: 'Yes', style: 'destructive', onPress: () => resolve(true)  },
        ]
      );
    });
    if (!confirmed) return;

    const { error: err } = await supabase.rpc('cancel_booking', { p_booking_id: booking.id });
    if (err) {
      Alert.alert('Error', err.message);
    } else {
      refetch();
    }
  }

  return (
    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.bookingsTitle}</Text>
      </View>

      <View style={styles.list}>
        {loading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}

        {!loading && error && (
          <View style={styles.center}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {!loading && !error && (
          <>
            {/* Upcoming — what the client needs to act on */}
            <Text style={styles.sectionLabel}>{t.upcoming}</Text>
            {upcoming.length === 0 ? (
              <Card style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Icon name="calendar" size={28} color={colors.fgMuted} />
                </View>
                <Text style={styles.emptyTitle}>{past.length ? t.noUpcoming : t.noBookings}</Text>
                <Text style={styles.emptySub}>{t.noBookingsSub}</Text>
                <PillButton onPress={() => router.navigate('/(tabs)/classes' as any)}>
                  {t.browseClasses}
                </PillButton>
              </Card>
            ) : (
              upcoming.map((b) => (
                <UpcomingCard
                  key={b.id}
                  booking={b}
                  t={t}
                  onCancel={() => handleCancel(b)}
                  onViewClass={() => openClass(b)}
                />
              ))
            )}

            {/* Past — history only, no actions */}
            {past.length > 0 && (
              <>
                <Text style={[styles.sectionLabel, styles.sectionGap]}>{t.past}</Text>
                <Card style={styles.pastCard}>
                  {visiblePast.map((b, i) => (
                    <View key={b.id}>
                      {i > 0 && <View style={styles.divider} />}
                      <PastRow booking={b} t={t} onPress={() => openClass(b)} />
                    </View>
                  ))}
                </Card>
                {past.length > PAST_PREVIEW && (
                  <TouchableOpacity style={styles.showMore} onPress={() => setShowAllPast((v) => !v)}>
                    <Text style={styles.showMoreText}>
                      {showAllPast ? t.showLess : t.showAllPast(past.length)}
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  header: {
    padding: spacing[6],
    paddingTop: 80,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: fontSize['3xl'],
    color: colors.fg,
    lineHeight: 36,
  },
  list: { padding: spacing[6] },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  errorText: { fontSize: fontSize.sm, color: colors.fgMuted },
  sectionLabel: {
    fontFamily: fonts.sansMd,
    fontSize: 12,
    color: colors.fgMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: spacing[2],
  },
  sectionGap: { marginTop: spacing[5] },
  // empty state
  empty: { padding: spacing[8], alignItems: 'center' },
  emptyIcon: {
    width: 64, height: 64,
    borderRadius: radii.full,
    backgroundColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[4],
  },
  emptyTitle: { fontFamily: fonts.sansMd, fontSize: 17, color: colors.fg, marginBottom: spacing[2], textAlign: 'center' },
  emptySub: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center', marginBottom: spacing[5] },
  // upcoming card
  bookingCard: { padding: spacing[4], marginBottom: spacing[3] },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 4 },
  bookingName: { fontFamily: fonts.sansMd, fontSize: 16, color: colors.fg, flex: 1, marginRight: spacing[2] },
  statusBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  statusBadgeMuted: { backgroundColor: colors.muted },
  statusText: { fontSize: 10, fontFamily: fonts.sansMd, color: colors.primary },
  statusTextMuted: { color: colors.fgMuted },
  bookingMeta: { fontSize: fontSize.sm, color: colors.fgMuted, lineHeight: 22 },
  actions: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  // past list
  pastCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  pastRow: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[2] },
  pastBody: { flex: 1 },
  pastName: { fontSize: 15, color: colors.fgMuted },
  pastMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  showMore: { paddingVertical: spacing[3], alignItems: 'center' },
  showMoreText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
});
