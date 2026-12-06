import { useEffect, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, PillButton } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { CHECKOUT_RETURN_URL, getOrderStatus } from '@/src/lib/checkout';

type Phase = 'paying' | 'confirming' | 'paid' | 'pending' | 'failed' | 'cancelled';

/**
 * Fills the client's name and email into iCount's payment page (only empty
 * fields, so nothing typed is overwritten). The ID is left for the client;
 * iCount marks ID, name and email as required and won't charge without them.
 */
function prefillScript(raw: string | undefined): string {
  let p: { firstName?: string; lastName?: string; email?: string } = {};
  try { p = raw ? JSON.parse(raw) : {}; } catch { /* nothing to fill */ }
  const values = JSON.stringify({ fname: p.firstName ?? '', lname: p.lastName ?? '', email: p.email ?? '' });
  return `(function () {
  var v = ${values};
  function fill() {
    Object.keys(v).forEach(function (k) {
      var el = document.getElementById(k);
      if (el && !el.value && v[k]) {
        el.value = v[k];
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }
  fill();
  setTimeout(fill, 500);
  setTimeout(fill, 1500);
})(); true;`;
}

/** Hides iCount's step bar ("חזרה > פרטי הלקוח > תשלום"); the app's X is the way out. */
const HIDE_STEPS_SCRIPT = `(function () {
  var css = document.createElement('style');
  css.textContent = '#box-steps { display: none !important; }';
  (document.head || document.documentElement).appendChild(css);
})(); true;`;

const POLL_MS = 2000;
const POLL_TIMEOUT_MS = 60000;

/** iCount's hosted payment page in a WebView, then waits for the IPN to grant the pass. */
export default function CheckoutScreen() {
  const { orderId, url, prefill } = useLocalSearchParams<{ orderId: string; url: string; prefill?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const [phase, setPhase] = useState<Phase>('paying');
  const [loading, setLoading] = useState(true);
  const handled = useRef(false);

  // After iCount says "paid", the pass appears once the IPN has been verified.
  useEffect(() => {
    if (phase !== 'confirming') return;
    let stopped = false;
    const started = Date.now();
    const tick = async () => {
      if (stopped) return;
      const status = await getOrderStatus(orderId);
      if (stopped) return;
      if (status === 'paid') { setPhase('paid'); return; }
      if (status === 'failed') { setPhase('failed'); return; }
      if (Date.now() - started > POLL_TIMEOUT_MS) { setPhase('pending'); return; }
      setTimeout(tick, POLL_MS);
    };
    tick();
    return () => { stopped = true; };
  }, [phase, orderId]);

  function onNavigate(req: WebViewNavigation): boolean {
    if (!req.url.startsWith(CHECKOUT_RETURN_URL)) return true;
    if (!handled.current) {
      handled.current = true;
      const result = new URL(req.url).searchParams.get('result');
      setPhase(result === 'success' ? 'confirming' : result === 'cancel' ? 'cancelled' : 'failed');
    }
    return false; // stay in the app
  }

  if (phase === 'paying') {
    return (
      <View style={[styles.flex, { paddingTop: insets.top }]}>
        <View style={styles.bar}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8} style={styles.close}>
            <Icon name="close" size={22} color={colors.fg} />
          </TouchableOpacity>
          <Text style={styles.barTitle}>{t.checkoutTitle}</Text>
          <View style={styles.close} />
        </View>
        <WebView
          source={{ uri: url }}
          style={styles.flex}
          onShouldStartLoadWithRequest={onNavigate}
          onLoadEnd={() => setLoading(false)}
          injectedJavaScriptBeforeContentLoaded={HIDE_STEPS_SCRIPT}
          injectedJavaScript={HIDE_STEPS_SCRIPT + prefillScript(prefill)}
          startInLoadingState
        />
        {loading && (
          <View style={styles.overlay} pointerEvents="none">
            <ActivityIndicator color={colors.primary} />
          </View>
        )}
      </View>
    );
  }

  const content: Record<Exclude<Phase, 'paying'>, { icon: string; title: string; body: string; color: string }> = {
    confirming: { icon: 'time-outline', title: t.checkoutConfirming, body: t.checkoutConfirmingBody, color: colors.primary },
    paid: { icon: 'checkmark-circle-outline', title: t.checkoutPaid, body: t.checkoutPaidBody, color: colors.primary },
    pending: { icon: 'time-outline', title: t.checkoutPending, body: t.checkoutPendingBody, color: colors.gold },
    failed: { icon: 'alert-circle-outline', title: t.checkoutFailed, body: t.checkoutFailedBody, color: colors.destructive },
    cancelled: { icon: 'close-circle-outline', title: t.checkoutCancelled, body: t.checkoutCancelledBody, color: colors.fgMuted },
  };
  const c = content[phase];

  return (
    <View style={[styles.flex, styles.result, { paddingTop: insets.top + spacing[8] }]}>
      {phase === 'confirming'
        ? <ActivityIndicator size="large" color={colors.primary} />
        : <Icon name={c.icon as any} size={56} color={c.color} />}
      <Text style={styles.resultTitle}>{c.title}</Text>
      <Text style={styles.resultBody}>{c.body}</Text>
      {phase !== 'confirming' && (
        <PillButton onPress={() => router.back()}>{t.done}</PillButton>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  close: { width: 32 },
  barTitle: { fontFamily: fonts.sansMd, fontSize: 16, color: colors.fg },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  result: { alignItems: 'center', paddingHorizontal: spacing[8], gap: spacing[4] },
  resultTitle: { fontFamily: fonts.serif, fontSize: fontSize['2xl'], color: colors.fg, textAlign: 'center' },
  resultBody: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center', lineHeight: 20, marginBottom: spacing[4] },
});
