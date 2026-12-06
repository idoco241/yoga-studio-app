import { useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Switch, Platform, Alert } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SubScreen, PillButton, ReceiptAttachment, SupplierPicker, type Supplier } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import {
  createExpense, dayKey, fetchExpenseOptions,
  type ExpenseOptions, type ReceiptImage, type ScannedReceipt,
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
 * Owner enters an expense by hand, or reviews a scanned receipt.
 * Scan mode (scan param): the form starts with what iCount's OCR read. Nothing
 * exists in iCount until Save; leaving the screen keeps nothing.
 */
export default function NewExpenseScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const params = useLocalSearchParams<{ scan?: string; fileUri?: string; fileKind?: string }>();
  const scan = useMemo<ScannedReceipt | null>(() => {
    try { return params.scan ? JSON.parse(params.scan) : null; } catch { return null; }
  }, [params.scan]);
  const [options, setOptions] = useState<ExpenseOptions | null>(null);
  const [loadError, setLoadError] = useState(false);

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [typeId, setTypeId] = useState<number | null>(scan?.expenseTypeId ?? null);
  const [doctype, setDoctype] = useState<string | null>(scan?.doctype ?? null);
  const [docnum, setDocnum] = useState(scan?.docnum ?? '');
  const [total, setTotal] = useState(scan?.total ? String(scan.total) : '');
  const [noVat, setNoVat] = useState(false);
  const [paid, setPaid] = useState(true);
  const [supplierExempt, setSupplierExempt] = useState(false);
  const [date, setDate] = useState(() => parseDay(scan?.date ?? null) ?? new Date());
  const [showDate, setShowDate] = useState(false);
  const [image, setImage] = useState<ReceiptImage | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scanSupplierId = scan?.supplierId ?? null;
  // Reload on every visit so type changes (here or in iCount) show up
  useFocusEffect(useCallback(() => {
    fetchExpenseOptions()
      .then((o) => {
        setOptions(o);
        setTypeId((cur) => (cur !== null && o.types.some((ty) => ty.id === cur) ? cur : null));
        // A supplier renamed or deleted on the Suppliers screen
        setSupplier((cur) => (cur ? o.suppliers.find((x) => x.id === cur.id) ?? null : cur));
        // Scan: select the supplier iCount recognised, if it is in the list
        if (scanSupplierId) {
          const s = o.suppliers.find((x) => x.id === scanSupplierId);
          if (s) setSupplier((cur) => cur ?? s);
        }
      })
      .catch(() => setLoadError(true));
  }, [scanSupplierId]));

  async function save() {
    const amount = Number(total.replace(',', '.'));
    if (!supplier) { setError(t.expenseNeedSupplier); return; }
    if (typeId === null) { setError(t.expenseNeedType); return; }
    if (!(amount > 0)) { setError(t.expenseNeedAmount); return; }
    setError(null);
    setSaving(true);
    const values = {
      supplierId: supplier.id,
      expenseTypeId: typeId,
      doctype: doctype ?? undefined,
      docnum: docnum.trim() || undefined,
      total: amount,
      noVat,
      date: dayKey(date),
      paid,
      supplierExempt: doctype === 'receipt' && supplierExempt,
    };
    try {
      await createExpense(scan
        ? { ...values, fileId: scan.fileId }
        : { ...values, image: image ?? undefined });
      router.back();
    } catch {
      setError(t.expenseSaveFailed);
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    Alert.alert(t.discardScanTitle, t.discardScanBody, [
      { text: t.cancel, style: 'cancel' },
      { text: t.discard, style: 'destructive', onPress: () => router.back() },
    ]);
  }

  const title = scan ? t.reviewScan : t.newExpense;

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
      {scan && (
        <View style={styles.scanCard}>
          {params.fileKind === 'pdf' || !params.fileUri ? (
            <View style={[styles.scanThumb, styles.scanPdf]}>
              <Ionicons name="document-text-outline" size={28} color={colors.primary} />
            </View>
          ) : (
            <Image source={{ uri: params.fileUri }} style={styles.scanThumb} contentFit="cover" />
          )}
          <Text style={styles.scanText}>{scan.read ? t.scanReviewHint : t.scanUnreadHint}</Text>
        </View>
      )}

      <View style={[styles.labelRow, styles.labelRowFirst]}>
        <Text style={[styles.label, styles.labelInRow]}>{t.supplier}</Text>
        <TouchableOpacity onPress={() => router.push('/expenses/suppliers' as any)} hitSlop={8}>
          <Text style={styles.editLink}>{t.editPresets}</Text>
        </TouchableOpacity>
      </View>
      <SupplierPicker
        // Remount when the selection (or its name) changes, so the box shows it
        key={supplier ? `${supplier.id}:${supplier.name}` : 'none'}
        suppliers={options.suppliers}
        value={supplier}
        onChange={setSupplier}
        onAdded={(added) => setOptions((o) => (o ? { ...o, suppliers: [...o.suppliers, added] } : o))}
        initialText={scan && !scan.supplierId ? scan.supplierName ?? undefined : undefined}
        t={t}
      />

      <View style={styles.labelRow}>
        <Text style={[styles.label, styles.labelInRow]}>{t.expenseType}</Text>
        <TouchableOpacity onPress={() => router.push('/expenses/types' as any)} hitSlop={8}>
          <Text style={styles.editLink}>{t.editPresets}</Text>
        </TouchableOpacity>
      </View>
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

      {!scan && (
        <>
          <Text style={styles.label}>{t.receiptPhoto}</Text>
          <ReceiptAttachment value={image} onChange={setImage} t={t} />
        </>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}
      <PillButton onPress={save} loading={saving} fullWidth style={styles.save}>{t.saveExpense}</PillButton>
      {scan && (
        <TouchableOpacity onPress={discard} style={styles.discardBtn} disabled={saving}>
          <Text style={styles.discardText}>{t.discardScan}</Text>
        </TouchableOpacity>
      )}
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
  scanText: { flex: 1, fontSize: fontSize.sm, color: colors.fg, lineHeight: 20 },
  discardBtn: { alignItems: 'center', paddingVertical: spacing[4] },
  discardText: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.destructive },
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
