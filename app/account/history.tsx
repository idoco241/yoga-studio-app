import { useCallback } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SubScreen, LedgerList } from '@/src/components';
import { colors, spacing, fontSize } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { useLedger } from '@/src/hooks/usePasses';

export default function PassHistoryScreen() {
  const { t } = useLocale();
  const { session } = useAuth();
  const { data, loading, refetch } = useLedger(session?.user.id, 100);

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  return (
    <SubScreen title={t.profileMenu.passHistory}>
      <Text style={styles.sub}>{t.passHistorySub}</Text>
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
});
