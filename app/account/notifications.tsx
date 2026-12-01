import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Platform, Linking, AppState, ActivityIndicator } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { SubScreen, Card, PillButton } from '@/src/components';
import { colors, spacing, fontSize, fonts } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth, registerPushToken } from '@/src/lib/auth';

type Status = 'loading' | 'granted' | 'askable' | 'blocked' | 'unsupported';

async function readStatus(): Promise<Status> {
  if (Platform.OS === 'web') return 'unsupported';
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return 'granted';
  return canAskAgain ? 'askable' : 'blocked';
}

export default function NotificationsScreen() {
  const { t } = useLocale();
  const { session } = useAuth();
  const [status, setStatus] = useState<Status>('loading');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => { readStatus().then(setStatus); }, []);

  useFocusEffect(refresh);

  // Re-check when the user comes back from the phone's settings app
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  async function turnOn() {
    setBusy(true);
    const { status: next } = await Notifications.requestPermissionsAsync();
    if (next === 'granted' && session) await registerPushToken(session.user.id);
    setBusy(false);
    refresh();
  }

  const on = status === 'granted';

  return (
    <SubScreen title={t.profileMenu.notifications}>
      {status === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : status === 'unsupported' ? (
        <Card style={styles.card}>
          <Text style={styles.body}>{t.notificationsWeb}</Text>
        </Card>
      ) : (
        <>
          <Card style={styles.card}>
            <View style={styles.statusRow}>
              <Ionicons
                name={on ? 'notifications' : 'notifications-off-outline'}
                size={24}
                color={on ? colors.primary : colors.fgMuted}
              />
              <Text style={styles.statusText}>{on ? t.notificationsOn : t.notificationsOff}</Text>
            </View>
            <Text style={styles.body}>
              {status === 'blocked' ? t.notificationsBlocked : t.notificationsAbout}
            </Text>
          </Card>

          {status === 'askable' ? (
            <PillButton fullWidth onPress={turnOn} disabled={busy} style={styles.btn}>
              {t.turnOnNotifications}
            </PillButton>
          ) : (
            <PillButton fullWidth variant="outline" onPress={() => Linking.openSettings()} style={styles.btn}>
              {t.openSettings}
            </PillButton>
          )}
        </>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  card: { padding: spacing[5], gap: spacing[3] },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  statusText: { fontFamily: fonts.sansMd, fontSize: 16, color: colors.fg },
  body: { fontSize: fontSize.sm, color: colors.fgMuted, lineHeight: 20 },
  btn: { marginTop: spacing[4] },
});
