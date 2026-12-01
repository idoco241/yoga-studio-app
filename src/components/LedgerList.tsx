import { View, Text, StyleSheet } from 'react-native';
import { Card } from './Card';
import { colors, spacing, fontSize, fonts } from '../theme';
import { useLocale } from '../i18n';
import { formatDate } from '../hooks/useBalance';
import type { LedgerEntry } from '../hooks/usePasses';

/** Credit movements (passes added, lessons used, refunds) as a card list. */
export function LedgerList({ entries }: { entries: LedgerEntry[] }) {
  const { t } = useLocale();

  if (entries.length === 0) {
    return (
      <Card style={styles.empty}>
        <Text style={styles.muted}>{t.noHistory}</Text>
      </Card>
    );
  }

  return (
    <Card style={styles.listCard}>
      {entries.map((entry, i) => (
        <View key={entry.id}>
          {i > 0 && <View style={styles.divider} />}
          <View style={styles.row}>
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
  );
}

const styles = StyleSheet.create({
  empty: { padding: spacing[5], alignItems: 'center' },
  muted: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center' },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  rowBody: { flex: 1 },
  rowTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  rowMeta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  delta: { fontFamily: fonts.sansSb, fontSize: 15, color: colors.fgMuted },
  deltaPlus: { color: colors.primary },
});
