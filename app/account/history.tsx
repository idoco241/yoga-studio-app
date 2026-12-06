import { useCallback } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SubScreen, LedgerList, Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { useLedger, usePurchases } from '@/src/hooks/usePasses';

export default function PassHistoryScreen() {
  const { t } = useLocale();
  const { session } = useAuth();
  const { data, loading, refetch } = useLedger(session?.user.id, 100);
  const { data: purchases, refetch: refetchPurchases } = usePurchases(session?.user.id);

  useFocusEffect(useCallback(() => { refetch(); refetchPurchases(); }, [refetch, refetchPurchases]));

  return (
    <SubScreen title={t.profileMenu.passHistory}>
      <Text style={styles.sub}>{t.passHistorySub}</Text>

      {purchases.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>{t.purchases}</Text>
          <Card style={styles.listCard}>
            {purchases.map((p, i) => (
              <View key={p.id}>
                {i > 0 && <View style={styles.divider} />}
                <View style={styles.row}>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle}>{p.name}</Text>
                    <Text style={styles.rowMeta}>{p.paidAt.toLocaleDateString('he-IL')} · ₪{p.amount.toLocaleString('he-IL')}</Text>
                  </View>
                  {p.receiptUrl && (
                    <TouchableOpacity style={styles.receipt} onPress={() => Linking.openURL(p.receiptUrl!)} hitSlop={8}>
                      <Icon name="document-text-outline" size={16} color={colors.primary} />
                      <Text style={styles.receiptText}>{t.receipt}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </Card>
        </>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <LedgerList entries={data} />
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: fontSize.sm, color: colors.fgMuted, marginTop: -spacing[3], marginBottom: spacing[4] },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  sectionLabel: {
    fontFamily: fonts.sansMd, fontSize: 12, color: colors.fgMuted,
    textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: spacing[2],
  },
  listCard: { padding: 0, overflow: 'hidden', marginBottom: spacing[6] },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  rowBody: { flex: 1 },
  rowTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rowMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  receiptText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
});
