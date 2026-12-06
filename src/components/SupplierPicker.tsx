import { useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, fonts, radii } from '../theme';
import type { Translations } from '../i18n';
import { NewSupplierModal } from './NewSupplierModal';

export type Supplier = { id: number; name: string };

/** Highlights the typed part of a supplier name. */
function Highlighted({ name, query }: { name: string; query: string }) {
  const i = query ? name.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (i < 0) return <Text style={styles.itemText}>{name}</Text>;
  return (
    <Text style={styles.itemText}>
      {name.slice(0, i)}
      <Text style={styles.itemMatch}>{name.slice(i, i + query.length)}</Text>
      {name.slice(i + query.length)}
    </Text>
  );
}

/**
 * Supplier box with a dropdown of iCount's suppliers. Typing filters the list;
 * the last row adds what was typed as a new supplier in iCount and selects it.
 */
export function SupplierPicker({ suppliers, value, onChange, onAdded, initialText, t }: {
  suppliers: Supplier[];
  value: Supplier | null;
  onChange: (s: Supplier | null) => void;
  /** Called after a new supplier is created, so the caller can reload the list. */
  onAdded?: (s: Supplier) => void;
  /** Text to start with when nothing is selected (e.g. a name read from a receipt) */
  initialText?: string;
  t: Translations;
}) {
  const [text, setText] = useState(value?.name ?? initialText ?? '');
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);  // new-supplier window open

  const query = text.trim();
  const shown = value && text === value.name ? '' : query;
  const matches = useMemo(() => {
    const q = shown.toLowerCase();
    const list = q ? suppliers.filter((s) => s.name.toLowerCase().includes(q)) : suppliers;
    // Names that start with the text first
    return [...list].sort((a, b) =>
      Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q))
      || a.name.localeCompare(b.name, 'he'));
  }, [suppliers, shown]);
  const exact = suppliers.find((s) => s.name.trim().toLowerCase() === query.toLowerCase());

  function pick(s: Supplier) {
    setText(s.name);
    onChange(s);
    setOpen(false);
  }

  function created(s: Supplier, existed: boolean) {
    setAdding(false);
    pick(s);
    if (existed) Alert.alert(t.supplier, t.supplierAlreadyExists(s.name));
    else onAdded?.(s);
  }

  return (
    <View>
      <View style={[styles.inputRow, open && styles.inputRowOpen]}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={(v) => { setText(v); setOpen(true); if (value) onChange(null); }}
          onFocus={() => setOpen(true)}
          placeholder={t.supplierPlaceholder}
          placeholderTextColor={colors.fgMuted}
          autoCorrect={false}
        />
        {value ? (
          <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
        ) : null}
        <TouchableOpacity onPress={() => setOpen((o) => !o)} hitSlop={10}>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.fgMuted} />
        </TouchableOpacity>
      </View>

      {open && (
        <View style={styles.dropdown}>
          <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {matches.map((s) => (
              <TouchableOpacity key={s.id} style={styles.item} onPress={() => pick(s)}>
                <Highlighted name={s.name} query={shown} />
                {value?.id === s.id && <Ionicons name="checkmark" size={18} color={colors.primary} />}
              </TouchableOpacity>
            ))}
            {matches.length === 0 && !query && (
              <Text style={styles.empty}>{t.noSuppliers}</Text>
            )}
          </ScrollView>
          {query !== '' && !exact && (
            <TouchableOpacity style={styles.addRow} onPress={() => setAdding(true)}>
              <Ionicons name="add-circle" size={20} color={colors.primary} />
              <Text style={styles.addText} numberOfLines={1}>{t.addSupplierNamed(query)}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {adding && <NewSupplierModal
        visible
        initialName={query}
        onClose={() => setAdding(false)}
        onCreated={created}
        t={t}
      />}
    </View>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
    paddingHorizontal: spacing[4],
  },
  inputRowOpen: { borderColor: colors.primary, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  input: { flex: 1, paddingVertical: spacing[4], fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans },
  dropdown: {
    borderWidth: 1, borderTopWidth: 0, borderColor: colors.primary, backgroundColor: colors.card,
    borderBottomLeftRadius: radii.md, borderBottomRightRadius: radii.md, overflow: 'hidden',
  },
  list: { maxHeight: 220 },
  item: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing[4], paddingVertical: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  itemText: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans, flex: 1 },
  itemMatch: { fontFamily: fonts.sansMd, color: colors.primary },
  empty: { fontSize: fontSize.sm, color: colors.fgMuted, padding: spacing[4] },
  addRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    paddingHorizontal: spacing[4], paddingVertical: spacing[3],
    borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg,
  },
  addText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary, flex: 1 },
});
