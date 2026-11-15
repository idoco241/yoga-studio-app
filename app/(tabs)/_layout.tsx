import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/src/theme';
import { useLocale } from '@/src/i18n';
import { useAuth } from '@/src/lib/auth';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function TabIcon({ name, focused }: { name: IoniconName; focused: boolean }) {
  return (
    <Ionicons
      name={focused ? name : (`${name}-outline` as IoniconName)}
      size={24}
      color={focused ? colors.primary : colors.fgMuted}
    />
  );
}

export default function TabLayout() {
  const { t } = useLocale();
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const isStaff = profile?.role === 'owner' || profile?.role === 'instructor';
  const bottomInset = Platform.OS === 'android' ? insets.bottom : 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 84 : 56 + bottomInset,
          paddingBottom: Platform.OS === 'ios' ? 28 : 8 + bottomInset,
          paddingTop: 8,
        },
        tabBarActiveTintColor: colors.fg,
        tabBarInactiveTintColor: colors.fgMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '400' },
        tabBarItemStyle: { paddingBottom: 0 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.nav.home,
          tabBarIcon: ({ focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={focused ? colors.primary : colors.fgMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="classes"
        options={{
          title: t.nav.classes,
          tabBarIcon: ({ focused }) => (
            <Ionicons name={focused ? 'calendar' : 'calendar-outline'} size={24} color={focused ? colors.primary : colors.fgMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: t.nav.bookings,
          tabBarIcon: ({ focused }) => (
            <Ionicons name={focused ? 'bookmark' : 'bookmark-outline'} size={24} color={focused ? colors.primary : colors.fgMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="passes"
        options={{
          // Clients hold passes; staff manage them from Manage → Clients & Passes
          href: isStaff ? null : undefined,
          title: t.nav.passes,
          tabBarIcon: ({ focused }) => (
            <Ionicons name={focused ? 'ticket' : 'ticket-outline'} size={24} color={focused ? colors.primary : colors.fgMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t.nav.profile,
          tabBarIcon: ({ focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={24} color={focused ? colors.primary : colors.fgMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="manage"
        options={{
          href: isStaff ? undefined : null,
          title: t.nav.manage,
          tabBarIcon: ({ focused }) => (
            <Ionicons name={focused ? 'list' : 'list-outline'} size={24} color={focused ? colors.primary : colors.fgMuted} />
          ),
        }}
      />
    </Tabs>
  );
}
