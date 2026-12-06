import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Alert, Linking } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SubScreen, Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { fetchMonthReport, shareReport, type ExpenseReportRow, type IncomeRow, type ReportKind } from '@/src/lib/reports';
import { money } from '@/src/lib/instructorPay';

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-');
  return d && m ? `${Number(d)}/${Number(m)}` : iso;
};

/** Owner: the month's income and expenses from iCount, each shareable as Excel. */
export default function ReportsScreen() {
  const { t } = useLocale();
  // Default to last month: the one that goes to the accountant
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
  const [income, setIncome] = useState<IncomeRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [sharing, setSharing] = useState<ReportKind | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    fetchMonthReport(monthKey(month))
      .then((r) => { if (!cancelled) { setIncome(r.income); setExpenses(r.expenses); setError(false); } })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month]);

  useFocusEffect(load);

  function shiftMonth(delta: number) {
    setLoading(true);
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  async function share(kind: ReportKind) {
    setSharing(kind);
    try {
      const ok = await shareReport(monthKey(month), kind);
      if (!ok) Alert.alert(t.reports, t.shareUnavailable);
    } catch {
      Alert.alert(t.reports, t.reportFileFailed);
    } finally {
      setSharing(null);
    }
  }

  const isCurrentMonth = monthKey(month) === monthKey(new Date());
  const incomeTotal = income.reduce((s, r) => s + r.total, 0);
  const expenseTotal = expenses.reduce((s, r) => s + r.total, 0);

  function header(title: string, count: number, total: number, kind: ReportKind) {
    return (
      <View style={styles.sectionHead}>
        <View style={styles.flex}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <Text style={styles.sectionMeta}>{t.reportSummary(count, money(total))}</Text>
        </View>
        <TouchableOpacity style={styles.shareBtn} onPress={() => share(kind)} disabled={sharing !== null}>
          {sharing === kind
            ? <ActivityIndicator color={colors.primary} />
            : <Icon name="share-outline" size={18} color={colors.primary} />}
          <Text style={styles.shareText}>{t.downloadShare}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SubScreen title={t.reports}>
      <Text style={styles.sub}>{t.reportsSub}</Text>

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
        <Text style={styles.empty}>{t.reportLoadFailed}</Text>
      ) : (
        <>
          <View style={styles.totals}>
            <View style={styles.totalBox}>
              <Text style={styles.totalNum}>{money(incomeTotal)}</Text>
              <Text style={styles.totalLabel}>{t.incomeReport}</Text>
            </View>
            <View style={styles.totalBox}>
              <Text style={styles.totalNum}>{money(expenseTotal)}</Text>
              <Text style={styles.totalLabel}>{t.expensesReport}</Text>
            </View>
          </View>

          {header(t.incomeReport, income.length, incomeTotal, 'income')}
          {income.length === 0 ? <Text style={styles.empty}>{t.noIncome}</Text> : (
            <Card style={styles.listCard}>
              {income.map((r, i) => (
                <View key={`${r.doctype}-${r.docnum}`}>
                  {i > 0 && <View style={styles.divider} />}
                  <TouchableOpacity
                    style={styles.row}
                    disabled={!r.url}
                    onPress={() => r.url && Linking.openURL(r.url)}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{r.client || r.description}</Text>
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        {shortDate(r.date)} · {r.doctypeName} {r.docnum}{r.method ? ` · ${r.method}` : ''}
                      </Text>
                      {r.status !== 'ok' && (
                        <Text style={styles.cancelled}>{r.status === 'cancelled' ? t.docCancelled : t.docCancellation}</Text>
                      )}
                    </View>
                    <Text style={[styles.amount, r.status === 'cancelled' && styles.struck]}>{money(r.total)}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </Card>
          )}

          {header(t.expensesReport, expenses.length, expenseTotal, 'expenses')}
          {expenses.length === 0 ? <Text style={styles.empty}>{t.noExpenses}</Text> : (
            <Card style={styles.listCard}>
              {expenses.map((r, i) => (
                <View key={`${i}-${r.docnum}`}>
                  {i > 0 && <View style={styles.divider} />}
                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{r.supplier}</Text>
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        {shortDate(r.date)}{r.type ? ` · ${r.type}` : ''}{r.docnum ? ` · ${r.docnum}` : ''}
                        {r.draft ? ` · ${t.expenseDraft}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.amount}>{money(r.total)}</Text>
                  </View>
                </View>
              ))}
            </Card>
          )}
          <Text style={styles.hint}>{t.reportsHint}</Text>
        </>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sub: { fontSize: fontSize.sm, color: colors.fgMuted, marginTop: -spacing[3], marginBottom: spacing[4], lineHeight: 20 },
  monthBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.card, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing[4], paddingVertical: spacing[3], marginBottom: spacing[4],
  },
  monthText: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  empty: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center', paddingVertical: spacing[4] },
  totals: { flexDirection: 'row', gap: spacing[3], marginBottom: spacing[2] },
  totalBox: {
    flex: 1, backgroundColor: colors.card, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
    padding: spacing[4], alignItems: 'center',
  },
  totalNum: { fontFamily: fonts.serifMd, fontSize: fontSize.xl, color: colors.fg },
  totalLabel: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', marginTop: spacing[5], marginBottom: spacing[2], gap: spacing[3] },
  sectionTitle: { fontFamily: fonts.sansMd, fontSize: 16, color: colors.fg },
  sectionMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  shareBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[1], paddingHorizontal: spacing[3], paddingVertical: spacing[2],
    borderRadius: radii.full, borderWidth: 1, borderColor: colors.primary,
  },
  shareText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  rowTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rowMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  cancelled: { fontSize: fontSize.xs, color: colors.destructive, marginTop: 2 },
  amount: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg },
  struck: { textDecorationLine: 'line-through', color: colors.fgMuted },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: spacing[4], lineHeight: 18 },
});
