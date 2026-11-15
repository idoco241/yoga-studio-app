import { View, Text, StyleSheet } from 'react-native';
import { Icon } from './Icon';
import { colors, spacing, fontSize, fonts, radii } from '../theme';
import { useLocale } from '../i18n';
import { formatDate } from '../hooks/useBalance';
import type { ClientPass } from '../hooks/usePasses';

/** One held pass: name, expiry, and lessons left (or ∞ for unlimited). */
export function PassRow({ pass }: { pass: ClientPass }) {
  const { t } = useLocale();
  const unlimited = pass.creditsRemaining === null;
  return (
    <View style={styles.row}>
      <View style={styles.iconCircle}>
        <Icon name={unlimited ? 'infinite' : 'ticket-outline'} size={18} color={colors.primary} />
      </View>
      <View style={styles.body}>
        <Text style={styles.name}>{pass.name}</Text>
        <Text style={styles.meta}>{t.validUntil(formatDate(pass.expiresAt))}</Text>
      </View>
      {!unlimited && (
        <Text style={styles.count}>
          {pass.creditsRemaining}
          <Text style={styles.countTotal}>/{pass.creditsTotal}</Text>
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], padding: spacing[4] },
  iconCircle: {
    width: 36, height: 36,
    borderRadius: radii.full,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1 },
  name: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  meta: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  count: { fontFamily: fonts.serifMd, fontSize: fontSize['2xl'], color: colors.fg },
  countTotal: { fontFamily: fonts.sans, fontSize: fontSize.sm, color: colors.fgMuted },
});
