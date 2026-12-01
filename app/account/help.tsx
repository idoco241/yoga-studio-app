import { View, Text, StyleSheet } from 'react-native';
import { SubScreen, Card, ContactList } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useBalance } from '@/src/hooks/useBalance';

export default function HelpScreen() {
  const { t } = useLocale();
  // get_my_balance also returns the studio's cancellation cutoff
  const { data: balance } = useBalance();

  const faq = [
    ...t.helpFaq,
    { q: t.helpCancelQ, a: t.helpCancelA(balance.cancelCutoffHours) },
  ];

  return (
    <SubScreen title={t.profileMenu.help}>
      <Text style={styles.sectionLabel}>{t.helpHowItWorks}</Text>
      <Card style={styles.listCard}>
        {faq.map((item, i) => (
          <View key={i}>
            {i > 0 && <View style={styles.divider} />}
            <View style={styles.faqItem}>
              <Text style={styles.q}>{item.q}</Text>
              <Text style={styles.a}>{item.a}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Text style={[styles.sectionLabel, styles.sectionGap]}>{t.contactStudio}</Text>
      <ContactList />
    </SubScreen>
  );
}

const styles = StyleSheet.create({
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
  faqItem: { padding: spacing[4] },
  q: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg, marginBottom: spacing[1] },
  a: { fontSize: fontSize.sm, color: colors.fgMuted, lineHeight: 20 },
});
