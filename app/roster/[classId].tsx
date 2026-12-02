import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale, type Translations } from '@/src/i18n';
import { useRoster, type RosterEntry } from '@/src/hooks/useRoster';
import { supabase } from '@/src/lib/supabase';

function formatDateTime(date: Date): string {
  return date.toLocaleString('he-IL', {
    weekday: 'long', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function ParticipantRow({ entry, t }: { entry: RosterEntry; t: Translations }) {
  const isWaitlist = entry.status === 'waitlist';
  return (
    <View style={styles.row}>
      <Text style={styles.clientName}>{entry.clientName}</Text>
      <View style={[styles.statusBadge, isWaitlist && styles.statusBadgeWaitlist]}>
        <Text style={[styles.statusText, isWaitlist && styles.statusTextWaitlist]}>
          {isWaitlist ? t.waitlist : t.confirmed}
        </Text>
      </View>
    </View>
  );
}

export default function RosterScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { data: roster, loading, error } = useRoster(classId);

  // Class title + date fetched via existing RPC
  const [classInfo, setClassInfo] = useState<{ title: string; scheduledAt: Date } | null>(null);

  useEffect(() => {
    supabase.rpc('get_class_by_id', { p_class_id: classId }).then(({ data }) => {
      if (data && data.length > 0) {
        setClassInfo({ title: data[0].title, scheduledAt: new Date(data[0].scheduled_at) });
      }
    });
  }, [classId]);

  const confirmed = roster.filter((r) => r.status === 'confirmed');
  const waitlist = roster.filter((r) => r.status === 'waitlist');
  const topPad = insets.top + spacing[4];
  const bottomPad = (Platform.OS === 'android' ? insets.bottom : 0) + spacing[6];

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={{ paddingBottom: bottomPad }}
      showsVerticalScrollIndicator={false}
    >
      <TouchableOpacity style={[styles.back, { paddingTop: topPad }]} onPress={() => router.back()}>
        <Icon name="chevron-left" size={22} color={colors.fg} />
        <Text style={styles.backLabel}>Back</Text>
      </TouchableOpacity>

      <View style={styles.body}>
        {classInfo && (
          <>
            <Text style={styles.classTitle}>{classInfo.title}</Text>
            <Text style={styles.classMeta}>{formatDateTime(classInfo.scheduledAt)}</Text>
          </>
        )}

        {/* Summary */}
        {!loading && !error && (
          <View style={styles.summary}>
            <View style={styles.summaryItem}>
              <Icon name="checkmark-circle" size={15} color={colors.primary} />
              <Text style={styles.summaryText}>{confirmed.length} {t.confirmed.toLowerCase()}</Text>
            </View>
            {waitlist.length > 0 && (
              <View style={styles.summaryItem}>
                <Icon name="time" size={15} color={colors.gold} />
                <Text style={styles.summaryText}>{waitlist.length} {t.waitlist.toLowerCase()}</Text>
              </View>
            )}
          </View>
        )}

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

        {!loading && !error && roster.length === 0 && (
          <Card style={styles.empty}>
            <Icon name="people" size={28} color={colors.fgMuted} />
            <Text style={styles.emptyTitle}>{t.noParticipants}</Text>
          </Card>
        )}

        {!loading && !error && roster.length > 0 && (
          <Card style={styles.rosterCard}>
            <Text style={styles.sectionLabel}>{t.participants}</Text>
            {roster.map((entry, i) => (
              <View key={entry.bookingId}>
                {i > 0 && <View style={styles.divider} />}
                <ParticipantRow entry={entry} t={t} />
              </View>
            ))}
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[3],
  },
  backLabel: { fontFamily: fonts.sans, fontSize: fontSize.sm, color: colors.fg },
  body: { padding: spacing[6] },
  classTitle: {
    fontFamily: fonts.serif,
    fontSize: fontSize['3xl'],
    color: colors.fg,
    lineHeight: 40,
    marginBottom: spacing[1],
  },
  classMeta: { fontSize: fontSize.sm, color: colors.fgMuted, marginBottom: spacing[4] },
  summary: { flexDirection: 'row', gap: spacing[4], marginBottom: spacing[4] },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summaryText: { fontSize: fontSize.sm, color: colors.fg },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  errorText: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center' },
  empty: { padding: spacing[6], alignItems: 'center', gap: spacing[3] },
  emptyTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rosterCard: { padding: 0, overflow: 'hidden' },
  sectionLabel: {
    fontFamily: fonts.sansMd,
    fontSize: 13,
    color: colors.fgMuted,
    padding: spacing[4],
    paddingBottom: spacing[2],
  },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    padding: spacing[4],
  },
  clientName: { flex: 1, fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  statusBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  statusBadgeWaitlist: { backgroundColor: colors.muted },
  statusText: { fontSize: 10, fontFamily: fonts.sansMd, color: colors.primary },
  statusTextWaitlist: { color: colors.fgMuted },
});
