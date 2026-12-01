import { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SubScreen, Card } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { supabase } from '@/src/lib/supabase';
import { useBalance, hasActivePass, balanceLabel } from '@/src/hooks/useBalance';
import { STUDIO_CONTACT } from '@/src/config';

/** Alert.alert buttons don't work on react-native-web, so fall back to the browser dialogs there. */
function confirmDestructive(title: string, message: string, confirmLabel: string, cancelLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

export default function DeleteAccountScreen() {
  const { t } = useLocale();
  const { profile } = useAuth();
  const { data: balance, loading } = useBalance();
  const [deleting, setDeleting] = useState(false);

  const isClient = profile?.role === 'client';

  async function onDelete() {
    const ok = await confirmDestructive(t.deleteAccountConfirmTitle, t.deleteAccountConfirmBody, t.deleteAccount, t.cancel);
    if (!ok) return;

    setDeleting(true);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      setDeleting(false);
      Alert.alert('Error', error.message);
      return;
    }
    // The user no longer exists, so only clear the local session.
    // The root layout then redirects to login.
    Alert.alert(t.accountDeleted);
    await supabase.auth.signOut({ scope: 'local' });
  }

  if (!isClient) {
    return (
      <SubScreen title={t.deleteAccount}>
        <Card style={styles.card}>
          <Text style={styles.body}>{t.deleteStaffAccount(STUDIO_CONTACT.name)}</Text>
        </Card>
      </SubScreen>
    );
  }

  return (
    <SubScreen title={t.deleteAccount}>
      <Card style={styles.card}>
        <Text style={styles.heading}>{t.deleteAccountWhat}</Text>
        {t.deleteAccountItems.map((item) => (
          <View key={item} style={styles.bullet}>
            <Ionicons name="close-circle-outline" size={18} color={colors.fgMuted} />
            <Text style={styles.body}>{item}</Text>
          </View>
        ))}
      </Card>

      {!loading && hasActivePass(balance) && (
        <Card style={{ ...styles.card, ...styles.warning }}>
          <Ionicons name="warning-outline" size={20} color={colors.destructive} />
          <Text style={[styles.body, styles.warningText]}>
            {t.deleteAccountBalance(balanceLabel(balance, t))}
          </Text>
        </Card>
      )}

      <Text style={styles.final}>{t.deleteAccountFinal}</Text>

      <TouchableOpacity
        style={[styles.deleteBtn, deleting && styles.disabled]}
        onPress={onDelete}
        disabled={deleting}
        activeOpacity={0.8}
      >
        {deleting
          ? <ActivityIndicator color="#fff" />
          : <Text style={styles.deleteText}>{t.deleteMyAccount}</Text>}
      </TouchableOpacity>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[5], gap: spacing[3], marginBottom: spacing[4] },
  heading: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  bullet: { flexDirection: 'row', gap: spacing[2], alignItems: 'flex-start' },
  body: { flex: 1, fontSize: fontSize.sm, color: colors.fgMuted, lineHeight: 20 },
  warning: { flexDirection: 'row', alignItems: 'flex-start', borderColor: colors.destructive, borderWidth: 1 },
  warningText: { color: colors.fg },
  final: { fontSize: fontSize.sm, color: colors.fgMuted, marginBottom: spacing[4], textAlign: 'center' },
  deleteBtn: {
    height: 48,
    borderRadius: radii.full,
    backgroundColor: colors.destructive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.6 },
  deleteText: { fontFamily: fonts.sansMd, fontSize: 15, color: '#fff' },
});
