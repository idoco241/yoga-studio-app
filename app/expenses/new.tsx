import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Switch, Platform, Alert } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SubScreen, PillButton, ReceiptAttachment, SupplierPicker, type Supplier } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import {
  confirmScanned, createExpense, dayKey, discardScanned, fetchExpenseOptions, fetchScannedDraft,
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
 * Owner enters an expense by hand, or reviews a scanned receipt.
 * Scan mode (scanId param): iCount already read the receipt into a draft; the
 * form starts with what it read, Save finalizes it, leaving without saving
 * deletes the draft.
 */
export default function NewExpenseScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const params = useLocalSearchParams<{ scanId?: string; fileUri?: string; fileKind?: string; fileName?: string }>();
  const scanId = params.scanId ? Number(params.scanId) : null;
  const [scanState, setScanState] = useState<'reading' | 'read' | 'unread' | null>(scanId ? 'reading' : null);
  const kept = useRef(false);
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reload on every visit so type changes (here or in iCount) show up
  useFocusEffect(useCallback(() => {
    fetchExpenseOptions()
      .then((o) => {
        setOptions(o);
        setTypeId((cur) => (cur !== null && o.types.some((ty) => ty.id === cur) ? cur : null));
      })
      .catch(() => setLoadError(true));
  }, []));

  // Scan mode: fill the form with what iCount read
  useEffect(() => {
    if (!scanId) return;
    let cancelled = false;
    Promise.all([fetchScannedDraft(scanId), fetchExpenseOptions()])
      .then(([d, o]) => {
        if (cancelled) return;
        setOptions(o);
        const s = o.suppliers.find((x) => x.id === d.supplierId);
        if (s) setSupplier(s);
        if (d.expenseTypeId && o.types.some((ty) => ty.id === d.expenseTypeId)) setTypeId(d.expenseTypeId);
        if (d.doctype) setDoctype(d.doctype);
        if (d.docnum) setDocnum(d.docnum);
        if (d.total) setTotal(String(d.total));
        setNoVat(d.noVat);
        setPaid(d.paid);
        setSupplierExempt(d.supplierExempt);
        const day = parseDay(d.date);
        if (day) setDate(day);
        setScanState(d.ready ? 'read' : 'unread');
      })
      .catch(() => { if (!cancelled) setScanState('unread'); });
    return () => { cancelled = true; };
  }, [scanId]);

  // Leaving a scanned receipt without saving deletes its draft in iCount
  const navigation = useNavigation();
  useEffect(() => {
    if (!scanId) return;
    return (navigation as any).addListener('beforeRemove', () => {
      if (!kept.current) discardScanned(scanId).catch(() => {});
    });
  }, [navigation, scanId]);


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
      if (scanId) {
        await confirmScanned(scanId, values);
        kept.current = true;
      } else {
        await createExpense({ ...values, image: image ?? undefined });
      }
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

  const title = scanId ? t.reviewScan : t.newExpense;

  if (scanState === 'reading') {
    return (
      <SubScreen title={title}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.readingText}>{t.readingReceipt}</Text>
        </View>
      </SubScreen>
    );
  }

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
      {scanId && (
        <View style={styles.scanCard}>
          {params.fileKind === 'pdf' || !params.fileUri ? (
            <View style={[styles.scanThumb, styles.scanPdf]}>
              <Ionicons name="document-text-outline" size={28} color={colors.primary} />
            </View>
          ) : (
            <Image source={{ uri: params.fileUri }} style={styles.scanThumb} contentFit="cover" />
          )}
          <Text style={styles.scanText}>{scanState === 'read' ? t.scanReviewHint : t.scanUnreadHint}</Text>
        </View>
      )}

      <Text style={styles.label}>{t.supplier}</Text>
      <SupplierPicker
        suppliers={options.suppliers}
        value={supplier}
        onChange={setSupplier}
        onAdded={(added) => setOptions((o) => (o ? { ...o, suppliers: [...o.suppliers, added] } : o))}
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

      {!scanId && (
        <>
          <Text style={styles.label}>{t.receiptPhoto}</Text>
          <ReceiptAttachment value={image} onChange={setImage} t={t} />
        </>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}
      <PillButton onPress={save} loading={saving} fullWidth style={styles.save}>{t.saveExpense}</PillButton>
      {scanId && (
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
  editLink: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  readingText: { fontSize: fontSize.sm, color: colors.fgMuted, marginTop: spacing[3], textAlign: 'center' },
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
