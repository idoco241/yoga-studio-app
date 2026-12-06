import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SubScreen, Card } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale, type Translations } from '@/src/i18n';
import { addExpenseType, deleteExpenseType, fetchExpenseOptions, renameExpenseType } from '@/src/lib/expenses';

type ExpenseType = { id: number; name: string };

function errorText(t: Translations, e: unknown): string {
  const msg = (e as Error)?.message ?? '';
  if (msg.includes('expense_type_not_deletable')) return t.expenseTypeInUse;
  return t.expenseTypeSaveFailed;
}

/** One type: its name, a pencil for inline rename and a delete button. */
function TypeRow({ type, onRename, onDelete }: {
  type: ExpenseType;
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(type.name);
  const [busy, setBusy] = useState(false);

  async function save() {
    const name = draft.trim();
    if (!name || name === type.name) { setDraft(type.name); setEditing(false); return; }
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
      <Text style={styles.rowName}>{type.name}</Text>
      <TouchableOpacity onPress={() => { setDraft(type.name); setEditing(true); }} hitSlop={8}>
        <Ionicons name="pencil" size={18} color={colors.fgMuted} />
      </TouchableOpacity>
      <TouchableOpacity onPress={onDelete} hitSlop={8}>
        <Ionicons name="trash-outline" size={18} color={colors.destructive} />
      </TouchableOpacity>
    </View>
  );
}

/**
 * Owner edits the expense types. They live in iCount: every change here is
 * made there, and changes made in iCount show up here on the next visit.
 */
export default function ExpenseTypesScreen() {
  const { t } = useLocale();
  const [types, setTypes] = useState<ExpenseType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);

  const reload = useCallback(async () => {
    try {
      const o = await fetchExpenseOptions();
      setTypes(o.types);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  async function add() {
    const name = newName.trim();
    if (!name) return;
    if (types.some((ty) => ty.name.trim() === name)) { Alert.alert(t.expenseTypes, t.expenseTypeExists); return; }
    setAdding(true);
    try {
      await addExpenseType(name);
      setNewName('');
      await reload();
    } catch (e) {
      Alert.alert(t.expenseTypes, errorText(t, e));
    } finally {
      setAdding(false);
    }
  }

  async function rename(id: number, name: string): Promise<boolean> {
    try {
      await renameExpenseType(id, name);
      await reload();
      return true;
    } catch (e) {
      Alert.alert(t.expenseTypes, errorText(t, e));
      return false;
    }
  }

  function confirmDelete(type: ExpenseType) {
    Alert.alert(t.deletePresetTitle(type.name), t.deleteExpenseTypeBody, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExpenseType(type.id);
            await reload();
          } catch (e) {
            Alert.alert(t.expenseTypes, errorText(t, e));
          }
        },
      },
    ]);
  }

  return (
    <SubScreen title={t.expenseTypes}>
      <Text style={styles.hint}>{t.expenseTypesHint}</Text>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : loadError ? (
        <Text style={styles.hint}>{t.expensesLoadFailed}</Text>
      ) : (
        <Card style={styles.listCard}>
          {types.map((ty, i) => (
            <View key={ty.id}>
              {i > 0 && <View style={styles.divider} />}
              <TypeRow type={ty} onRename={(name) => rename(ty.id, name)} onDelete={() => confirmDelete(ty)} />
            </View>
          ))}
          {types.length > 0 && <View style={styles.divider} />}
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.rowInput]}
              value={newName}
              onChangeText={setNewName}
              placeholder={t.addPresetPlaceholder}
              placeholderTextColor={colors.fgSubtle}
              returnKeyType="done"
              onSubmitEditing={add}
              editable={!adding}
            />
            {adding ? <ActivityIndicator color={colors.primary} /> : (
              <TouchableOpacity onPress={add} disabled={!newName.trim()} hitSlop={8}>
                <Ionicons name="add-circle" size={28} color={newName.trim() ? colors.primary : colors.fgSubtle} />
              </TouchableOpacity>
            )}
          </View>
        </Card>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginBottom: spacing[3], lineHeight: 18 },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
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
