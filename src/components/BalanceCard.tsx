import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from './Card';
import { Icon } from './Icon';
import { PillButton } from './PillButton';
import { colors, spacing, fontSize, fonts, radii } from '../theme';
import { useLocale } from '../i18n';
import { type Balance, balanceLabel, formatDate, hasActivePass } from '../hooks/useBalance';

/** Shows the client's pass balance with a shortcut to the passes screen. */
export function BalanceCard({ balance, style }: { balance: Balance; style?: ViewStyle }) {
  const router = useRouter();
  const { t } = useLocale();
  const active = hasActivePass(balance);

  // With an unlimited pass, remaining card lessons are secondary information
  const sub = !active
    ? t.noActivePassSub
    : balance.unlimitedUntil
      ? (balance.credits > 0 ? `+ ${t.lessonsLeft(balance.credits)}` : null)
      : (balance.nextExpiry ? t.validUntil(formatDate(balance.nextExpiry)) : null);

  return (
    <Card style={{ ...styles.card, ...style }}>
      <View style={[styles.iconCircle, !active && styles.iconCircleEmpty]}>
        <Icon name="ticket-outline" size={22} color={active ? colors.primary : colors.fgMuted} />
      </View>
      <View style={styles.body}>
        <Text style={styles.label}>{balanceLabel(balance, t)}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
      <PillButton
        size="sm"
        variant={active ? 'soft' : 'primary'}
        onPress={() => router.push('/passes' as any)}
      >
        {active ? t.myPasses : t.buyPass}
      </PillButton>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[4],
  },
  iconCircle: {
    width: 44, height: 44,
    borderRadius: radii.full,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleEmpty: { backgroundColor: colors.muted },
  body: { flex: 1 },
  label: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  sub: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
});
