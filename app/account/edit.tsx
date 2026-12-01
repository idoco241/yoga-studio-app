import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { SubScreen, PillButton } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { supabase } from '@/src/lib/supabase';

export default function EditProfileScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { session, profile, refreshProfile } = useAuth();

  const [name, setName] = useState(profile?.display_name ?? '');
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const unchanged = trimmed === (profile?.display_name ?? '');

  async function save() {
    if (!session) return;
    if (!trimmed) {
      Alert.alert(t.nameRequired);
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: trimmed })
      .eq('id', session.user.id);
    if (error) {
      setSaving(false);
      Alert.alert('Error', error.message);
      return;
    }
    await refreshProfile();
    setSaving(false);
    router.back();
  }

  return (
    <SubScreen title={t.profileMenu.myProfile}>
      <View style={styles.field}>
        <Text style={styles.label}>{t.displayNameLabel}</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          placeholderTextColor={colors.fgSubtle}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={save}
          editable={!saving}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t.emailLabel}</Text>
        <TextInput
          style={[styles.input, styles.inputDisabled]}
          value={session?.user.email ?? ''}
          editable={false}
        />
        <Text style={styles.hint}>{t.emailCantChange}</Text>
      </View>

      <PillButton fullWidth onPress={save} disabled={saving || unchanged || !trimmed} style={styles.save}>
        {saving ? '…' : t.save}
      </PillButton>

      <TouchableOpacity style={styles.deleteLink} onPress={() => router.push('/account/delete' as any)}>
        <Text style={styles.deleteText}>{t.deleteAccount}</Text>
      </TouchableOpacity>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing[5] },
  label: {
    fontFamily: fonts.sansMd,
    fontSize: fontSize.sm,
    color: colors.fgMuted,
    marginBottom: spacing[1],
  },
  input: {
    height: 48,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing[4],
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.fg,
    backgroundColor: colors.card,
  },
  inputDisabled: { color: colors.fgMuted, backgroundColor: colors.bg },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: spacing[1] },
  save: { marginTop: spacing[2] },
  deleteLink: { marginTop: spacing[8], paddingVertical: spacing[3], alignItems: 'center' },
  deleteText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.destructive },
});
