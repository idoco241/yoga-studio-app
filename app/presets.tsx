import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SubScreen, Card } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useClassPresets, type ClassPreset, type PresetKind } from '@/src/hooks/useClassPresets';

/** One preset: shows its name; the pencil switches to an inline rename box. */
function PresetRow({ preset, onRename, onDelete }: {
  preset: ClassPreset;
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(preset.name);
  const [busy, setBusy] = useState(false);

  async function save() {
    const name = draft.trim();
    if (!name || name === preset.name) {
      setDraft(preset.name);
      setEditing(false);
      return;
    }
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
        {busy ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <TouchableOpacity onPress={save} hitSlop={8}>
            <Ionicons name="checkmark-circle" size={26} color={colors.primary} />
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Text style={styles.rowName}>{preset.name}</Text>
      <TouchableOpacity onPress={() => setEditing(true)} hitSlop={8}>
        <Ionicons name="pencil" size={18} color={colors.fgMuted} />
      </TouchableOpacity>
      <TouchableOpacity onPress={onDelete} hitSlop={8}>
        <Ionicons name="trash-outline" size={18} color={colors.destructive} />
      </TouchableOpacity>
    </View>
  );
}

export default function PresetsScreen() {
  const { t } = useLocale();
  const { categories, titles, loading, error, add, rename, remove } = useClassPresets();
  const [newCategory, setNewCategory] = useState('');
  const [newTitle, setNewTitle] = useState('');

  async function handleAdd(kind: PresetKind) {
    const name = (kind === 'category' ? newCategory : newTitle).trim();
    if (!name) return;
    const err = await add(kind, name);
    if (err) { Alert.alert('Error', err); return; }
    if (kind === 'category') setNewCategory(''); else setNewTitle('');
  }

  async function handleRename(id: string, name: string): Promise<boolean> {
    const err = await rename(id, name);
    if (err) { Alert.alert('Error', err); return false; }
    return true;
  }

  function confirmDelete(preset: ClassPreset) {
    const body = preset.kind === 'category' ? t.deleteCategoryBody : t.deleteTitleBody;
    Alert.alert(t.deletePresetTitle(preset.name), body, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          const err = await remove(preset.id);
          if (err) Alert.alert('Error', err);
        },
      },
    ]);
  }

  function section(kind: PresetKind, label: string, hint: string, list: ClassPreset[], value: string, setValue: (v: string) => void) {
    return (
      <>
        <Text style={styles.sectionLabel}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
        <Card style={styles.listCard}>
          {list.map((p, i) => (
            <View key={p.id}>
              {i > 0 && <View style={styles.divider} />}
              <PresetRow
                preset={p}
                onRename={(name) => handleRename(p.id, name)}
                onDelete={() => confirmDelete(p)}
              />
            </View>
          ))}
          {list.length > 0 && <View style={styles.divider} />}
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.rowInput]}
              value={value}
              onChangeText={setValue}
              placeholder={t.addPresetPlaceholder}
              placeholderTextColor={colors.fgSubtle}
              returnKeyType="done"
              onSubmitEditing={() => handleAdd(kind)}
            />
            <TouchableOpacity onPress={() => handleAdd(kind)} disabled={!value.trim()} hitSlop={8}>
              <Ionicons name="add-circle" size={28} color={value.trim() ? colors.primary : colors.fgSubtle} />
            </TouchableOpacity>
          </View>
        </Card>
      </>
    );
  }

  return (
    <SubScreen title={t.presetsTitle}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error ? (
        <Text style={styles.hint}>{error}</Text>
      ) : (
        <>
          {section('category', t.categoryLabel, t.categoriesHint, categories, newCategory, setNewCategory)}
          <View style={styles.sectionGap} />
          {section('title', t.lessonNamesLabel, t.lessonNamesHint, titles, newTitle, setNewTitle)}
        </>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  sectionLabel: {
    fontFamily: fonts.sansMd,
    fontSize: 12,
    color: colors.fgMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: spacing[1],
  },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginBottom: spacing[2], lineHeight: 18 },
  sectionGap: { height: spacing[6] },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    minHeight: 52,
  },
  rowName: { flex: 1, fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.fg,
    backgroundColor: colors.bg,
  },
  rowInput: { flex: 1 },
});
