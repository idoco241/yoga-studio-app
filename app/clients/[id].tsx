import { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Alert, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Icon, PillButton, PassRow } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { supabase } from '@/src/lib/supabase';
import { formatDate } from '@/src/hooks/useBalance';
import { useClientPasses, useLedger, usePassProducts, type PassProduct } from '@/src/hooks/usePasses';

export default function ClientDetailScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { profile } = useAuth();
  // Only the owner sells passes; the instructor can view balances but not add to them.
  const canGrant = profile?.role === 'owner';

  const { data: passes, loading: passesLoading, error, refetch: refetchPasses } = useClientPasses(id);
  const { data: ledger, loading: ledgerLoading, refetch: refetchLedger } = useLedger(id);
  const { data: products } = usePassProducts();

  const [picking, setPicking] = useState(false);
  const [granting, setGranting] = useState(false);

  const clientName = name || '';

  function confirmGrant(product: PassProduct) {
    Alert.alert(t.addPass, t.addPassConfirm(product.name, clientName), [
      { text: t.cancel, style: 'cancel' },
      { text: t.addPass, onPress: () => grant(product) },
    ]);
  }

  async function grant(product: PassProduct) {
    setGranting(true);
    const { error: err } = await supabase.rpc('owner_grant_pass', {
      p_client_id: id,
      p_product_id: product.id,
    });
    setGranting(false);
    if (err) {
      Alert.alert('Error', err.message);
      return;
    }
    setPicking(false);
    refetchPasses();
    refetchLedger();
  }

  const loading = passesLoading || ledgerLoading;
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
        <Text style={styles.title}>{clientName}</Text>

        {loading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}

        {!loading && error && (
          <View style={styles.center}>
            <Text style={styles.muted}>{error}</Text>
          </View>
        )}

        {!loading && !error && (
          <>
            <Text style={styles.sectionLabel}>{t.passesTitle}</Text>
            {passes.length === 0 ? (
              <Card style={styles.empty}>
                <Text style={styles.muted}>{t.noActivePass}</Text>
              </Card>
            ) : (
              <Card style={styles.listCard}>
                {passes.map((p, i) => (
                  <View key={p.id}>
                    {i > 0 && <View style={styles.divider} />}
                    <PassRow pass={p} />
                  </View>
                ))}
              </Card>
            )}

            {canGrant && !picking && (
              <PillButton fullWidth style={styles.addBtn} onPress={() => setPicking(true)}>
                {t.addPass}
              </PillButton>
            )}

            {canGrant && picking && (
              <Card style={{ ...styles.listCard, ...styles.picker }}>
                {products.map((product, i) => (
                  <View key={product.id}>
                    {i > 0 && <View style={styles.divider} />}
                    <TouchableOpacity
                      style={styles.pickRow}
                      activeOpacity={0.7}
                      disabled={granting}
                      onPress={() => confirmGrant(product)}
                    >
                      <View style={styles.rowBody}>
                        <Text style={styles.rowTitle}>{product.name}</Text>
                        <Text style={styles.rowMeta}>
                          {t.validDays(product.validityDays)} · ₪{product.price.toLocaleString('he-IL')}
                        </Text>
                      </View>
                      <Icon name="add-circle-outline" size={22} color={colors.primary} />
                    </TouchableOpacity>
                  </View>
                ))}
                <View style={styles.divider} />
                <TouchableOpacity style={styles.pickCancel} onPress={() => setPicking(false)} disabled={granting}>
                  <Text style={styles.pickCancelText}>{t.cancel}</Text>
                </TouchableOpacity>
              </Card>
            )}

            <Text style={[styles.sectionLabel, styles.sectionGap]}>{t.history}</Text>
            {ledger.length === 0 ? (
              <Card style={styles.empty}>
                <Text style={styles.muted}>{t.noHistory}</Text>
              </Card>
            ) : (
              <Card style={styles.listCard}>
                {ledger.map((entry, i) => (
                  <View key={entry.id}>
                    {i > 0 && <View style={styles.divider} />}
                    <View style={styles.ledgerRow}>
                      <View style={styles.rowBody}>
                        <Text style={styles.rowTitle}>{t.ledgerReason[entry.reason] ?? entry.reason}</Text>
                        <Text style={styles.rowMeta}>
                          {formatDate(entry.createdAt)}{entry.note ? ` · ${entry.note}` : ''}
                        </Text>
                      </View>
                      {entry.delta !== 0 && (
                        <Text style={[styles.delta, entry.delta > 0 && styles.deltaPlus]}>
                          {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </Card>
            )}
          </>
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
  body: { padding: spacing[6], paddingTop: spacing[2] },
  title: {
    fontFamily: fonts.serif,
    fontSize: fontSize['3xl'],
    color: colors.fg,
    lineHeight: 40,
    marginBottom: spacing[5],
  },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  muted: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center' },
  sectionLabel: {
    fontFamily: fonts.sansMd,
    fontSize: 12,
    color: colors.fgMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: spacing[2],
  },
  sectionGap: { marginTop: spacing[6] },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  empty: { padding: spacing[5], alignItems: 'center' },
  addBtn: { marginTop: spacing[3] },
  picker: { marginTop: spacing[3] },
  pickRow: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  pickCancel: { padding: spacing[3], alignItems: 'center' },
  pickCancelText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fgMuted },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  rowBody: { flex: 1 },
  rowTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rowMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  delta: { fontFamily: fonts.sansSb, fontSize: 15, color: colors.fgMuted },
  deltaPlus: { color: colors.primary },
});
