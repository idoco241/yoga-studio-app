import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { fetchReportPreview, shareReport, type ReportKind } from '@/src/lib/reports';

/** The report spreadsheet, shown in the app without downloading it. */
export default function ReportPreviewScreen() {
  const { month, kind } = useLocalSearchParams<{ month: string; kind: ReportKind }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchReportPreview(month, kind)
      .then((h) => { if (!cancelled) setHtml(h); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [month, kind]);

  async function share() {
    setSharing(true);
    try {
      const ok = await shareReport(month, kind);
      if (!ok) Alert.alert(t.reports, t.shareUnavailable);
    } catch {
      Alert.alert(t.reports, t.reportFileFailed);
    } finally {
      setSharing(false);
    }
  }

  const title = kind === 'income' ? t.incomeReport : t.expensesReport;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
          <Icon name="chevron-left" size={22} color={colors.fg} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{title} · {month}</Text>
        <TouchableOpacity onPress={share} disabled={sharing || !html} hitSlop={10}>
          {sharing
            ? <ActivityIndicator color={colors.primary} />
            : <Icon name="share-outline" size={22} color={html ? colors.primary : colors.border} />}
        </TouchableOpacity>
      </View>

      {error ? (
        <Text style={styles.empty}>{t.reportLoadFailed}</Text>
      ) : !html ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <WebView
          originWhitelist={['*']}
          source={{ html }}
          style={styles.web}
          scalesPageToFit
          setBuiltInZoomControls
          setDisplayZoomControls={false}
          // Preview only: no links out
          onShouldStartLoadWithRequest={(req) => req.url === 'about:blank' || req.url.startsWith('data:')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[3],
    paddingHorizontal: spacing[4], paddingVertical: spacing[3],
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { flex: 1, fontFamily: fonts.sansMd, fontSize: 16, color: colors.fg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center', padding: spacing[6] },
  web: { flex: 1, backgroundColor: '#fff' },
});
