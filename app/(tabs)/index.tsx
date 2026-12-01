import { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { Logo, PillButton, Card, Icon, BalanceCard } from '@/src/components';
import { colors, spacing, fontSize, fonts, radii } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';
import { useBalance } from '@/src/hooks/useBalance';
import { useMyBookings } from '@/src/hooks/useMyBookings';
import { formatDateTime } from '@/src/lib/format';

const WEEK_MS = 7 * 24 * 3_600_000;
const MAX_ROWS = 3;

export default function HomeScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { profile } = useAuth();
  const isStaff = profile?.role === 'owner' || profile?.role === 'instructor';
  const { data: balance, loading: balanceLoading } = useBalance();
  const showBalance = profile?.role === 'client' && !balanceLoading;

  const { data: bookings, loading: bookingsLoading, refetch } = useMyBookings();
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    refetch();
  }, [refetch]));

  // Booked or waitlisted classes starting within the next 7 days
  const thisWeek = bookings
    .filter((b) => {
      const start = b.scheduledAt.getTime();
      return start >= now && start < now + WEEK_MS;
    })
    .slice(0, MAX_ROWS);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Decorative arch backdrop */}
      <View style={styles.arch} />

      {/* Botanical leaf */}
      <Image
        source={require('@/assets/images/decor-botanical.svg')}
        style={styles.botanical}
        contentFit="contain"
      />

      {/* Logo */}
      <View style={styles.logoWrap}>
        <Logo />
      </View>

      {/* Tagline */}
      <Text style={styles.tagline}>{t.tagline}</Text>

      {/* Welcome */}
      {t.welcome.map((line, i) => (
        <Text key={i} style={styles.welcome}>{line}</Text>
      ))}

      {/* CTA — staff don't book, they run the schedule */}
      {isStaff ? (
        <PillButton size="lg" fullWidth onPress={() => router.navigate('/(tabs)/manage' as any)} style={styles.cta}>
          {t.manageClasses}
        </PillButton>
      ) : (
        <PillButton size="lg" fullWidth onPress={() => router.navigate('/(tabs)/classes' as any)} style={styles.cta}>
          {t.bookClass}
        </PillButton>
      )}

      {showBalance && <BalanceCard balance={balance} style={styles.balance} />}

      {/* This Week Card (clients) */}
      {!isStaff && (
        <Card style={styles.card}>
          <View style={styles.cardInner}>
            <View style={styles.iconCircle}>
              <Icon name="calendar" size={24} color={colors.primary} />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{t.classesThisWeek}</Text>
              {bookingsLoading ? (
                <ActivityIndicator color={colors.primary} style={styles.loading} />
              ) : thisWeek.length === 0 ? (
                <Text style={styles.classMeta}>{t.noClassesThisWeek}</Text>
              ) : (
                thisWeek.map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={styles.classRow}
                    activeOpacity={0.7}
                    onPress={() => router.push(`/class/${b.classId}` as any)}
                  >
                    <View style={styles.classInfo}>
                      <Text style={styles.classMeta}>
                        {formatDateTime(b.scheduledAt)}
                        {b.status === 'waitlist' ? ` · ${t.waitlist}` : ''}
                      </Text>
                      <Text style={styles.className}>{b.title}</Text>
                    </View>
                    <Icon name="chevron-right" size={16} color={colors.fgMuted} />
                  </TouchableOpacity>
                ))
              )}
              <TouchableOpacity onPress={() => router.navigate('/(tabs)/bookings' as any)}>
                <Text style={styles.viewAll}>{t.viewAllBookings}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll:   { flex: 1, backgroundColor: colors.bg },
  content:  { paddingHorizontal: spacing[6], paddingTop: 108, paddingBottom: spacing[6] },
  arch: {
    position: 'absolute',
    top: -60, right: -160,
    width: 360, height: 540,
    borderRadius: 180,
    backgroundColor: 'rgba(201, 184, 154, 0.25)',
    pointerEvents: 'none',
  },
  botanical: {
    position: 'absolute',
    top: 40, left: -30,
    width: 150, height: 300,
    opacity: 0.7,
    pointerEvents: 'none',
  },
  logoWrap: { alignItems: 'center', marginBottom: spacing[8] },
  tagline: {
    fontFamily: fonts.serif,
    fontSize: 32,
    color: colors.fg,
    textAlign: 'center',
    marginBottom: spacing[3],
    lineHeight: 38,
  },
  welcome: {
    fontSize: fontSize.sm,
    color: colors.fgMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
  cta: { marginTop: spacing[5], marginBottom: spacing[6] },
  balance: { marginBottom: spacing[3] },
  card: { padding: spacing[4] },
  cardInner: { flexDirection: 'row', gap: spacing[4] },
  iconCircle: {
    width: 48, height: 48,
    borderRadius: radii.full,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardBody: { flex: 1 },
  cardTitle: { fontFamily: fonts.sansMd, fontSize: 15, color: colors.fg, marginBottom: spacing[2] },
  classRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing[1],
    marginBottom: spacing[1],
  },
  classInfo: { flex: 1 },
  loading: { alignSelf: 'flex-start', marginVertical: spacing[2] },
  classMeta: { fontSize: fontSize.xs, color: colors.fgMuted },
  className: { fontSize: fontSize.sm, color: colors.fg, marginTop: 2 },
  viewAll: { fontFamily: fonts.sansMd, fontSize: fontSize.sm, color: colors.primary, marginTop: spacing[3] },
});
