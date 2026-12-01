import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from './Card';
import { colors, spacing, fontSize, fonts } from '../theme';
import { useLocale } from '../i18n';
import { STUDIO_CONTACT } from '../config';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * Tappable studio contact options (call, email, WhatsApp group, socials).
 * Options with no value in STUDIO_CONTACT are hidden.
 * `only` limits it to direct contact with Ronny (phone + email).
 */
export function ContactList({ only }: { only?: 'direct' }) {
  const { t } = useLocale();
  const { name, phone, email, whatsappGroup, instagram, facebook } = STUDIO_CONTACT;

  const contacts: { icon: IoniconName; label: string; url: string }[] = [];
  if (phone) contacts.push({ icon: 'call-outline', label: t.contactCall(name), url: `tel:${phone}` });
  if (email) contacts.push({ icon: 'mail-outline', label: t.contactEmail(name), url: `mailto:${email}` });
  if (only !== 'direct') {
    if (whatsappGroup) contacts.push({ icon: 'logo-whatsapp', label: t.contactWhatsappGroup, url: whatsappGroup });
    if (instagram) contacts.push({ icon: 'logo-instagram', label: 'Instagram', url: instagram });
    if (facebook) contacts.push({ icon: 'logo-facebook', label: 'Facebook', url: facebook });
  }

  if (contacts.length === 0) {
    return (
      <Card style={styles.fallback}>
        <Text style={styles.fallbackText}>{t.contactAtStudio}</Text>
      </Card>
    );
  }

  return (
    <Card style={styles.listCard}>
      {contacts.map((c, i) => (
        <View key={c.label}>
          {i > 0 && <View style={styles.divider} />}
          <TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={() => Linking.openURL(c.url)}>
            <Ionicons name={c.icon} size={22} color={colors.primary} />
            <Text style={styles.label}>{c.label}</Text>
            <Ionicons name="chevron-forward" size={20} color={colors.fgMuted} />
          </TouchableOpacity>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  label: { flex: 1, fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  fallback: { padding: spacing[4] },
  fallbackText: { fontSize: fontSize.sm, color: colors.fgMuted, lineHeight: 20 },
});
