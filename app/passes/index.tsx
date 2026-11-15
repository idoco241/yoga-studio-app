import { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Icon, PillButton, PassRow } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { startCheckout } from '@/src/lib/checkout';
import { useClientPasses, usePassProducts, type PassProduct } from '@/src/hooks/usePasses';

export default function PassesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { session } = useAuth();

  const { data: passes, loading: passesLoading, refetch } = useClientPasses(session?.user.id);
  const { data: products, loading: productsLoading, error } = usePassProducts();
  const [buying, setBuying] = useState<string | null>(null);
  const [checkoutUnavailable, setCheckoutUnavailable] = useState(false);

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  async function handleBuy(product: PassProduct) {
    setBuying(product.id);
    const result = await startCheckout(product.id);
    setBuying(null);
    if (!result.available) {
      setCheckoutUnavailable(true);
      return;
    }
    // The checkout WebView is built together with the payment provider integration.
  }

  const loading = passesLoading || productsLoading;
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
        <Text style={styles.title}>{t.passesTitle}</Text>

        {loading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}

        {!loading && (
          <>
            <Text style={styles.sectionLabel}>{t.myPasses}</Text>
            {passes.length === 0 ? (
              <Card style={styles.empty}>
                <Text style={styles.emptyTitle}>{t.noActivePass}</Text>
                <Text style={styles.emptySub}>{t.noActivePassSub}</Text>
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

            <Text style={[styles.sectionLabel, styles.sectionGap]}>{t.availablePasses}</Text>

            {checkoutUnavailable && (
              <View style={styles.notice}>
                <Icon name="information-circle-outline" size={20} color={colors.gold} />
                <View style={styles.noticeBody}>
                  <Text style={styles.noticeTitle}>{t.checkoutSoonTitle}</Text>
                  <Text style={styles.noticeText}>{t.checkoutSoonBody}</Text>
                </View>
              </View>
            )}

            {error && <Text style={styles.errorText}>{error}</Text>}

            {products.map((product) => (
              <Card key={product.id} style={styles.product}>
                <View style={styles.productBody}>
                  <Text style={styles.productName}>{product.name}</Text>
                  <Text style={styles.productMeta}>{t.validDays(product.validityDays)}</Text>
                </View>
                <View style={styles.productRight}>
                  <Text style={styles.price}>₪{product.price.toLocaleString('he-IL')}</Text>
                  <PillButton
                    size="sm"
                    onPress={() => handleBuy(product)}
                    disabled={buying !== null}
                  >
                    {t.buy}
                  </PillButton>
                </View>
              </Card>
            ))}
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
  errorText: { fontSize: fontSize.sm, color: colors.fgMuted, marginBottom: spacing[3] },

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
  empty: { padding: spacing[5], alignItems: 'center', gap: 4 },
  emptyTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  emptySub: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center' },

  notice: {
    flexDirection: 'row',
    gap: spacing[3],
    backgroundColor: colors.goldSoft,
    padding: spacing[4],
    borderRadius: radii.md,
    marginBottom: spacing[3],
  },
  noticeBody: { flex: 1 },
  noticeTitle: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg, marginBottom: 2 },
  noticeText: { fontSize: fontSize.sm, color: colors.fgMuted, lineHeight: 20 },

  product: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[4],
    marginBottom: spacing[3],
    gap: spacing[3],
  },
  productBody: { flex: 1 },
  productName: { fontFamily: fonts.sansMd, fontSize: 16, color: colors.fg },
  productMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  productRight: { alignItems: 'flex-end', gap: spacing[2] },
  price: { fontFamily: fonts.serifMd, fontSize: fontSize.xl, color: colors.fg },
});
