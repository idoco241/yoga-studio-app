import { useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { KEYBOARD_OFFSET } from '@/src/lib/keyboard';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { supabase } from '@/src/lib/supabase';
import { type Balance, toBalance, balanceLabel, hasActivePass } from '@/src/hooks/useBalance';

interface ClientRow {
  id: string;
  name: string;
  balance: Balance;
}

export default function ClientsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();

  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    supabase.rpc('get_clients_overview').then(({ data, error: err }) => {
      if (cancelled) return;
      if (err) {
        setError(err.message);
      } else {
        setError(null);
        setClients((data ?? []).map((r: any) => ({
          id: r.client_id,
          name: r.display_name || '—',
          balance: toBalance(r),
        })));
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? clients.filter((c) => c.name.toLowerCase().includes(q)) : clients;
  }, [clients, query]);

  const topPad = insets.top + spacing[4];
  const bottomPad = (Platform.OS === 'android' ? insets.bottom : 0) + spacing[6];

  return (
    <KeyboardAwareScrollView
      style={styles.scroll}
      contentContainerStyle={{ paddingBottom: bottomPad }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      bottomOffset={KEYBOARD_OFFSET}
    >
      <TouchableOpacity style={[styles.back, { paddingTop: topPad }]} onPress={() => router.back()}>
        <Icon name="chevron-left" size={22} color={colors.fg} />
        <Text style={styles.backLabel}>Back</Text>
      </TouchableOpacity>

      <View style={styles.body}>
        <Text style={styles.title}>{t.clientsTitle}</Text>

        <View style={styles.search}>
          <Icon name="search" size={16} color={colors.fgMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={t.searchClients}
            placeholderTextColor={colors.fgSubtle}
            autoCorrect={false}
          />
        </View>

        {loading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}

        {!loading && error && (
          <View style={styles.center}>
            <Text style={styles.muted}>{error}</Text>
          </View>
        )}

        {!loading && !error && filtered.length === 0 && (
          <View style={styles.center}>
            <Text style={styles.muted}>{t.noClients}</Text>
          </View>
        )}

        {!loading && !error && filtered.length > 0 && (
          <Card style={styles.listCard}>
            {filtered.map((c, i) => {
              const active = hasActivePass(c.balance);
              return (
                <View key={c.id}>
                  {i > 0 && <View style={styles.divider} />}
                  <TouchableOpacity
                    style={styles.row}
                    activeOpacity={0.7}
                    onPress={() => router.push({ pathname: '/clients/[id]', params: { id: c.id, name: c.name } } as any)}
                  >
                    <View style={styles.rowBody}>
                      <Text style={styles.name}>{c.name}</Text>
                      <Text style={[styles.balance, !active && styles.balanceEmpty]}>
                        {balanceLabel(c.balance, t)}
                      </Text>
                    </View>
                    <Icon name="chevron-right" size={18} color={colors.fgMuted} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </Card>
        )}
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[3],
  },
  backLabel: { fontFamily: fonts.sans, fontSize: fontSize.sm, color: colors.fg },
  body: { padding: spacing[6], paddingTop: spacing[2] },
  title: {
    fontFamily: fonts.serif,
    fontSize: fontSize['3xl'],
    color: colors.fg,
    lineHeight: 40,
    marginBottom: spacing[4],
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    marginBottom: spacing[4],
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontFamily: fonts.sans,
    fontSize: fontSize.sm,
    color: colors.fg,
  },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  muted: { fontSize: fontSize.sm, color: colors.fgMuted, textAlign: 'center' },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  rowBody: { flex: 1 },
  name: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  balance: { fontSize: fontSize.xs, color: colors.primary, marginTop: 2 },
  balanceEmpty: { color: colors.fgMuted },
});
