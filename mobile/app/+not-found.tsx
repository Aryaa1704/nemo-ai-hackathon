import { Link, Stack } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Spacing, Typography } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';

export default function NotFoundScreen() {
  const { colors } = useTheme();

  return (
    <>
      <Stack.Screen options={{ title: 'Not Found' }} />
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[Typography.title2, { color: colors.text }]}>
          This screen does not exist.
        </Text>
        <Link href="/(tabs)" style={styles.link}>
          <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
            Go to Dashboard
          </Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  link: {
    marginTop: Spacing.lg,
    paddingVertical: Spacing.md,
  },
});
