import { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { colors, spacing, fontSize, fonts, radii } from '../theme';
import type { Translations } from '../i18n';
import { addSupplier, SupplierExists } from '../lib/expenses';
import type { Supplier } from './SupplierPicker';

/** Israeli ID / company number check digit (9 digits, zero-padded). */
function validIsraeliId(id: string): boolean {
  if (!/^\d{5,9}$/.test(id)) return false;
  const d = id.padStart(9, '0');
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let n = Number(d[i]) * ((i % 2) + 1);
    if (n > 9) n -= 9;
    sum += n;
  }
  return sum % 10 === 0;
}

/**
 * New supplier in iCount: name, ID / company number and email,
 * like iCount's own "יצירת ספק חדש" window. Mount it only while open, so
 * each opening starts from a fresh form with the typed name.
 */
export function NewSupplierModal({ visible, initialName, onClose, onCreated, t }: {
  visible: boolean;
  initialName: string;
  onClose: () => void;
  onCreated: (s: Supplier, existed: boolean) => void;
  t: Translations;
}) {
  const [name, setName] = useState(initialName);
  const [vatId, setVatId] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const n = name.trim();
    const v = vatId.trim();
    const e = email.trim();
    if (!n) { setError(t.supplierNameRequired); return; }
    if (v && !validIsraeliId(v)) { setError(t.supplierVatInvalid); return; }
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { setError(t.supplierEmailInvalid); return; }
    setError(null);
    setSaving(true);
    try {
      const created = await addSupplier({ name: n, vatId: v || undefined, email: e || undefined });
      onCreated(created, false);
    } catch (err) {
      if (err instanceof SupplierExists) { onCreated(err.supplier, true); return; }
      const msg = (err as Error).message;
      setError(msg.includes('duplicate_vat_id') ? t.supplierVatDuplicate : t.supplierAddFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={saving ? undefined : onClose}>
          <Pressable style={styles.card} onPress={() => {}}>
            <Text style={styles.title}>{t.newSupplierTitle}</Text>
            <View style={styles.sep} />

            <View style={styles.body}>
              <Text style={styles.label}>{t.supplierNameLabel}</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                autoFocus
                placeholderTextColor={colors.fgMuted}
              />

              <Text style={styles.label}>{t.supplierVatLabel}</Text>
              <TextInput
                style={styles.input}
                value={vatId}
                onChangeText={(x) => setVatId(x.replace(/\D/g, '').slice(0, 9))}
                keyboardType="number-pad"
                placeholder={t.optional}
                placeholderTextColor={colors.fgMuted}
              />

              <Text style={styles.label}>{t.supplierEmailLabel}</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={t.optional}
                placeholderTextColor={colors.fgMuted}
              />

              {error && <Text style={styles.error}>{error}</Text>}
            </View>

            <View style={styles.footer}>
              <TouchableOpacity style={styles.cancel} onPress={onClose} disabled={saving}>
                <Text style={styles.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.save} onPress={save} disabled={saving}>
                {saving
                  ? <ActivityIndicator color={colors.primaryFg} />
                  : <Text style={styles.saveText}>{t.save}</Text>}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: spacing[5] },
  card: { backgroundColor: colors.card, borderRadius: radii.lg, overflow: 'hidden' },
  title: { fontFamily: fonts.serifMd, fontSize: fontSize.xl, color: colors.fg, padding: spacing[5] },
  sep: { height: 1, backgroundColor: colors.border },
  body: { paddingHorizontal: spacing[5], paddingBottom: spacing[5] },
  label: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg, marginTop: spacing[4], marginBottom: spacing[2] },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.bg,
    paddingHorizontal: spacing[4], paddingVertical: spacing[3], fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans,
  },
  error: { fontSize: fontSize.sm, color: colors.destructive, marginTop: spacing[3] },
  footer: {
    flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3],
    borderTopWidth: 1, borderTopColor: colors.border, padding: spacing[4],
  },
  cancel: {
    flex: 1, alignItems: 'center', paddingVertical: spacing[3],
    borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
  },
  cancelText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg },
  save: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing[3], backgroundColor: colors.primary, borderRadius: radii.md },
  saveText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primaryFg },
});
