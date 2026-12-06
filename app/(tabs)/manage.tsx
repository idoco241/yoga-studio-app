import { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Pressable, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card, Icon } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useAuth } from '@/src/lib/auth';
import { useLocale, type Translations } from '@/src/i18n';
import { useManageClasses, type ManagedClass } from '@/src/hooks/useManageClasses';
import { supabase } from '@/src/lib/supabase';
import { formatDateTime } from '@/src/lib/format';

// Distinct palette for instructor avatars — cycles if there are more than 6 instructors
const INSTRUCTOR_COLORS = [
  { bg: '#6B7563', fg: '#fff' },  // sage (primary)
  { bg: '#B8923F', fg: '#fff' },  // gold
  { bg: '#7B6EA0', fg: '#fff' },  // lavender
  { bg: '#4A8E8B', fg: '#fff' },  // teal
  { bg: '#C0634A', fg: '#fff' },  // terracotta
  { bg: '#5B7EA6', fg: '#fff' },  // slate blue
];

function initials(name: string) {
  if (!name.trim()) return '?';
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function sectionLabel(date: Date, now: number): string {
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  const tomorrow = new Date(now);
  tomorrow.setDate(today.getDate() + 1);
  const key = date.toDateString();
  if (key === today.toDateString()) return 'היום';
  if (key === tomorrow.toDateString()) return 'מחר';
  if (key === yesterday.toDateString()) return 'אתמול';
  return date.toLocaleDateString('he-IL', { weekday: 'long', month: 'long', day: 'numeric' });
}

/** Group classes into day sections, keeping the given order. */
function groupByDay(classes: ManagedClass[]) {
  const byDay = new Map<string, ManagedClass[]>();
  classes.forEach((cls) => {
    const key = cls.scheduledAt.toDateString();
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(cls);
  });
  return Array.from(byDay.entries()).map(([key, items]) => ({ key, date: items[0].scheduledAt, items }));
}

function InstructorBadge({ name, colorIdx }: { name: string; colorIdx: number }) {
  const color = INSTRUCTOR_COLORS[colorIdx % INSTRUCTOR_COLORS.length];
  return (
    <View style={[styles.avatarCircle, { backgroundColor: color.bg }]}>
      <Text style={[styles.avatarText, { color: color.fg }]}>{initials(name)}</Text>
    </View>
  );
}

function endTime(cls: ManagedClass): number {
  return cls.scheduledAt.getTime() + cls.durationMinutes * 60_000;
}

function ClassManageCard({
  cls,
  colorIdx,
  now,
  t,
  onRoster,
  onEdit,
  onCancel,
}: {
  cls: ManagedClass;
  colorIdx: number;
  now: number;
  t: Translations;
  onRoster: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  // Once a class starts it can't be edited or cancelled: cancelling would erase it
  // from clients' history without returning their lessons. Tapping a started
  // class opens its participants instead.
  const started = cls.scheduledAt.getTime() <= now;
  return (
    // Swipe right → red Delete button behind the card
    <Swipeable
      enabled={!started}
      friction={2}
      leftThreshold={40}
      overshootLeft={false}
      containerStyle={styles.swipeContainer}
      renderLeftActions={(_progress, _translation, methods) => (
        <TouchableOpacity
          style={styles.deleteAction}
          activeOpacity={0.8}
          onPress={() => { methods.close(); onCancel(); }}
          accessibilityLabel={t.delete}
        >
          <Icon name="trash" size={20} color="#fff" />
          <Text style={styles.deleteActionText}>{t.delete}</Text>
        </TouchableOpacity>
      )}
    >
      {/* Press feedback must stay opaque: a see-through card would show the red Delete button behind it */}
      <Pressable onPress={started ? onRoster : onEdit}>
        {({ pressed }) => (
        <Card style={pressed ? { ...styles.card, ...styles.cardPressed } : styles.card}>
          {!started && (
            <View style={styles.editMark} pointerEvents="none">
              <Icon name="pencil" size={13} color={colors.fgMuted} />
            </View>
          )}
          <View style={styles.cardTop}>
            <InstructorBadge name={cls.instructorName} colorIdx={colorIdx} />
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{cls.title}</Text>
              <Text style={styles.cardMeta}>{formatDateTime(cls.scheduledAt)}</Text>
              <Text style={styles.cardMeta}>{cls.instructorName}</Text>
            </View>
            <View style={styles.cardRight}>
              <View style={styles.countRow}>
                <Icon name="checkmark-circle" size={13} color={colors.primary} />
                <Text style={styles.countText}>{cls.confirmedCount}/{cls.maxCapacity}</Text>
              </View>
              {cls.waitlistCount > 0 && (
                <View style={styles.countRow}>
                  <Icon name="time" size={13} color={colors.gold} />
                  <Text style={styles.countText}>{cls.waitlistCount}</Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.cardActions}>
            <TouchableOpacity style={styles.rosterBtn} onPress={onRoster} hitSlop={8}>
              <Text style={styles.rosterBtnText}>{t.roster}</Text>
              <Icon name="chevron-right" size={14} color={colors.primary} />
            </TouchableOpacity>
            {!started && <Text style={styles.swipeHint}>{t.swipeToDelete}</Text>}
          </View>
        </Card>
        )}
      </Pressable>
    </Swipeable>
  );
}

export default function ManageScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { profile } = useAuth();
  const isOwner = profile?.role === 'owner';
  const { data: classes, loading, error, refetch } = useManageClasses();
  const [activeInstructor, setActiveInstructor] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const [now, setNow] = useState(() => Date.now());

  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    refetch();
  }, [refetch]));

  // Build stable instructor index (order of first appearance)
  const instructorIndex = useMemo<Record<string, number>>(() => {
    const idx: Record<string, number> = {};
    let counter = 0;
    classes.forEach((c) => {
      if (!(c.instructorName in idx)) { idx[c.instructorName] = counter++; }
    });
    return idx;
  }, [classes]);

  const instructorNames = useMemo(() => Object.keys(instructorIndex), [instructorIndex]);

  const filtered = useMemo(
    () => activeInstructor ? classes.filter((c) => c.instructorName === activeInstructor) : classes,
    [classes, activeInstructor]
  );

  // Upcoming and in-progress first (soonest on top); finished classes from the
  // last 7 days below (most recent on top) to look back at who booked.
  const upcomingGroups = useMemo(
    () => groupByDay(filtered.filter((c) => endTime(c) > now)),
    [filtered, now]
  );
  const recentGroups = useMemo(
    () => groupByDay(filtered.filter((c) => endTime(c) <= now).reverse()),
    [filtered, now]
  );

  async function handleCancel(cls: ManagedClass) {
    const confirmed = await new Promise<boolean>((resolve) =>
      Alert.alert(
        t.cancelClass,
        t.cancelClassConfirm(cls.title, formatDateTime(cls.scheduledAt), cls.confirmedCount),
        [
          { text: 'No', style: 'cancel', onPress: () => resolve(false) },
          { text: t.cancelClass, style: 'destructive', onPress: () => resolve(true) },
        ]
      )
    );
    if (!confirmed) return;
    setCancelling(cls.id);
    // cancel_class refunds every confirmed attendee before removing the class
    const { error: err } = await supabase.rpc('cancel_class', { p_class_id: cls.id });
    setCancelling(null);
    if (err) { Alert.alert('Error', err.message); return; }
    refetch();
  }

  function renderGroups(groups: ReturnType<typeof groupByDay>) {
    return groups.map((group) => (
      <View key={group.key}>
        <View style={styles.separator}>
          <View style={styles.sepLine} />
          <Text style={styles.sepLabel}>{sectionLabel(group.date, now)}</Text>
          <View style={styles.sepLine} />
        </View>
        {group.items.map((cls) => (
          <View key={cls.id} style={cancelling === cls.id && styles.cancelling}>
            <ClassManageCard
              cls={cls}
              colorIdx={instructorIndex[cls.instructorName] ?? 0}
              now={now}
              t={t}
              onRoster={() => router.push(`/roster/${cls.id}` as any)}
              onEdit={() => router.push(`/class/edit/${cls.id}` as any)}
              onCancel={() => handleCancel(cls)}
            />
          </View>
        ))}
      </View>
    ));
  }

  return (
    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.manageTitle}</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => router.push('/class/new' as any)}>
          <Icon name="add" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Entry to client balances and pass granting */}
      <TouchableOpacity style={styles.clientsRow} activeOpacity={0.7} onPress={() => router.push('/clients' as any)}>
        <View style={styles.clientsIcon}>
          <Icon name="ticket-outline" size={20} color={colors.primary} />
        </View>
        <View style={styles.clientsBody}>
          <Text style={styles.clientsTitle}>{t.clientsAndPasses}</Text>
          <Text style={styles.clientsSub}>{t.clientsAndPassesSub}</Text>
        </View>
        <Icon name="chevron-right" size={18} color={colors.fgMuted} />
      </TouchableOpacity>

      {/* Instructor pay (owner) / own lesson count (instructor) */}
      <TouchableOpacity style={styles.clientsRow} activeOpacity={0.7} onPress={() => router.push('/instructors' as any)}>
        <View style={styles.clientsIcon}>
          <Icon name="people-outline" size={20} color={colors.primary} />
        </View>
        <View style={styles.clientsBody}>
          <Text style={styles.clientsTitle}>{isOwner ? t.instructorPay : t.myLessonsCount}</Text>
          <Text style={styles.clientsSub}>{isOwner ? t.instructorPayRowSub : t.myLessonsRowSub}</Text>
        </View>
        <Icon name="chevron-right" size={18} color={colors.fgMuted} />
      </TouchableOpacity>

      {/* Owner: expenses saved in iCount */}
      {isOwner && (
        <TouchableOpacity style={styles.clientsRow} activeOpacity={0.7} onPress={() => router.push('/expenses' as any)}>
          <View style={styles.clientsIcon}>
            <Icon name="receipt-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.clientsBody}>
            <Text style={styles.clientsTitle}>{t.expenses}</Text>
            <Text style={styles.clientsSub}>{t.expensesRowSub}</Text>
          </View>
          <Icon name="chevron-right" size={18} color={colors.fgMuted} />
        </TouchableOpacity>
      )}

      {/* Owner: monthly income and expense reports for the accountant */}
      {isOwner && (
        <TouchableOpacity style={styles.clientsRow} activeOpacity={0.7} onPress={() => router.push('/reports' as any)}>
          <View style={styles.clientsIcon}>
            <Icon name="document-text-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.clientsBody}>
            <Text style={styles.clientsTitle}>{t.reports}</Text>
            <Text style={styles.clientsSub}>{t.reportsRowSub}</Text>
          </View>
          <Icon name="chevron-right" size={18} color={colors.fgMuted} />
        </TouchableOpacity>
      )}

      {/* Instructor filter bar — always visible once data loads */}
      {!loading && instructorNames.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContent}
        >
          <TouchableOpacity
            style={[styles.filterPill, activeInstructor === null && styles.filterPillActive]}
            onPress={() => setActiveInstructor(null)}
          >
            <Text style={[styles.filterText, activeInstructor === null && styles.filterTextActive]}>{t.all}</Text>
          </TouchableOpacity>
          {instructorNames.map((name) => {
            const active = activeInstructor === name;
            const color = INSTRUCTOR_COLORS[instructorIndex[name] % INSTRUCTOR_COLORS.length];
            return (
              <TouchableOpacity
                key={name}
                style={[
                  styles.filterPill,
                  active && { backgroundColor: color.bg, borderColor: color.bg },
                ]}
                onPress={() => setActiveInstructor(active ? null : name)}
              >
                <Text style={[styles.filterText, active && { color: color.fg }]}>{name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.list}>
        {loading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}

        {!loading && error && (
          <View style={styles.center}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {!loading && !error && filtered.length === 0 && (
          <Card style={styles.empty}>
            <Icon name="calendar" size={28} color={colors.fgMuted} />
            <Text style={styles.emptyTitle}>{t.noManagedClasses}</Text>
            <Text style={styles.emptySub}>{t.addClassHint}</Text>
          </Card>
        )}

        {!loading && !error && renderGroups(upcomingGroups)}

        {!loading && !error && recentGroups.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>{t.recentClasses}</Text>
            {renderGroups(recentGroups)}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[6],
    paddingTop: 80,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontFamily: fonts.serif, fontSize: fontSize['3xl'], color: colors.fg, lineHeight: 36 },
  clientsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  clientsIcon: {
    width: 40, height: 40,
    borderRadius: radii.full,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clientsBody: { flex: 1 },
  clientsTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  clientsSub: { fontSize: fontSize.xs, color: colors.fgMuted, marginTop: 2 },
  addBtn: {
    width: 36, height: 36,
    borderRadius: radii.full,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Filter bar
  filterScroll: { borderBottomWidth: 1, borderBottomColor: colors.border },
  filterContent: { paddingHorizontal: spacing[6], paddingVertical: spacing[3], gap: spacing[2] },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  filterPillActive: { backgroundColor: colors.fg, borderColor: colors.fg },
  filterText: { fontSize: fontSize.sm, color: colors.fgMuted, fontFamily: fonts.sans },
  filterTextActive: { color: '#fff', fontFamily: fonts.sansMd },

  list: { padding: spacing[6], paddingTop: spacing[2] },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing[3],
    paddingBottom: spacing[2],
    gap: spacing[3],
  },
  sepLine: { flex: 1, height: 1, backgroundColor: colors.border },
  sepLabel: {
    fontFamily: fonts.sansMd,
    fontSize: 12,
    color: colors.fgMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  center: { paddingVertical: spacing[8], alignItems: 'center' },
  errorText: { fontSize: fontSize.sm, color: colors.fgMuted },
  empty: { padding: spacing[8], alignItems: 'center', gap: spacing[3] },
  emptyTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg },
  emptySub: { fontSize: fontSize.sm, color: colors.fgMuted },
  cancelling: { opacity: 0.4 },
  sectionLabel: {
    fontFamily: fonts.sansMd,
    fontSize: 12,
    color: colors.fgMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: spacing[6],
    marginBottom: spacing[1],
  },

  // Card
  swipeContainer: { marginBottom: spacing[3], borderRadius: radii.lg, overflow: 'hidden' },
  deleteAction: {
    width: 96,
    backgroundColor: colors.destructive,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  deleteActionText: { fontFamily: fonts.sansMd, fontSize: fontSize.xs, color: '#fff' },
  cardPressed: { backgroundColor: '#EFEBE6' }, // solid, slightly darker than the card
  card: { padding: spacing[4] },
  editMark: { position: 'absolute', top: spacing[2], right: spacing[2], zIndex: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  avatarCircle: {
    width: 42, height: 42,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    minWidth: 42,
  },
  avatarText: { fontSize: 14, fontFamily: fonts.sansMd },
  cardBody: { flex: 1 },
  cardTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg, marginBottom: 4 },
  cardMeta: { fontSize: fontSize.sm, color: colors.fgMuted, lineHeight: 20 },
  cardRight: { alignItems: 'flex-end', gap: 4, flexShrink: 0, paddingTop: spacing[4] },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  countText: { fontSize: 12, color: colors.fgMuted },

  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing[2],
  },
  rosterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rosterBtnText: { fontSize: fontSize.sm, fontFamily: fonts.sansMd, color: colors.primary },
  swipeHint: { fontSize: 11, color: colors.fgSubtle },
});
