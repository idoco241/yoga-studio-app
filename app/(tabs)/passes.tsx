import { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card, Icon, PillButton, PassRow, ContactList } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale, type Translations } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { CHECKOUT_AVAILABLE, startCheckout } from '@/src/lib/checkout';
import { useBalance } from '@/src/hooks/useBalance';
import { useClientPasses, usePassProducts, type PassProduct } from '@/src/hooks/usePasses';
import { STUDIO_CONTACT } from '@/src/config';

/** What a pass gives you, e.g. "10 lessons" or "Unlimited lessons". */
function includes(product: PassProduct, t: Translations): string {
  return product.credits === null ? t.unlimitedLessons : t.lessonsCount(product.credits);
}

export default function PassesScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { session } = useAuth();

  const { data: passes, loading: passesLoading, error: passesError, refetch } = useClientPasses(session?.user.id);
  const { data: products, loading: productsLoading, error: productsError } = usePassProducts();
  const { data: balance } = useBalance();
  const [buying, setBuying] = useState<string | null>(null);

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  async function handleBuy(product: PassProduct) {
    setBuying(product.id);
    const result = await startCheckout(product.id);
    setBuying(null);
    if (!result.ok) { Alert.alert(t.checkoutTitle, t.checkoutError); return; }
    router.push({
      pathname: '/checkout/[orderId]',
      params: { orderId: result.orderId, url: result.paymentUrl, prefill: JSON.stringify(result.prefill) },
    } as any);
  }

  const loading = passesLoading || productsLoading;

  return (
    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.passesTitle}</Text>
      </View>

      <View style={styles.body}>

        {loading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}

        {!loading && (
          <>
            {/* What the client holds now */}
            <Text style={styles.sectionLabel}>{t.myPasses}</Text>
            {passesError ? (
              <Text style={styles.errorText}>{passesError}</Text>
            ) : passes.length === 0 ? (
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

            {/* Catalog — a price list until online payment exists */}
            <Text style={[styles.sectionLabel, styles.sectionGap]}>
              {CHECKOUT_AVAILABLE ? t.availablePasses : t.priceList}
            </Text>

            {productsError && <Text style={styles.errorText}>{productsError}</Text>}

            {products.map((product) => (
              <Card key={product.id} style={styles.product}>
                <View style={styles.productBody}>
                  <Text style={styles.productName}>{product.name}</Text>
                  <Text style={styles.productMeta}>
                    {includes(product, t)} · {t.validDays(product.validityDays)}
                  </Text>
                </View>
                <View style={styles.productRight}>
                  <Text style={styles.price}>₪{product.price.toLocaleString('he-IL')}</Text>
                  {CHECKOUT_AVAILABLE && (
                    <PillButton
                      size="sm"
                      onPress={() => handleBuy(product)}
                      disabled={buying !== null}
                    >
                      {buying === product.id ? '…' : t.buy}
                    </PillButton>
                  )}
                </View>
              </Card>
            ))}

            <Text style={styles.policy}>{t.passPolicy(balance.cancelCutoffHours)}</Text>

            {/* How to get one while there is no online payment */}
            {!CHECKOUT_AVAILABLE && (
              <>
                <View style={styles.notice}>
                  <Icon name="information-circle-outline" size={20} color={colors.gold} />
                  <View style={styles.noticeBody}>
                    <Text style={styles.noticeTitle}>{t.howToGetPass}</Text>
                    <Text style={styles.noticeText}>{t.howToGetPassBody(STUDIO_CONTACT.name)}</Text>
                  </View>
                </View>
                <ContactList only="direct" />
              </>
            )}

            <TouchableOpacity style={styles.historyLink} onPress={() => router.push('/account/history' as any)}>
              <Text style={styles.historyText}>{t.profileMenu.passHistory}</Text>
              <Icon name="chevron-right" size={16} color={colors.primary} />
            </TouchableOpacity>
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
  body: { padding: spacing[6] },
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

  policy: { fontSize: fontSize.xs, color: colors.fgMuted, lineHeight: 18, marginBottom: spacing[5] },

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

  historyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing[4],
    marginTop: spacing[2],
  },
  historyText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
});
