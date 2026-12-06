import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SubScreen, Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import {
  fetchCurrentRates, fetchInstructorMonth, money, monthStart, setRate,
  type InstructorMonth, type LessonKind,
} from '@/src/lib/instructorPay';



/** One studio-wide rate with an inline editor (owner). */
function RateRow({ label, value, onSave }: { label: string; value: number | null; onSave: (n: number) => Promise<void> }) {
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    const n = Number(draft.replace(',', '.'));
    if (!(n >= 0) || draft.trim() === '') { setEditing(false); return; }
    setBusy(true);
    try { await onSave(n); setEditing(false); } catch { Alert.alert(t.instructorPay, t.rateSaveFailed); }
    setBusy(false);
  }

  return (
    <View style={styles.rateRow}>
      <Text style={styles.rateLabel}>{label}</Text>
      {editing ? (
        <View style={styles.rateEdit}>
          <TextInput
            style={styles.rateInput}
            value={draft}
            onChangeText={setDraft}
            keyboardType="decimal-pad"
            autoFocus
            onSubmitEditing={save}
          />
          {busy
            ? <ActivityIndicator color={colors.primary} />
            : <TouchableOpacity onPress={save} hitSlop={8}><Icon name="checkmark" size={20} color={colors.primary} /></TouchableOpacity>}
        </View>
      ) : (
        <TouchableOpacity style={styles.rateEdit} onPress={() => { setDraft(value != null ? String(value) : ''); setEditing(true); }}>
          <Text style={styles.rateValue}>{value != null ? money(value) : t.rateNotSet}</Text>
          <Icon name="create-outline" size={16} color={colors.fgMuted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

/** Owner: every instructor's billable participants and pay for a month.
 *  Instructor: their own count only. */
export default function InstructorPayScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { profile } = useAuth();
  const isOwner = profile?.role === 'owner';

  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [rows, setRows] = useState<InstructorMonth[]>([]);
  const [rates, setRates] = useState<Record<LessonKind, number | null>>({ group: null, private: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    Promise.all([fetchInstructorMonth(month), fetchCurrentRates()])
      .then(([r, rt]) => { if (!cancelled) { setRows(r); setRates(rt); setError(null); } })
      .catch(() => { if (!cancelled) setError(t.instructorPayLoadFailed); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month, t]);

  useFocusEffect(load);

  function shiftMonth(delta: number) {
    setLoading(true);
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  async function saveRate(kind: LessonKind, n: number) {
    await setRate(kind, n);
    load();
  }

  const isCurrentMonth = monthStart(month) === monthStart(new Date());
  const monthParam = monthStart(month).slice(0, 7);

  return (
    <SubScreen title={isOwner ? t.instructorPay : t.myLessonsCount}>
      <Text style={styles.sub}>{t.instructorPaySub}</Text>

      <View style={styles.monthBar}>
        <TouchableOpacity onPress={() => shiftMonth(-1)} hitSlop={10}>
          <Icon name="chevron-left" size={20} color={colors.fg} />
        </TouchableOpacity>
        <Text style={styles.monthText}>{month.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</Text>
        <TouchableOpacity onPress={() => shiftMonth(1)} hitSlop={10} disabled={isCurrentMonth}>
          <Icon name="chevron-right" size={20} color={isCurrentMonth ? colors.border : colors.fg} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : error ? (
        <Text style={styles.empty}>{error}</Text>
      ) : (
        rows.map((r) => {
          const ownerRow = r.role === 'owner';
          return (
            <TouchableOpacity
              key={r.instructorId}
              activeOpacity={0.7}
              onPress={() => router.push({ pathname: '/instructors/[id]', params: { id: r.instructorId, month: monthParam, name: r.name } } as any)}
            >
              <Card style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.name}>{r.name}</Text>
                  {ownerRow ? (
                    <Text style={styles.badgeMuted}>{t.ownerNotPaid}</Text>
                  ) : r.paidAt ? (
                    <Text style={styles.badgePaid}>{t.paidAmount(money(r.paidAmount ?? 0))}</Text>
                  ) : (
                    <Text style={styles.badgeDue}>{t.notPaidYet}</Text>
                  )}
                </View>
                <View style={styles.counts}>
                  <View style={styles.countBox}>
                    <Text style={styles.countNum}>{r.groupCount}</Text>
                    <Text style={styles.countLabel}>{t.groupParticipants}</Text>
                  </View>
                  <View style={styles.countBox}>
                    <Text style={styles.countNum}>{r.privateCount}</Text>
                    <Text style={styles.countLabel}>{t.privateParticipants}</Text>
                  </View>
                  {!ownerRow && (
                    <View style={styles.countBox}>
                      <Text style={styles.countNum}>{money(r.amountDue)}</Text>
                      <Text style={styles.countLabel}>{t.amountDue}</Text>
                    </View>
                  )}
                </View>
              </Card>
            </TouchableOpacity>
          );
        })
      )}

      {isOwner && !loading && (
        <>
          <Text style={styles.sectionLabel}>{t.ratesTitle}</Text>
          <Card style={styles.ratesCard}>
            <RateRow label={t.groupRate} value={rates.group} onSave={(n) => saveRate('group', n)} />
            <View style={styles.divider} />
            <RateRow label={t.privateRate} value={rates.private} onSave={(n) => saveRate('private', n)} />
          </Card>
          <Text style={styles.hint}>{t.ratesHint}</Text>
        </>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: fontSize.sm, color: colors.fgMuted, marginTop: -spacing[3], marginBottom: spacing[4], lineHeight: 20 },
  monthBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.card, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing[4], paddingVertical: spacing[3], marginBottom: spacing[4],
  },
  monthText: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  empty: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center', paddingVertical: spacing[6] },
  card: { padding: spacing[4], marginBottom: spacing[3] },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] },
  name: { fontFamily: fonts.sansMd, fontSize: 16, color: colors.fg },
  badgePaid: { fontSize: fontSize.xs, color: colors.primary, fontFamily: fonts.sansMd },
  badgeDue: { fontSize: fontSize.xs, color: colors.gold, fontFamily: fonts.sansMd },
  badgeMuted: { fontSize: fontSize.xs, color: colors.fgMuted },
  counts: { flexDirection: 'row', gap: spacing[3] },
  countBox: { flex: 1, backgroundColor: colors.bg, borderRadius: radii.sm, padding: spacing[3], alignItems: 'center' },
  countNum: { fontFamily: fonts.serifMd, fontSize: fontSize.xl, color: colors.fg },
  countLabel: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2, textAlign: 'center' },
  sectionLabel: {
    fontFamily: fonts.sansMd, fontSize: 12, color: colors.fgMuted, textTransform: 'uppercase',
    letterSpacing: 0.6, marginTop: spacing[5], marginBottom: spacing[2],
  },
  ratesCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  rateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing[4] },
  rateLabel: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans, flex: 1 },
  rateEdit: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  rateValue: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rateInput: {
    minWidth: 80, borderWidth: 1, borderColor: colors.border, borderRadius: radii.sm,
    paddingHorizontal: spacing[2], paddingVertical: spacing[1], fontSize: fontSize.sm, color: colors.fg, textAlign: 'right',
  },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: spacing[2], lineHeight: 18 },
});
