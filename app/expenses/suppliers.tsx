import { useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SubScreen, Card, EditableRow, NewSupplierModal, type Supplier } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale, type Translations } from '@/src/i18n';
import { deleteSupplier, fetchExpenseOptions, renameSupplier } from '@/src/lib/expenses';

function errorText(t: Translations, e: unknown): string {
  const msg = (e as Error)?.message ?? '';
  if (msg.includes('supplier_cannot_be_deleted')) return t.supplierInUse;
  if (msg.includes('duplicate_supplier_name')) return t.supplierNameTaken;
  return t.supplierSaveFailed;
}

/**
 * Owner edits the supplier list. Suppliers live in iCount: every change here is
 * made there, and changes made in iCount show up here on the next visit.
 */
export default function SuppliersScreen() {
  const { t } = useLocale();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const reload = useCallback(async () => {
    try {
      const o = await fetchExpenseOptions();
      setSuppliers([...o.suppliers].sort((a, b) => a.name.localeCompare(b.name, 'he')));
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? suppliers.filter((s) => s.name.toLowerCase().includes(q)) : suppliers;
  }, [suppliers, query]);

  async function rename(id: number, name: string): Promise<boolean> {
    if (suppliers.some((s) => s.id !== id && s.name.trim().toLowerCase() === name.toLowerCase())) {
      Alert.alert(t.suppliers, t.supplierNameTaken);
      return false;
    }
    try {
      await renameSupplier(id, name);
      await reload();
      return true;
    } catch (e) {
      Alert.alert(t.suppliers, errorText(t, e));
      return false;
    }
  }

  function confirmDelete(s: Supplier) {
    Alert.alert(t.deletePresetTitle(s.name), t.deleteSupplierBody, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSupplier(s.id);
            await reload();
          } catch (e) {
            Alert.alert(t.suppliers, errorText(t, e));
          }
        },
      },
    ]);
  }

  return (
    <SubScreen title={t.suppliers}>
      <Text style={styles.hint}>{t.suppliersHint}</Text>

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.fgMuted} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={t.searchSuppliers}
          placeholderTextColor={colors.fgSubtle}
          autoCorrect={false}
        />
        {query !== '' && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.fgMuted} />
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity style={styles.addBtn} onPress={() => setAdding(true)}>
        <Ionicons name="add-circle" size={22} color={colors.primary} />
        <Text style={styles.addText}>{query.trim() ? t.addSupplierNamed(query.trim()) : t.addSupplier}</Text>
      </TouchableOpacity>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : loadError ? (
        <Text style={styles.hint}>{t.expensesLoadFailed}</Text>
      ) : shown.length === 0 ? (
        <Text style={styles.hint}>{t.noSuppliers}</Text>
      ) : (
        <Card style={styles.listCard}>
          {shown.map((s, i) => (
            <View key={s.id}>
              {i > 0 && <View style={styles.divider} />}
              <EditableRow name={s.name} onRename={(name) => rename(s.id, name)} onDelete={() => confirmDelete(s)} />
            </View>
          ))}
        </Card>
      )}

      {adding && (
        <NewSupplierModal
          visible
          initialName={query.trim()}
          onClose={() => setAdding(false)}
          onCreated={() => { setAdding(false); setQuery(''); reload(); }}
          t={t}
        />
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginBottom: spacing[3], lineHeight: 18 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
    paddingHorizontal: spacing[3], backgroundColor: colors.card,
  },
  searchInput: { flex: 1, paddingVertical: spacing[3], fontFamily: fonts.sans, fontSize: 15, color: colors.fg },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: spacing[3] },
  addText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  listCard: { padding: 0, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing[4] },
});
