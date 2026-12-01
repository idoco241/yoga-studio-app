import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SubScreen, Card } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useBalance } from '@/src/hooks/useBalance';
import { STUDIO_CONTACT } from '@/src/config';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export default function HelpScreen() {
  const { t } = useLocale();
  // get_my_balance also returns the studio's cancellation cutoff
  const { data: balance } = useBalance();

  const faq = [
    ...t.helpFaq,
    { q: t.helpCancelQ, a: t.helpCancelA(balance.cancelCutoffHours) },
  ];

  const contacts: { icon: IoniconName; label: string; url: string }[] = [];
  const { name, phone, email, whatsappGroup, instagram, facebook } = STUDIO_CONTACT;
  if (phone) contacts.push({ icon: 'call-outline', label: t.contactCall(name), url: `tel:${phone}` });
  if (email) contacts.push({ icon: 'mail-outline', label: t.contactEmail(name), url: `mailto:${email}` });
  if (whatsappGroup) contacts.push({ icon: 'logo-whatsapp', label: t.contactWhatsappGroup, url: whatsappGroup });
  if (instagram) contacts.push({ icon: 'logo-instagram', label: 'Instagram', url: instagram });
  if (facebook) contacts.push({ icon: 'logo-facebook', label: 'Facebook', url: facebook });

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
      {contacts.length === 0 ? (
        <Card style={styles.faqItem}>
          <Text style={styles.a}>{t.contactAtStudio}</Text>
        </Card>
      ) : (
        <Card style={styles.listCard}>
          {contacts.map((c, i) => (
            <View key={c.label}>
              {i > 0 && <View style={styles.divider} />}
              <TouchableOpacity style={styles.contactRow} activeOpacity={0.7} onPress={() => Linking.openURL(c.url)}>
                <Ionicons name={c.icon} size={22} color={colors.primary} />
                <Text style={styles.contactLabel}>{c.label}</Text>
                <Ionicons name="chevron-forward" size={20} color={colors.fgMuted} />
              </TouchableOpacity>
            </View>
          ))}
        </Card>
      )}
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
  contactRow: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  contactLabel: { flex: 1, fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
});
