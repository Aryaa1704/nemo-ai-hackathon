import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { NemoMascot } from '../components/nemo/NemoMascot';
import { Spacing, Typography } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';

export default function ModalScreen() {
  const { colors, isDark } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <NemoMascot expression="happy" size={100} />
      <Text style={[Typography.title2, { color: colors.text, marginTop: Spacing.lg }]}>
        Nemo AI
      </Text>
      <Text
        style={[
          Typography.body,
          { color: colors.textMuted, textAlign: 'center', marginTop: Spacing.sm },
        ]}>
        Intelligent personal finance & cash-flow copilot.
      </Text>
      <StatusBar style={Platform.OS === 'ios' ? 'light' : isDark ? 'light' : 'dark'} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
});
