import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SubScreen, Card, Icon, PillButton, chooseReceipt } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { fetchExpenses, monthKey, scanReceipt, type Expense } from '@/src/lib/expenses';

const money = (n: number) => `₪${n.toLocaleString('he-IL', { maximumFractionDigits: 2 })}`;

/** Owner: this month's expenses in iCount, plus scanning or typing a new one. */
export default function ExpensesScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    fetchExpenses(monthKey(month))
      .then((rows) => { if (!cancelled) { setExpenses(rows); setError(null); } })
      .catch(() => { if (!cancelled) setError(t.expensesLoadFailed); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month, t]);

  useFocusEffect(load);

  function shiftMonth(delta: number) {
    setLoading(true);
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  async function chooseScan() {
    const image = await chooseReceipt(t, t.scanReceipt);
    if (!image) return;
    setScanning(true);
    try {
      await scanReceipt(image);
      Alert.alert(t.receiptScanned, t.receiptScannedBody);
      setLoading(true);
      load();
    } catch {
      Alert.alert(t.expenses, t.expenseSaveFailed);
    } finally {
      setScanning(false);
    }
  }

  const total = expenses.reduce((sum, e) => sum + e.total, 0);
  const isCurrentMonth = monthKey(month) === monthKey(new Date());

  return (
    <SubScreen title={t.expenses}>
      <Text style={styles.sub}>{t.expensesSub}</Text>

      <View style={styles.actions}>
        <PillButton onPress={chooseScan} loading={scanning} style={styles.action}>{t.scanReceipt}</PillButton>
        <PillButton variant="outline" onPress={() => router.push('/expenses/new' as any)} style={styles.action}>
          {t.enterManually}
        </PillButton>
      </View>
      <TouchableOpacity style={styles.typesLink} onPress={() => router.push('/expenses/types' as any)} hitSlop={6}>
        <Icon name="pricetags-outline" size={16} color={colors.primary} />
        <Text style={styles.typesLinkText}>{t.expenseTypes}</Text>
      </TouchableOpacity>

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
      ) : expenses.length === 0 ? (
        <Text style={styles.empty}>{t.noExpenses}</Text>
      ) : (
        <>
          <Card style={styles.listCard}>
            {expenses.map((e, i) => (
              <View key={e.id}>
                {i > 0 && <View style={styles.divider} />}
                <View style={styles.row}>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle}>{e.supplier || t.expenseProcessing}</Text>
                    <Text style={styles.rowMeta}>
                      {new Date(e.date).toLocaleDateString('he-IL')}
                      {e.docnum ? ` · #${e.docnum}` : ''}
                      {e.draft ? ` · ${t.expenseDraft}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.amount}>{money(e.total)}</Text>
                </View>
              </View>
            ))}
          </Card>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t.monthTotal}</Text>
            <Text style={styles.totalValue}>{money(total)}</Text>
          </View>
        </>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: fontSize.sm, color: colors.fgMuted, marginTop: -spacing[3], marginBottom: spacing[4], lineHeight: 20 },
  actions: { flexDirection: 'row', gap: spacing[3], marginBottom: spacing[3] },
  typesLink: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], alignSelf: 'flex-start', marginBottom: spacing[5] },
  typesLinkText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  action: { flex: 1 },
  monthBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.card, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing[4], paddingVertical: spacing[3], marginBottom: spacing[4],
  },
  monthText: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  empty: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center', paddingVertical: spacing[6] },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  rowBody: { flex: 1 },
  rowTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rowMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  amount: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing[4], paddingTop: spacing[4] },
  totalLabel: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fgMuted },
  totalValue: { fontFamily: fonts.serifMd, fontSize: fontSize.xl, color: colors.fg },
});
