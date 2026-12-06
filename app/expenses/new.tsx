import { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Alert, Switch, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SubScreen, Icon, PillButton } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import {
  createExpense, dayKey, fetchExpenseOptions, pickReceipt,
  type ExpenseOptions, type ReceiptImage,
} from '@/src/lib/expenses';

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Owner types an expense by hand; it is saved straight to iCount. */
export default function NewExpenseScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const [options, setOptions] = useState<ExpenseOptions | null>(null);
  const [loadError, setLoadError] = useState(false);

  const [supplierName, setSupplierName] = useState('');
  const [supplierId, setSupplierId] = useState<number | null>(null);
  const [typeId, setTypeId] = useState<number | null>(null);
  const [doctype, setDoctype] = useState<string | null>(null);
  const [docnum, setDocnum] = useState('');
  const [total, setTotal] = useState('');
  const [noVat, setNoVat] = useState(false);
  const [paid, setPaid] = useState(true);
  const [date, setDate] = useState(new Date());
  const [showDate, setShowDate] = useState(false);
  const [image, setImage] = useState<ReceiptImage | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchExpenseOptions().then(setOptions).catch(() => setLoadError(true));
  }, []);

  const query = supplierName.trim().toLowerCase();
  const suggestions = (options?.suppliers ?? [])
    .filter((s) => supplierId === null && query.length > 0 && s.name.toLowerCase().includes(query))
    .slice(0, 6);

  function attach() {
    Alert.alert(t.attachReceipt, undefined, [
      { text: t.takePhoto, onPress: async () => { const img = await pickReceipt('camera'); if (img) setImage(img); } },
      { text: t.chooseFromGallery, onPress: async () => { const img = await pickReceipt('gallery'); if (img) setImage(img); } },
      { text: t.cancel, style: 'cancel' },
    ]);
  }

  async function save() {
    const amount = Number(total.replace(',', '.'));
    if (!supplierName.trim()) { setError(t.expenseNeedSupplier); return; }
    if (typeId === null) { setError(t.expenseNeedType); return; }
    if (!(amount > 0)) { setError(t.expenseNeedAmount); return; }
    setError(null);
    setSaving(true);
    try {
      await createExpense({
        ...(supplierId ? { supplierId } : { supplierName: supplierName.trim() }),
        expenseTypeId: typeId,
        doctype: doctype ?? undefined,
        docnum: docnum.trim() || undefined,
        total: amount,
        noVat,
        date: dayKey(date),
        paid,
        image: image ?? undefined,
      });
      router.back();
    } catch {
      setError(t.expenseSaveFailed);
    } finally {
      setSaving(false);
    }
  }

  if (!options) {
    return (
      <SubScreen title={t.newExpense}>
        {loadError
          ? <Text style={styles.errorText}>{t.expensesLoadFailed}</Text>
          : <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>}
      </SubScreen>
    );
  }

  return (
    <SubScreen title={t.newExpense}>
      <Text style={styles.label}>{t.supplier}</Text>
      <TextInput
        style={styles.input}
        value={supplierName}
        onChangeText={(v) => { setSupplierName(v); setSupplierId(null); }}
        placeholder={t.supplierPlaceholder}
        placeholderTextColor={colors.fgMuted}
      />
      {suggestions.length > 0 && (
        <View style={styles.chips}>
          {suggestions.map((s) => (
            <Chip key={s.id} label={s.name} active={false} onPress={() => { setSupplierName(s.name); setSupplierId(s.id); }} />
          ))}
        </View>
      )}
      {supplierName.trim() !== '' && supplierId === null && suggestions.length === 0 && (
        <Text style={styles.hint}>{t.newSupplierHint}</Text>
      )}

      <Text style={styles.label}>{t.expenseType}</Text>
      <View style={styles.chips}>
        {options.types.map((ty) => (
          <Chip key={ty.id} label={ty.name} active={typeId === ty.id} onPress={() => setTypeId(ty.id)} />
        ))}
      </View>

      <Text style={styles.label}>{t.amountInclVat}</Text>
      <TextInput
        style={styles.input}
        value={total}
        onChangeText={setTotal}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={colors.fgMuted}
      />
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>{t.noVatOnExpense}</Text>
        <Switch value={noVat} onValueChange={setNoVat} trackColor={{ true: colors.primary }} />
      </View>

      <Text style={styles.label}>{t.supplierDocument}</Text>
      <View style={styles.chips}>
        {options.doctypes.map((d) => (
          <Chip key={d.doctype} label={d.title} active={doctype === d.doctype}
            onPress={() => setDoctype(doctype === d.doctype ? null : d.doctype)} />
        ))}
      </View>
      <TextInput
        style={[styles.input, styles.gapTop]}
        value={docnum}
        onChangeText={setDocnum}
        placeholder={t.documentNumber}
        placeholderTextColor={colors.fgMuted}
      />

      <Text style={styles.label}>{t.date}</Text>
      {Platform.OS === 'ios' ? (
        <View style={styles.iosDate}>
          <DateTimePicker value={date} mode="date" display="compact" maximumDate={new Date()}
            accentColor={colors.primary} onChange={(_, d) => d && setDate(d)} />
        </View>
      ) : (
        <>
          <TouchableOpacity style={styles.input} onPress={() => setShowDate(true)}>
            <Text style={styles.inputText}>{date.toLocaleDateString('he-IL')}</Text>
          </TouchableOpacity>
          {showDate && (
            <DateTimePicker value={date} mode="date" maximumDate={new Date()}
              onChange={(_, d) => { setShowDate(false); if (d) setDate(d); }} />
          )}
        </>
      )}

      <View style={[styles.switchRow, styles.gapTop]}>
        <Text style={styles.switchLabel}>{t.expensePaid}</Text>
        <Switch value={paid} onValueChange={setPaid} trackColor={{ true: colors.primary }} />
      </View>

      <Text style={styles.label}>{t.receiptPhoto}</Text>
      {image ? (
        <View style={styles.photoRow}>
          <Image source={{ uri: image.uri }} style={styles.photo} contentFit="cover" />
          <TouchableOpacity onPress={() => setImage(null)} hitSlop={8}>
            <Text style={styles.remove}>{t.remove}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.attach} onPress={attach}>
          <Icon name="camera-outline" size={18} color={colors.primary} />
          <Text style={styles.attachText}>{t.attachReceipt}</Text>
        </TouchableOpacity>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}
      <PillButton onPress={save} loading={saving} fullWidth style={styles.save}>{t.saveExpense}</PillButton>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  label: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.fg, marginBottom: spacing[2], marginTop: spacing[4] },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
    padding: spacing[4], fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans,
  },
  inputText: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans },
  gapTop: { marginTop: spacing[2] },
  hint: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: spacing[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: {
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radii.full,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans },
  chipTextActive: { color: colors.primaryFg },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[3] },
  switchLabel: { fontSize: fontSize.sm, color: colors.fg, fontFamily: fonts.sans, flex: 1 },
  iosDate: { alignItems: 'flex-start' },
  attach: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[4],
    borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radii.md,
  },
  attachText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  photo: { width: 72, height: 96, borderRadius: radii.sm, backgroundColor: colors.muted },
  remove: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.destructive },
  errorText: { fontSize: fontSize.sm, color: colors.destructive, marginTop: spacing[4] },
  save: { marginTop: spacing[6] },
});
