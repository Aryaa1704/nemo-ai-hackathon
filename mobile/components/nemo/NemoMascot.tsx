import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing as RNEasing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export type NemoExpression =
  | 'idle'
  | 'happy'
  | 'thinking'
  | 'concerned'
  | 'celebrating';

export interface NemoMascotProps {
  expression?: NemoExpression;
  size?: number;
  speaking?: boolean;
  statusText?: string;
  onPress?: () => void;
}

const NEMO_PRIMARY: ImageSourcePropType = require('../../assets/nemo/nemo-primary.png');
const NEMO_ALT: ImageSourcePropType = require('../../assets/nemo/nemo-alt.png');

interface ExpressionTheme {
  accent: string;
  glow: string;
  ringColor?: string;
  badgeBg: string;
  badgeBorder: string;
  badgeLabel: string;
  badgeTextColor: string;
  useAltPose: boolean;
}

const EXPRESSION_THEMES: Record<NemoExpression, ExpressionTheme> = {
  idle: {
    accent: '#2EC4B6',
    glow: 'rgba(46, 196, 182, 0.22)',
    badgeBg: '#E6FAF7',
    badgeBorder: '#8BE3D8',
    badgeLabel: '●',
    badgeTextColor: '#159A8E',
    useAltPose: false,
  },
  happy: {
    accent: '#10B981',
    glow: 'rgba(16, 185, 129, 0.34)',
    badgeBg: '#DCFCE7',
    badgeBorder: '#6EE7B7',
    badgeLabel: '✦',
    badgeTextColor: '#047857',
    useAltPose: true,
  },
  thinking: {
    accent: '#6366F1',
    glow: 'rgba(99, 102, 241, 0.22)',
    ringColor: '#A1A1AA',
    badgeBg: '#EEF2FF',
    badgeBorder: '#A5B4FC',
    badgeLabel: '•••',
    badgeTextColor: '#4338CA',
    useAltPose: false,
  },
  concerned: {
    accent: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.30)',
    badgeBg: '#FEF3C7',
    badgeBorder: '#FCD34D',
    badgeLabel: '!',
    badgeTextColor: '#B45309',
    useAltPose: false,
  },
  celebrating: {
    accent: '#F59E0B',
    glow: 'rgba(251, 191, 36, 0.44)',
    badgeBg: '#FEF9C3',
    badgeBorder: '#FACC15',
    badgeLabel: '★',
    badgeTextColor: '#A16207',
    useAltPose: true,
  },
};

type ReanimatedModule = typeof import('react-native-reanimated');

let ReanimatedLib: ReanimatedModule | null = null;
try {
  // Optional dynamic load so environments without Reanimated native bindings fall back cleanly.
  const mod = require('react-native-reanimated');
  if (
    mod &&
    mod.default &&
    typeof mod.useSharedValue === 'function' &&
    typeof mod.useAnimatedStyle === 'function'
  ) {
    ReanimatedLib = mod;
  }
} catch {
  ReanimatedLib = null;
}

/**
 * Reanimated-powered NemoMascot implementation.
 */
function ReanimatedNemoMascot({
  expression = 'idle',
  size = 120,
  speaking = false,
  statusText,
  onPress,
}: NemoMascotProps) {
  const R = ReanimatedLib!;
  const AnimatedView = R.default.View;
  const theme = EXPRESSION_THEMES[expression];
  const imageSource = theme.useAltPose || speaking ? NEMO_ALT : NEMO_PRIMARY;

  const floatY = R.useSharedValue(0);
  const scale = R.useSharedValue(1);
  const pressScale = R.useSharedValue(1);
  const rotateDeg = R.useSharedValue(0);
  const glowOpacity = R.useSharedValue(0.35);
  const ringScale = R.useSharedValue(1);
  const ringOpacity = R.useSharedValue(0);
  const speakWave = R.useSharedValue(0);

  const handlePress = () => {
    if (!onPress) return;
    const { withSequence, withTiming, withSpring, Easing } = R;
    pressScale.value = withSequence(
      withTiming(0.94, { duration: 85, easing: Easing.out(Easing.quad) }),
      withSpring(1.03, { damping: 12, stiffness: 260 }),
      withSpring(1, { damping: 14, stiffness: 220 })
    );
    onPress();
  };

  useEffect(() => {
    const { withRepeat, withSequence, withTiming, cancelAnimation, Easing } = R;

    cancelAnimation(floatY);
    cancelAnimation(scale);
    cancelAnimation(rotateDeg);
    cancelAnimation(glowOpacity);
    cancelAnimation(ringScale);
    cancelAnimation(ringOpacity);

    const breatheInOut = Easing.inOut(Easing.sin);

    if (expression === 'idle' || expression === 'happy' || expression === 'celebrating') {
      floatY.value = withRepeat(
        withSequence(
          withTiming(-2.5, { duration: 1600, easing: breatheInOut }),
          withTiming(2.5, { duration: 1600, easing: breatheInOut })
        ),
        -1,
        false
      );
      scale.value = withRepeat(
        withSequence(
          withTiming(1.02, { duration: 1600, easing: breatheInOut }),
          withTiming(1, { duration: 1600, easing: breatheInOut })
        ),
        -1,
        false
      );

      if (expression === 'idle') {
        rotateDeg.value = withTiming(0, { duration: 400, easing: breatheInOut });
        glowOpacity.value = withRepeat(
          withSequence(
            withTiming(0.5, { duration: 1600, easing: breatheInOut }),
            withTiming(0.3, { duration: 1600, easing: breatheInOut })
          ),
          -1,
          false
        );
        ringScale.value = withTiming(1, { duration: 300 });
        ringOpacity.value = withTiming(0, { duration: 300 });
      } else if (expression === 'happy') {
        rotateDeg.value = withRepeat(
          withSequence(
            withTiming(-1.2, { duration: 1600, easing: breatheInOut }),
            withTiming(1.2, { duration: 1600, easing: breatheInOut })
          ),
          -1,
          true
        );
        glowOpacity.value = withRepeat(
          withSequence(
            withTiming(0.65, { duration: 1600, easing: breatheInOut }),
            withTiming(0.4, { duration: 1600, easing: breatheInOut })
          ),
          -1,
          false
        );
        ringScale.value = withTiming(1.06, { duration: 450, easing: breatheInOut });
        ringOpacity.value = withTiming(0.24, { duration: 450, easing: breatheInOut });
      } else {
        rotateDeg.value = withRepeat(
          withSequence(
            withTiming(-1.5, { duration: 1600, easing: breatheInOut }),
            withTiming(1.5, { duration: 1600, easing: breatheInOut })
          ),
          -1,
          true
        );
        glowOpacity.value = withRepeat(
          withSequence(
            withTiming(0.75, { duration: 1600, easing: breatheInOut }),
            withTiming(0.45, { duration: 1600, easing: breatheInOut })
          ),
          -1,
          false
        );
        ringScale.value = 1;
        ringOpacity.value = 0.45;
        ringScale.value = withRepeat(
          withSequence(
            withTiming(1.22, { duration: 2000, easing: Easing.out(Easing.sin) }),
            withTiming(1, { duration: 0 })
          ),
          -1,
          false
        );
        ringOpacity.value = withRepeat(
          withSequence(
            withTiming(0, { duration: 2000, easing: Easing.out(Easing.sin) }),
            withTiming(0.45, { duration: 0 })
          ),
          -1,
          false
        );
      }
    } else if (expression === 'thinking') {
      floatY.value = withRepeat(
        withSequence(
          withTiming(-1.5, { duration: 1600, easing: breatheInOut }),
          withTiming(1.5, { duration: 1600, easing: breatheInOut })
        ),
        -1,
        false
      );
      scale.value = withTiming(1, { duration: 400, easing: breatheInOut });
      rotateDeg.value = withRepeat(
        withSequence(
          withTiming(-2, { duration: 2200, easing: breatheInOut }),
          withTiming(2, { duration: 2200, easing: breatheInOut })
        ),
        -1,
        true
      );
      glowOpacity.value = withTiming(0.4, { duration: 450, easing: breatheInOut });
      ringScale.value = 1;
      ringOpacity.value = 0.45;
      ringScale.value = withRepeat(
        withSequence(
          withTiming(1.18, { duration: 1800, easing: Easing.out(Easing.sin) }),
          withTiming(1, { duration: 0 })
        ),
        -1,
        false
      );
      ringOpacity.value = withRepeat(
        withSequence(
          withTiming(0, { duration: 1800, easing: Easing.out(Easing.sin) }),
          withTiming(0.45, { duration: 0 })
        ),
        -1,
        false
      );
    } else if (expression === 'concerned') {
      floatY.value = withRepeat(
        withSequence(
          withTiming(1.5, { duration: 1600, easing: breatheInOut }),
          withTiming(-1.5, { duration: 1600, easing: breatheInOut })
        ),
        -1,
        false
      );
      scale.value = withTiming(0.98, { duration: 350, easing: breatheInOut });
      rotateDeg.value = withRepeat(
        withSequence(
          withTiming(-1.5, { duration: 1600, easing: breatheInOut }),
          withTiming(1.5, { duration: 1600, easing: breatheInOut })
        ),
        -1,
        true
      );
      glowOpacity.value = withRepeat(
        withSequence(
          withTiming(0.6, { duration: 1400, easing: breatheInOut }),
          withTiming(0.32, { duration: 1400, easing: breatheInOut })
        ),
        -1,
        false
      );
      ringScale.value = withTiming(1.08, { duration: 350, easing: breatheInOut });
      ringOpacity.value = withTiming(0.38, { duration: 350, easing: breatheInOut });
    }

    return () => {
      cancelAnimation(floatY);
      cancelAnimation(scale);
      cancelAnimation(rotateDeg);
      cancelAnimation(glowOpacity);
      cancelAnimation(ringScale);
      cancelAnimation(ringOpacity);
    };
  }, [expression, R, floatY, scale, rotateDeg, glowOpacity, ringScale, ringOpacity]);

  useEffect(() => {
    const { withRepeat, withSequence, withTiming, cancelAnimation, Easing } = R;
    cancelAnimation(speakWave);
    if (speaking) {
      speakWave.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 550, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 550, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    } else {
      speakWave.value = withTiming(0, { duration: 250, easing: Easing.inOut(Easing.sin) });
    }
    return () => {
      cancelAnimation(speakWave);
    };
  }, [speaking, R, speakWave]);

  const bodyAnimatedStyle = R.useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { scale: scale.value * pressScale.value },
      { rotate: `${rotateDeg.value}deg` },
    ],
  }));

  const glowAnimatedStyle = R.useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
    transform: [{ scale: 1.06 + (scale.value - 1) * 0.6 }],
  }));

  const ringAnimatedStyle = R.useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const speakingAuraStyle = R.useAnimatedStyle(() => ({
    opacity: speaking ? 0.28 + speakWave.value * 0.36 : 0,
    transform: [{ scale: 1.03 + speakWave.value * 0.08 }],
  }));

  const waveBar1Style = R.useAnimatedStyle(() => ({
    transform: [{ scaleY: 0.4 + speakWave.value * 0.9 }],
  }));
  const waveBar2Style = R.useAnimatedStyle(() => ({
    transform: [{ scaleY: 1.15 - speakWave.value * 0.65 }],
  }));
  const waveBar3Style = R.useAnimatedStyle(() => ({
    transform: [{ scaleY: 0.5 + speakWave.value * 0.8 }],
  }));

  const badgeSize = Math.max(24, Math.round(size * 0.24));

  return (
    <Pressable
      onPress={handlePress}
      disabled={!onPress}
      style={styles.root}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <View
        style={[
          styles.stage,
          { width: size * 1.24, height: size * 1.24 },
        ]}
      >
        <AnimatedView
          style={[
            styles.glowCircle,
            {
              width: size * 1.08,
              height: size * 1.08,
              borderRadius: (size * 1.08) / 2,
              backgroundColor: theme.glow,
            },
            glowAnimatedStyle,
          ]}
        />

        <AnimatedView
          style={[
            styles.pulseRing,
            {
              width: size * 1.06,
              height: size * 1.06,
              borderRadius: (size * 1.06) / 2,
              borderColor: theme.ringColor ?? theme.accent,
            },
            ringAnimatedStyle,
          ]}
        />

        {speaking && (
          <AnimatedView
            style={[
              styles.speakingAura,
              {
                width: size * 1.05,
                height: size * 1.05,
                borderRadius: (size * 1.05) / 2,
                borderColor: theme.accent,
              },
              speakingAuraStyle,
            ]}
          />
        )}

        <AnimatedView style={[styles.avatarWrap, bodyAnimatedStyle]}>
          <View
            style={[
              styles.avatarFrame,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                borderColor: theme.accent,
              },
            ]}
          >
            <Image
              source={imageSource}
              style={{ width: size, height: size }}
              resizeMode="contain"
              accessibilityLabel={`Nemo mascot feeling ${expression}`}
            />
          </View>

          {size >= 48 && (
            <View
              style={[
                styles.badge,
                {
                  minWidth: badgeSize,
                  height: badgeSize,
                  borderRadius: badgeSize / 2,
                  backgroundColor: theme.badgeBg,
                  borderColor: theme.badgeBorder,
                  bottom: Math.max(0, size * 0.02),
                  right: Math.max(0, size * 0.02),
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  {
                    color: theme.badgeTextColor,
                    fontSize: Math.max(11, Math.round(badgeSize * 0.48)),
                  },
                ]}
              >
                {theme.badgeLabel}
              </Text>
            </View>
          )}

          {speaking && (
            <View
              style={[
                styles.waveformPill,
                { borderColor: theme.badgeBorder },
              ]}
            >
              <AnimatedView
                style={[
                  styles.waveBar,
                  { backgroundColor: theme.accent },
                  waveBar1Style,
                ]}
              />
              <AnimatedView
                style={[
                  styles.waveBar,
                  { backgroundColor: theme.accent },
                  waveBar2Style,
                ]}
              />
              <AnimatedView
                style={[
                  styles.waveBar,
                  { backgroundColor: theme.accent },
                  waveBar3Style,
                ]}
              />
            </View>
          )}
        </AnimatedView>
      </View>

      {Boolean(statusText) && (
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: theme.badgeBg,
              borderColor: theme.badgeBorder,
            },
          ]}
        >
          <Text style={[styles.statusText, { color: theme.badgeTextColor }]}>
            {statusText}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Standard React Native Animated fallback when react-native-reanimated is unavailable.
 */
function FallbackNemoMascot({
  expression = 'idle',
  size = 120,
  speaking = false,
  statusText,
  onPress,
}: NemoMascotProps) {
  const theme = EXPRESSION_THEMES[expression];
  const imageSource = theme.useAltPose || speaking ? NEMO_ALT : NEMO_PRIMARY;

  const floatAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const pressScaleAnim = useRef(new Animated.Value(1)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;
  const speakAnim = useRef(new Animated.Value(0)).current;

  const handlePress = () => {
    if (!onPress) return;
    pressScaleAnim.stopAnimation();
    Animated.sequence([
      Animated.timing(pressScaleAnim, {
        toValue: 0.94,
        duration: 85,
        easing: RNEasing.out(RNEasing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(pressScaleAnim, {
        toValue: 1.03,
        friction: 6,
        tension: 200,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(pressScaleAnim, {
        toValue: 1,
        friction: 7,
        tension: 180,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
    onPress();
  };

  useEffect(() => {
    floatAnim.stopAnimation();
    scaleAnim.stopAnimation();
    rotateAnim.stopAnimation();
    ringAnim.stopAnimation();

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -2.5,
          duration: 1600,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(floatAnim, {
          toValue: 2.5,
          duration: 1600,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    const scaleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.02,
          duration: 1600,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 1600,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    let rotateLoop: Animated.CompositeAnimation | null = null;
    if (expression === 'thinking') {
      rotateLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(rotateAnim, {
            toValue: -2,
            duration: 2200,
            easing: RNEasing.inOut(RNEasing.sin),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(rotateAnim, {
            toValue: 2,
            duration: 2200,
            easing: RNEasing.inOut(RNEasing.sin),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ])
      );
      rotateLoop.start();
    } else {
      rotateAnim.setValue(0);
    }

    floatLoop.start();
    scaleLoop.start();

    let ringLoop: Animated.CompositeAnimation | null = null;
    if (expression === 'thinking' || expression === 'celebrating') {
      ringLoop = Animated.loop(
        Animated.timing(ringAnim, {
          toValue: 1,
          duration: 1800,
          easing: RNEasing.out(RNEasing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        })
      );
      ringLoop.start();
    } else {
      ringAnim.setValue(0);
    }

    return () => {
      floatLoop.stop();
      scaleLoop.stop();
      rotateLoop?.stop();
      ringLoop?.stop();
    };
  }, [expression, floatAnim, scaleAnim, rotateAnim, ringAnim]);

  useEffect(() => {
    speakAnim.stopAnimation();
    if (!speaking) {
      speakAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(speakAnim, {
          toValue: 1,
          duration: 550,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(speakAnim, {
          toValue: 0,
          duration: 550,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [speaking, speakAnim]);

  const badgeSize = Math.max(24, Math.round(size * 0.24));

  const ringStyle: any = useMemo(
    () => ({
      opacity: ringAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0.45, 0],
      }),
      transform: [
        {
          scale: ringAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.18],
          }),
        },
      ],
    }),
    [ringAnim]
  );

  const rotateInterpolation = useMemo(
    () =>
      rotateAnim.interpolate({
        inputRange: [-2, 2],
        outputRange: ['-2deg', '2deg'],
      }),
    [rotateAnim]
  );

  return (
    <Pressable
      onPress={handlePress}
      disabled={!onPress}
      style={styles.root}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <View style={[styles.stage, { width: size * 1.24, height: size * 1.24 }]}>
        <View
          style={[
            styles.glowCircle,
            {
              width: size * 1.08,
              height: size * 1.08,
              borderRadius: (size * 1.08) / 2,
              backgroundColor: theme.glow,
            },
          ]}
        />

        {(expression === 'thinking' || expression === 'celebrating') && (
          <Animated.View
            style={[
              styles.pulseRing,
              {
                width: size * 1.06,
                height: size * 1.06,
                borderRadius: (size * 1.06) / 2,
                borderColor: theme.ringColor ?? theme.accent,
              },
              ringStyle,
            ]}
          />
        )}

        {speaking && (
          <Animated.View
            style={[
              styles.speakingAura,
              {
                width: size * 1.05,
                height: size * 1.05,
                borderRadius: (size * 1.05) / 2,
                borderColor: theme.accent,
                opacity: speakAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.28, 0.64],
                }),
                transform: [
                  {
                    scale: speakAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1.03, 1.11],
                    }),
                  },
                ],
              },
            ]}
          />
        )}

        <Animated.View
          style={[
            styles.avatarWrap,
            {
              transform: [
                { translateY: floatAnim },
                { scale: Animated.multiply(scaleAnim, pressScaleAnim) },
                { rotate: rotateInterpolation },
              ],
            },
          ]}
        >
          <View
            style={[
              styles.avatarFrame,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                borderColor: theme.accent,
              },
            ]}
          >
            <Image
              source={imageSource}
              style={{ width: size, height: size }}
              resizeMode="contain"
              accessibilityLabel={`Nemo mascot feeling ${expression}`}
            />
          </View>

          {size >= 48 && (
            <View
              style={[
                styles.badge,
                {
                  minWidth: badgeSize,
                  height: badgeSize,
                  borderRadius: badgeSize / 2,
                  backgroundColor: theme.badgeBg,
                  borderColor: theme.badgeBorder,
                  bottom: Math.max(0, size * 0.02),
                  right: Math.max(0, size * 0.02),
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  {
                    color: theme.badgeTextColor,
                    fontSize: Math.max(11, Math.round(badgeSize * 0.48)),
                  },
                ]}
              >
                {theme.badgeLabel}
              </Text>
            </View>
          )}

          {speaking && (
            <View style={[styles.waveformPill, { borderColor: theme.badgeBorder }]}>
              <Animated.View
                style={[
                  styles.waveBar,
                  {
                    backgroundColor: theme.accent,
                    transform: [
                      {
                        scaleY: speakAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.5, 1.2],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.waveBar,
                  {
                    backgroundColor: theme.accent,
                    transform: [
                      {
                        scaleY: speakAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1.15, 0.5],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.waveBar,
                  {
                    backgroundColor: theme.accent,
                    transform: [
                      {
                        scaleY: speakAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.55, 1.15],
                        }),
                      },
                    ],
                  },
                ]}
              />
            </View>
          )}
        </Animated.View>
      </View>

      {Boolean(statusText) && (
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: theme.badgeBg,
              borderColor: theme.badgeBorder,
            },
          ]}
        >
          <Text style={[styles.statusText, { color: theme.badgeTextColor }]}>
            {statusText}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function NemoMascot(props: NemoMascotProps) {
  if (ReanimatedLib) {
    return <ReanimatedNemoMascot {...props} />;
  }
  return <FallbackNemoMascot {...props} />;
}

export default NemoMascot;

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowCircle: {
    position: 'absolute',
  },
  pulseRing: {
    position: 'absolute',
    borderWidth: 2.5,
  },
  speakingAura: {
    position: 'absolute',
    borderWidth: 3,
  },
  avatarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFrame: {
    overflow: 'hidden',
    borderWidth: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  badge: {
    position: 'absolute',
    paddingHorizontal: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  badgeText: {
    fontWeight: '700',
    includeFontPadding: false,
  },
  waveformPill: {
    position: 'absolute',
    bottom: -6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  waveBar: {
    width: 3,
    height: 10,
    borderRadius: 2,
  },
  statusPill: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
