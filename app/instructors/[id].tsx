import { useCallback, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SubScreen, Card, PillButton } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import {
  fetchInstructorMonth, fetchMonthClasses, money, parseMonth,
  type InstructorMonth, type MonthClass,
} from '@/src/lib/instructorPay';

/** One instructor's month: every class with its billable participants. */
export default function InstructorMonthScreen() {
  const { id, month: monthParam, name } = useLocalSearchParams<{ id: string; month: string; name: string }>();
  const router = useRouter();
  const { t } = useLocale();
  const { profile } = useAuth();
  const isOwner = profile?.role === 'owner';
  const month = parseMonth(monthParam);

  const [summary, setSummary] = useState<InstructorMonth | null>(null);
  const [classes, setClasses] = useState<MonthClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    const m = parseMonth(monthParam);
    Promise.all([fetchInstructorMonth(m), fetchMonthClasses(m, id)])
      .then(([rows, cls]) => {
        if (cancelled) return;
        setSummary(rows.find((r) => r.instructorId === id) ?? null);
        setClasses(cls);
        setError(null);
      })
      .catch(() => { if (!cancelled) setError(t.instructorPayLoadFailed); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, monthParam, t]);

  useFocusEffect(load);

  const canRecord = isOwner && summary && summary.role !== 'owner' && !summary.paidAt;

  return (
    <SubScreen title={name ?? summary?.name ?? ''}>
      <Text style={styles.sub}>{month.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</Text>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : error ? (
        <Text style={styles.empty}>{error}</Text>
      ) : (
        <>
          {summary && (
            <Card style={styles.summary}>
              <Row label={t.groupParticipants} value={String(summary.groupCount)} />
              <Row label={t.privateParticipants} value={String(summary.privateCount)} />
              {summary.role !== 'owner' && <Row label={t.amountDue} value={money(summary.amountDue)} strong />}
              {summary.paidAt && (
                <Row
                  label={t.paidOn(summary.paidAt.toLocaleDateString('he-IL'))}
                  value={money(summary.paidAmount ?? 0)}
                />
              )}
            </Card>
          )}

          {canRecord && (
            <PillButton
              fullWidth
              style={styles.record}
              onPress={() => router.push({
                pathname: '/instructors/record',
                params: { id, month: monthParam, name: summary.name, due: String(summary.amountDue) },
              } as any)}
            >
              {t.recordPayment}
            </PillButton>
          )}

          <Text style={styles.sectionLabel}>{t.classesThisMonth}</Text>
          {classes.length === 0 ? (
            <Text style={styles.empty}>{t.noClassesHeld}</Text>
          ) : (
            <Card style={styles.listCard}>
              {classes.map((c, i) => (
                <View key={c.classId}>
                  {i > 0 && <View style={styles.divider} />}
                  <View style={styles.row}>
                    <View style={styles.rowBody}>
                      <Text style={styles.rowTitle}>{c.title}</Text>
                      <Text style={styles.rowMeta}>
                        {c.scheduledAt.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}
                        {' · '}
                        {c.scheduledAt.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false })}
                        {' · '}
                        {c.kind === 'private' ? t.privateLesson : t.groupLesson}
                      </Text>
                    </View>
                    <View style={styles.rowRight}>
                      <Text style={styles.rowCount}>{t.participantsCount(c.participants)}</Text>
                      {summary?.role !== 'owner' && <Text style={styles.rowMeta}>{money(c.amount)}</Text>}
                    </View>
                  </View>
                </View>
              ))}
            </Card>
          )}
          <Text style={styles.hint}>{t.billableHint}</Text>
        </>
      )}
    </SubScreen>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.sumRow}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={[styles.sumValue, strong && styles.sumStrong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: fontSize.sm, color: colors.fgMuted, marginTop: -spacing[3], marginBottom: spacing[4] },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  empty: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center', paddingVertical: spacing[4] },
  summary: { padding: spacing[4], gap: spacing[2] },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumLabel: { fontSize: fontSize.sm, color: colors.fgMuted },
  sumValue: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg },
  sumStrong: { fontFamily: fonts.serifMd, fontSize: fontSize.xl },
  record: { marginTop: spacing[4] },
  sectionLabel: {
    fontFamily: fonts.sansMd, fontSize: 12, color: colors.fgMuted, textTransform: 'uppercase',
    letterSpacing: 0.6, marginTop: spacing[6], marginBottom: spacing[2],
  },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  rowBody: { flex: 1 },
  rowTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rowMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  rowRight: { alignItems: 'flex-end' },
  rowCount: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: spacing[3], lineHeight: 18 },
});
