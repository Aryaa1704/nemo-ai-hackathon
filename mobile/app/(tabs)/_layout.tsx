import { Tabs } from 'expo-router';
import {
  LayoutDashboard,
  Settings,
  Wallet,
} from 'lucide-react-native';
import React from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { useTheme } from '../../context/ThemeContext';

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderColor: colors.tabBarBorder,
          borderTopColor: colors.tabBarBorder,
          borderWidth: 1,
          borderTopWidth: 1,
          borderRadius: 24,
          marginHorizontal: 12,
          marginBottom: Platform.OS === 'ios' ? 16 : 10,
          height: 68,
          paddingBottom: 8,
          paddingTop: 8,
          overflow: 'visible',
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginBottom: 2,
          lineHeight: 14,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard size={size - 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="finances"
        options={{
          title: 'Finances',
          tabBarIcon: ({ color, size }) => <Wallet size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="nemo"
        options={{
          title: 'Nemo AI',
          tabBarIcon: ({ focused }) => (
            <View style={styles.nemoAnchor}>
              <View
                style={[
                  styles.nemoBadge,
                  {
                    backgroundColor: focused ? colors.primarySoft : colors.surface,
                    borderColor: focused ? colors.primary : colors.border,
                    shadowColor: colors.cardShadow,
                  },
                ]}>
                <Image
                  source={require('../../assets/nemo/nemo-primary.png')}
                  style={styles.nemoAvatar}
                  resizeMode="cover"
                />
              </View>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <Settings size={size - 2} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  nemoAnchor: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nemoBadge: {
    position: 'absolute',
    top: -18,
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  nemoAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
});
