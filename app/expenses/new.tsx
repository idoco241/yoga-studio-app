import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Switch, Platform, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  SubScreen, PillButton, ReceiptAttachment, SupplierPicker, FieldLabel, RequiredSummary, missingInput, chooseReceipt,
  type Supplier,
} from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import {
  createExpense, dayKey, fetchExpenseOptions, scanReceipt,
  type ExpenseOptions, type ReceiptImage,
} from '@/src/lib/expenses';

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** 'YYYY-MM-DD' → local date (null when missing). */
function parseDay(s: string | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/**
 * Owner records an expense: typed by hand, or filled in by scanning the
 * receipt (iCount's OCR only reads it). Nothing exists in iCount until Save.
 */
export default function NewExpenseScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const [options, setOptions] = useState<ExpenseOptions | null>(null);
  const [loadError, setLoadError] = useState(false);

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [typeId, setTypeId] = useState<number | null>(null);
  const [doctype, setDoctype] = useState<string | null>(null);
  const [docnum, setDocnum] = useState('');
  const [total, setTotal] = useState('');
  const [noVat, setNoVat] = useState(false);
  const [paid, setPaid] = useState(true);
  const [supplierExempt, setSupplierExempt] = useState(false);
  const [date, setDate] = useState(new Date());
  const [showDate, setShowDate] = useState(false);
  const [image, setImage] = useState<ReceiptImage | null>(null);
  // A receipt read by iCount: its file is attached on save (instead of image)
  const [scanned, setScanned] = useState<{ fileId: number; uri: string; kind: string; read: boolean } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [supplierText, setSupplierText] = useState<string | undefined>(undefined);  // name read, not in the list
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);   // Save pressed once: show what is missing

  // Reload on every visit so type changes (here or in iCount) show up
  useFocusEffect(useCallback(() => {
    fetchExpenseOptions()
      .then((o) => {
        setOptions(o);
        setTypeId((cur) => (cur !== null && o.types.some((ty) => ty.id === cur) ? cur : null));
        // A supplier renamed or deleted on the Suppliers screen
        setSupplier((cur) => (cur ? o.suppliers.find((x) => x.id === cur.id) ?? null : cur));
      })
      .catch(() => setLoadError(true));
  }, []));

  // Reads the receipt with iCount and fills the form. Saves nothing.
  async function scan() {
    const file = await chooseReceipt(t, t.scanReceipt);
    if (!file) return;
    setScanning(true);
    try {
      const r = await scanReceipt(file);
      const known = r.supplierId ? options?.suppliers.find((x) => x.id === r.supplierId) : undefined;
      if (known) { setSupplier(known); setSupplierText(undefined); }
      else if (r.supplierName) { setSupplier(null); setSupplierText(r.supplierName); }
      if (r.expenseTypeId && options?.types.some((ty) => ty.id === r.expenseTypeId)) setTypeId(r.expenseTypeId);
      if (r.doctype) setDoctype(r.doctype);
      if (r.docnum) setDocnum(r.docnum);
      if (r.total) setTotal(String(r.total));
      const day = parseDay(r.date);
      if (day) setDate(day);
      setImage(null);
      setScanned({ fileId: r.fileId, uri: file.uri, kind: file.kind, read: r.read });
    } catch {
      Alert.alert(t.scanReceipt, t.expenseSaveFailed);
    } finally {
      setScanning(false);
    }
  }

  // The fields iCount requires to create an expense (expense/create)
  const amount = Number(total.replace(',', '.'));
  const missing = {
    supplier: !supplier,
    type: typeId === null,
    amount: !(amount > 0),
    doctype: !doctype,
    docnum: !docnum.trim(),
  };
  const missingNames = [
    missing.supplier && t.supplier,
    missing.type && t.expenseType,
    missing.amount && t.amountInclVat,
    missing.doctype && t.supplierDocType,
    missing.docnum && t.documentNumber,
  ].filter(Boolean) as string[];
  const show = (k: keyof typeof missing) => tried && missing[k];

  async function save() {
    setTried(true);
    if (missingNames.length > 0) { setError(null); return; }
    if (!supplier || typeId === null || !doctype) return;
    setError(null);
    setSaving(true);
    const values = {
      supplierId: supplier.id,
      expenseTypeId: typeId,
      doctype,
      docnum: docnum.trim(),
      total: amount,
      noVat,
      date: dayKey(date),
      paid,
      supplierExempt: doctype === 'receipt' && supplierExempt,
    };
    try {
      await createExpense(scanned
        ? { ...values, fileId: scanned.fileId }
        : { ...values, image: image ?? undefined });
      router.back();
    } catch {
      setError(t.expenseSaveFailed);
    } finally {
      setSaving(false);
    }
  }

  const title = t.newExpense;

  if (!options) {
    return (
      <SubScreen title={title}>
        {loadError
          ? <Text style={styles.errorText}>{t.expensesLoadFailed}</Text>
          : <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>}
      </SubScreen>
    );
  }

  return (
    <SubScreen title={title}>
      {scanned ? (
        <View style={styles.scanCard}>
          {scanned.kind === 'pdf' ? (
            <View style={[styles.scanThumb, styles.scanPdf]}>
              <Ionicons name="document-text-outline" size={28} color={colors.primary} />
            </View>
          ) : (
            <Image source={{ uri: scanned.uri }} style={styles.scanThumb} contentFit="cover" />
          )}
          <View style={styles.scanBody}>
            <Text style={styles.scanText}>{scanned.read ? t.scanReviewHint : t.scanUnreadHint}</Text>
            <TouchableOpacity onPress={() => setScanned(null)} hitSlop={8}>
              <Text style={styles.removeText}>{t.remove}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <PillButton variant="outline" onPress={scan} loading={scanning} fullWidth>{t.scanReceipt}</PillButton>
      )}

      <View style={[styles.labelRow, styles.labelRowFirst]}>
        <FieldLabel text={t.supplier} required missing={show('supplier')} style={styles.labelInRow} />
        <TouchableOpacity onPress={() => router.push('/expenses/suppliers' as any)} hitSlop={8}>
          <Text style={styles.editLink}>{t.editPresets}</Text>
        </TouchableOpacity>
      </View>
      <SupplierPicker
        // Remount when the selection (or its name) changes, so the box shows it
        key={supplier ? `${supplier.id}:${supplier.name}` : `none:${supplierText ?? ''}`}
        suppliers={options.suppliers}
        value={supplier}
        onChange={setSupplier}
        onAdded={(added) => setOptions((o) => (o ? { ...o, suppliers: [...o.suppliers, added] } : o))}
        initialText={supplierText}
        t={t}
      />

      <View style={styles.labelRow}>
        <FieldLabel text={t.expenseType} required missing={show('type')} style={styles.labelInRow} />
        <TouchableOpacity onPress={() => router.push('/expenses/types' as any)} hitSlop={8}>
          <Text style={styles.editLink}>{t.editPresets}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.chips}>
        {options.types.map((ty) => (
          <Chip key={ty.id} label={ty.name} active={typeId === ty.id} onPress={() => setTypeId(ty.id)} />
        ))}
      </View>

      <FieldLabel text={t.amountInclVat} required missing={show('amount')} />
      <TextInput
        style={[styles.input, show('amount') && missingInput]}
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

      <FieldLabel text={t.supplierDocType} required missing={show('doctype')} />
      <View style={styles.chips}>
        {options.doctypes.map((d) => (
          <Chip key={d.doctype} label={d.title} active={doctype === d.doctype}
            onPress={() => setDoctype(doctype === d.doctype ? null : d.doctype)} />
        ))}
      </View>
      <FieldLabel text={t.documentNumber} required missing={show('docnum')} />
      <TextInput
        style={[styles.input, show('docnum') && missingInput]}
        value={docnum}
        onChangeText={setDocnum}
        placeholder={t.documentNumber}
        placeholderTextColor={colors.fgMuted}
      />
      {doctype === 'receipt' && (
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{t.supplierExemptReceipt}</Text>
          <Switch
            value={supplierExempt}
            onValueChange={(v) => { setSupplierExempt(v); if (v) setNoVat(true); }}
            trackColor={{ true: colors.primary }}
          />
        </View>
      )}

      <FieldLabel text={t.date} required />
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

      {!scanned && (
        <>
          <Text style={styles.label}>{t.receiptPhoto}</Text>
          <ReceiptAttachment value={image} onChange={setImage} t={t} />
        </>
      )}

      <RequiredSummary missing={missingNames} show={tried} t={t} />
      {error && <Text style={styles.errorText}>{error}</Text>}
      <PillButton onPress={save} loading={saving} fullWidth style={styles.save}>{t.saveExpense}</PillButton>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[4], marginBottom: spacing[2] },
  labelInRow: { marginTop: 0, marginBottom: 0 },
  labelRowFirst: { marginTop: spacing[2] },
  editLink: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  scanCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[4], padding: spacing[3],
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
  },
  scanThumb: { width: 60, height: 80, borderRadius: radii.sm, backgroundColor: colors.muted },
  scanPdf: { alignItems: 'center', justifyContent: 'center' },
  scanBody: { flex: 1, gap: spacing[2] },
  scanText: { fontSize: fontSize.sm, color: colors.fg, lineHeight: 20 },
  removeText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.destructive },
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
