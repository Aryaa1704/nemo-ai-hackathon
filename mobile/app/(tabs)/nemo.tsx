import * as Speech from 'expo-speech';
import {
  CheckCircle2,
  History,
  Mic,
  Plus,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NemoMascot } from '../../components/nemo/NemoMascot';
import { Badge, Card, triggerHaptic } from '../../components/ui/Primitives';
import { Palette, Radii, Spacing, Typography } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api, ApiError } from '../../services/api';
import { useVoiceRecorder } from '../../services/voice';
import type {
  NemoConversation,
  NemoExpression,
  NemoMessage,
} from '../../types/api';

const QUICK_PROMPTS = [
  'How am I doing this month?',
  'Log ₹250 lunch at Sweetgreen',
  'Set Food budget to ₹10,000',
  'Where can I save ₹5,000/mo?',
];

const FOLLOW_UP_PROMPTS = [
  'Can I afford a ₹50,000 Goa trip?',
  'How much can I spend today?',
  'Add ₹250 for Coffee',
  'Where am I spending most?',
];

function TypingDot({ delay, color }: { delay: number; color: string }) {
  const pulse = useSharedValue(0.35);

  useEffect(() => {
    pulse.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420 }),
          withTiming(0.35, { duration: 420 })
        ),
        -1,
        false
      )
    );
  }, [delay, pulse]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    transform: [{ scale: 0.8 + pulse.value * 0.3 }],
  }));

  return (
    <Animated.View
      style={[
        styles.typingDot,
        { backgroundColor: color },
        animStyle,
      ]}
    />
  );
}

function NemoTypingPill({
  label = 'Nemo is typing...',
  surfaceColor,
  borderColor,
  dotColor,
  textColor,
}: {
  label?: string;
  surfaceColor: string;
  borderColor: string;
  dotColor: string;
  textColor: string;
}) {
  return (
    <View
      style={[
        styles.typingPill,
        { backgroundColor: surfaceColor, borderColor },
      ]}>
      <View style={styles.typingDotsRow}>
        <TypingDot delay={0} color={dotColor} />
        <TypingDot delay={160} color={dotColor} />
        <TypingDot delay={320} color={dotColor} />
      </View>
      <Text style={[Typography.caption, { color: textColor, fontWeight: '600' }]}>
        {label}
      </Text>
    </View>
  );
}

export default function NemoCompanionScreen() {
  const { colors } = useTheme();
  const { bumpDashboard } = useAuth();

  const [conversations, setConversations] = useState<NemoConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>(
    undefined
  );
  const [messages, setMessages] = useState<NemoMessage[]>([]);
  const [expression, setExpression] = useState<NemoExpression>('happy');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [voiceOutput, setVoiceOutput] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    isRecording: isListening,
    isTranscribing,
    toggleRecording,
  } = useVoiceRecorder({
    onTranscript: (text) => {
      setInput(text);
    },
    onFinalTranscript: (text) => {
      setInput('');
      handleSend(text);
    },
    onError: (msg) => {
      setError(msg);
    },
  });

  const listRef = useRef<FlatList<NemoMessage>>(null);
  const loadedOnceRef = useRef(false);

  const loadConversations = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await api.getConversations();
      const convs = res.conversations || [];
      setConversations(convs);
      if (convs.length > 0) {
        const latest = convs[0];
        setActiveConversationId(latest.id);
        const detail = await api.getConversation(latest.id);
        setMessages(detail.messages || []);
      }
    } catch {
      // Fresh state if no conversations yet
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (!loadedOnceRef.current) {
      loadedOnceRef.current = true;
      loadConversations();
    }
    return () => {
      Speech.stop();
    };
  }, [loadConversations]);

  const speakText = (text: string) => {
    if (!voiceOutput) return;
    Speech.stop();
    setIsSpeaking(true);
    Speech.speak(text, {
      rate: 1.0,
      onDone: () => setIsSpeaking(false),
      onStopped: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const handleSelectConversation = async (id: string) => {
    setHistoryOpen(false);
    setActiveConversationId(id);
    setLoadingHistory(true);
    try {
      const detail = await api.getConversation(id);
      setMessages(detail.messages || []);
      setExpression('idle');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load chat.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleNewConversation = async () => {
    triggerHaptic('light');
    setHistoryOpen(false);
    setActiveConversationId(undefined);
    setMessages([]);
    setExpression('happy');
    setError(null);
  };

  const handleDeleteConversation = async (id: string) => {
    triggerHaptic('medium');
    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(undefined);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete chat.');
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    setError(null);
    if (!overrideText) setInput('');
    triggerHaptic('light');

    const tempUserMsg: NemoMessage = {
      id: `local-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setSending(true);
    setExpression('thinking');

    try {
      const res = await api.chatWithNemo({
        conversationId: activeConversationId,
        message: text,
        voiceMode: voiceOutput,
      });

      if (res.conversationId && res.conversationId !== activeConversationId) {
        setActiveConversationId(res.conversationId);
        api
          .getConversations()
          .then((r) => setConversations(r.conversations || []))
          .catch(() => {});
      }

      const botMsg: NemoMessage = {
        id: `nemo-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        expression: res.expression,
        actionTaken: res.actionTaken,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, botMsg]);
      const nextExpr =
        res.expression && res.expression !== 'thinking' ? res.expression : 'happy';
      setExpression(nextExpr);

      if (res.updatedDashboard || res.actionTaken) {
        bumpDashboard();
        triggerHaptic('success');
      }

      if (voiceOutput && res.reply) {
        speakText(res.reply);
      }
    } catch (err) {
      setExpression('concerned');
      setError(
        err instanceof ApiError
          ? err.message
          : 'Nemo could not reach the server. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleToggleMic = async () => {
    triggerHaptic('medium');
    setError(null);
    await toggleRecording();
  };

  const handleMascotPress = () => {
    triggerHaptic('light');
    setExpression((prev) => (prev === 'celebrating' ? 'happy' : 'celebrating'));
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.borderSubtle, borderBottomWidth: 1 },
        ]}>
        <View style={styles.headerLeft}>
          <NemoMascot
            expression={expression}
            size={48}
            speaking={isSpeaking || sending}
            onPress={handleMascotPress}
          />
          <View>
            <Text style={[Typography.title3, { color: colors.text }]}>Nemo AI</Text>
            <Text style={[Typography.micro, { color: colors.primary }]}>
              {sending
                ? 'THINKING...'
                : isSpeaking
                  ? 'SPEAKING...'
                  : expression.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => {
              const next = !voiceOutput;
              setVoiceOutput(next);
              if (!next) {
                Speech.stop();
                setIsSpeaking(false);
              }
            }}
            style={[
              styles.iconBtn,
              {
                backgroundColor: voiceOutput ? colors.primarySoft : colors.surface,
                borderColor: voiceOutput ? colors.primary : colors.border,
              },
            ]}>
            {voiceOutput ? (
              <Volume2 size={18} color={colors.primary} />
            ) : (
              <VolumeX size={18} color={colors.textMuted} />
            )}
          </Pressable>

          <Pressable
            onPress={handleNewConversation}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Plus size={18} color={colors.text} />
          </Pressable>

          <Pressable
            onPress={() => setHistoryOpen(true)}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <History size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        {messages.length === 0 && !loadingHistory ? (
          <View style={styles.emptyState}>
            <NemoMascot
              expression={expression}
              size={120}
              speaking={isSpeaking || sending}
              onPress={handleMascotPress}
            />
            <Text
              style={[
                Typography.title2,
                { color: colors.text, marginTop: Spacing.lg, textAlign: 'center' },
              ]}>
              Ask Nemo anything
            </Text>
            <Text
              style={[
                Typography.body,
                {
                  color: colors.textMuted,
                  textAlign: 'center',
                  maxWidth: 300,
                  marginTop: 6,
                },
              ]}>
              Log expenses, adjust budgets, analyze subscriptions, or ask for a savings plan.
            </Text>

            <View style={styles.promptGrid}>
              {QUICK_PROMPTS.map((q) => (
                <Pressable
                  key={q}
                  onPress={() => handleSend(q)}
                  style={[
                    styles.promptChip,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {q}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messageList}
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({ animated: true })
            }
            ListFooterComponent={
              sending || loadingHistory ? (
                <NemoTypingPill
                  label={loadingHistory && !sending ? 'Loading chat...' : 'Nemo is typing...'}
                  surfaceColor={colors.surface}
                  borderColor={colors.border}
                  dotColor={colors.primary}
                  textColor={colors.textSecondary}
                />
              ) : undefined
            }
            renderItem={({ item }) => {
              const isUser = item.role === 'user';
              return (
                <View
                  style={[
                    styles.msgWrap,
                    isUser ? styles.msgRight : styles.msgLeft,
                  ]}>
                  <View
                    style={[
                      styles.bubble,
                      isUser
                        ? {
                            backgroundColor: colors.primary,
                            borderBottomRightRadius: 4,
                          }
                        : {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                            borderWidth: 1,
                            borderBottomLeftRadius: 4,
                          },
                    ]}>
                    <Text
                      style={[
                        Typography.body,
                        { color: isUser ? Palette.navy950 : colors.text },
                      ]}>
                      {item.content}
                    </Text>
                  </View>

                  {item.actionTaken ? (
                    <Card
                      style={[
                        styles.actionCard,
                        {
                          backgroundColor: colors.primarySoft,
                          borderColor: colors.primary,
                        },
                      ]}>
                      <View style={styles.actionHeader}>
                        <CheckCircle2 size={15} color={colors.primary} />
                        <Badge
                          label={`ACTION: ${item.actionTaken.type.toUpperCase()}`}
                          tone="primary"
                        />
                      </View>
                      <Text style={[Typography.caption, { color: colors.text }]}>
                        {item.actionTaken.summary}
                      </Text>
                    </Card>
                  ) : null}
                </View>
              );
            }}
          />
        )}

        {error ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
            ]}>
            <Text style={[Typography.caption, { color: colors.danger }]}>
              {error}
            </Text>
          </View>
        ) : null}

        {!input.trim() && !sending ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.followUpRow}
            style={styles.followUpScroll}>
            {FOLLOW_UP_PROMPTS.map((prompt) => (
              <Pressable
                key={prompt}
                onPress={() => handleSend(prompt)}
                style={[
                  styles.followUpChip,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {prompt}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {/* Input Bar */}
        <View
          style={[
            styles.inputBar,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}>
          <Pressable
            onPress={handleToggleMic}
            disabled={isTranscribing || sending}
            style={[
              styles.micCircle,
              {
                backgroundColor: isListening
                  ? colors.danger
                  : colors.surfaceHighlight,
                opacity: isTranscribing ? 0.6 : 1,
              },
            ]}>
            <Mic
              size={18}
              color={
                isListening
                  ? Palette.white
                  : isTranscribing
                    ? colors.primary
                    : colors.textSecondary
              }
            />
          </Pressable>

          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={
              isTranscribing
                ? 'Transcribing...'
                : isListening
                  ? 'Listening... tap mic to send'
                  : 'Message Nemo...'
            }
            placeholderTextColor={colors.textMuted}
            style={[
              styles.textInput,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
            multiline
            onSubmitEditing={() => handleSend()}
            onKeyPress={(e) => {
              if (
                Platform.OS === 'web' &&
                e.nativeEvent.key === 'Enter' &&
                !(e as unknown as { shiftKey?: boolean }).shiftKey &&
                !(e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey
              ) {
                (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                handleSend();
              }
            }}
          />

          <Pressable
            onPress={() => handleSend()}
            disabled={!input.trim() || sending}
            style={[
              styles.sendBtn,
              {
                backgroundColor:
                  input.trim() && !sending
                    ? colors.primary
                    : colors.surfaceHighlight,
                opacity: sending ? 0.6 : 1,
              },
            ]}>
            <Send
              size={17}
              color={
                input.trim() && !sending ? Palette.navy950 : colors.textMuted
              }
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* Conversation History Drawer Modal */}
      <Modal
        visible={historyOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.drawerBackdrop}>
          <View
            style={[
              styles.drawerSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.drawerHeader}>
              <Text style={[Typography.title2, { color: colors.text }]}>
                Conversations
              </Text>
              <Pressable onPress={() => setHistoryOpen(false)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <Pressable
              onPress={handleNewConversation}
              style={[
                styles.newChatBtn,
                { backgroundColor: colors.primarySoft, borderColor: colors.primary },
              ]}>
              <Plus size={16} color={colors.primary} />
              <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
                New Conversation
              </Text>
            </Pressable>

            <FlatList
              data={conversations}
              keyExtractor={(c) => c.id}
              contentContainerStyle={{ gap: Spacing.sm, paddingBottom: 24 }}
              ListEmptyComponent={
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.textMuted, textAlign: 'center', marginTop: 24 },
                  ]}>
                  No past conversations yet.
                </Text>
              }
              renderItem={({ item }) => {
                const active = item.id === activeConversationId;
                return (
                  <Pressable
                    onPress={() => handleSelectConversation(item.id)}
                    style={[
                      styles.convItem,
                      {
                        backgroundColor: active
                          ? colors.surfaceHighlight
                          : colors.surfaceSubtle,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[Typography.bodyMedium, { color: colors.text }]}>
                        {item.title || 'Financial Chat'}
                      </Text>
                      {(() => {
                        const preview =
                          typeof item.lastMessage === 'string'
                            ? item.lastMessage
                            : item.lastMessage?.content || '';
                        return preview ? (
                          <Text
                            numberOfLines={1}
                            style={[Typography.micro, { color: colors.textMuted }]}>
                            {preview}
                          </Text>
                        ) : null;
                      })()}
                    </View>
                    <Pressable
                      onPress={() => handleDeleteConversation(item.id)}
                      hitSlop={10}>
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  promptGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: Spacing.xl,
  },
  promptChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  messageList: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  msgWrap: {
    maxWidth: '86%',
    gap: 6,
  },
  msgLeft: {
    alignSelf: 'flex-start',
  },
  msgRight: {
    alignSelf: 'flex-end',
  },
  bubble: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radii.xl,
  },
  typingPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  typingDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  actionCard: {
    gap: 6,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  actionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  errorBanner: {
    marginHorizontal: Spacing.xl,
    marginBottom: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  followUpScroll: {
    flexGrow: 0,
  },
  followUpRow: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: 8,
    alignItems: 'center',
  },
  followUpChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
  },
  micCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderRadius: Radii.xl,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  drawerSheet: {
    height: '72%',
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    borderWidth: 1,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  newChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
  convItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
});
