import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fonts, radii } from '@/src/theme';

/** A list entry: its name, a pencil for inline rename and a delete button. */
export function EditableRow({ name, onRename, onDelete }: {
  name: string;
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);

  async function save() {
    const name = draft.trim();
    if (!name || name === name) { setDraft(name); setEditing(false); return; }
    setBusy(true);
    const ok = await onRename(name);
    setBusy(false);
    if (ok) setEditing(false);
  }

  if (editing) {
    return (
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.rowInput]}
          value={draft}
          onChangeText={setDraft}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={save}
          editable={!busy}
        />
        {busy ? <ActivityIndicator color={colors.primary} /> : (
          <TouchableOpacity onPress={save} hitSlop={8}>
            <Ionicons name="checkmark-circle" size={26} color={colors.primary} />
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Text style={styles.rowName}>{name}</Text>
      <TouchableOpacity onPress={() => { setDraft(name); setEditing(true); }} hitSlop={8}>
        <Ionicons name="pencil" size={18} color={colors.fgMuted} />
      </TouchableOpacity>
      <TouchableOpacity onPress={onDelete} hitSlop={8}>
        <Ionicons name="trash-outline" size={18} color={colors.destructive} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[3],
    paddingHorizontal: spacing[4], paddingVertical: spacing[3], minHeight: 52,
  },
  rowName: { flex: 1, fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2],
    fontFamily: fonts.sans, fontSize: 15, color: colors.fg, backgroundColor: colors.bg,
  },
  rowInput: { flex: 1 },
});
