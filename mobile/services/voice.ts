import { Audio } from 'expo-av';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { api, ApiError } from './api';

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export interface UseVoiceRecorderOptions {
  onTranscript?: (text: string, isFinal: boolean) => void;
  onFinalTranscript?: (text: string) => void;
  onError?: (message: string) => void;
}

export function useVoiceRecorder(options?: UseVoiceRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const webRecRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef('');
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalEmittedRef = useRef(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const emitFinalTranscript = useCallback(
    (rawText: string) => {
      const finalText = rawText.trim();
      if (!finalText || finalEmittedRef.current) return;
      finalEmittedRef.current = true;
      clearSilenceTimer();
      optionsRef.current?.onFinalTranscript?.(finalText);
    },
    [clearSilenceTimer]
  );

  const reportError = useCallback((msg: string) => {
    setError(msg);
    optionsRef.current?.onError?.(msg);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (webRecRef.current) {
        try {
          webRecRef.current.abort?.();
          webRecRef.current.stop();
        } catch {
          // ignore cleanup errors
        }
        webRecRef.current = null;
      }
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }
    };
  }, [clearSilenceTimer]);

  const startRecording = useCallback(async () => {
    setError(null);
    latestTranscriptRef.current = '';
    finalEmittedRef.current = false;
    clearSilenceTimer();

    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') {
        reportError('Speech recognition is unavailable in this environment.');
        return;
      }

      const win = window as unknown as {
        SpeechRecognition?: SpeechRecognitionConstructor;
        webkitSpeechRecognition?: SpeechRecognitionConstructor;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SpeechRec) {
        reportError(
          'Live speech recognition is not supported in this browser. Try Chrome or Edge, or type your response.'
        );
        return;
      }

      try {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.continuous = false;

        rec.onresult = (event: SpeechRecognitionEventLike) => {
          const results = Array.from(event.results);
          const text = results
            .map((r) => r[0]?.transcript || '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          const lastResult = results[results.length - 1];
          const isFinal = Boolean(lastResult?.isFinal);

          latestTranscriptRef.current = text;
          setTranscript(text);
          optionsRef.current?.onTranscript?.(text, isFinal);

          clearSilenceTimer();

          if (isFinal) {
            if (text) {
              try {
                rec.stop();
              } catch {
                // ignore
              }
              webRecRef.current = null;
              setIsRecording(false);
              emitFinalTranscript(text);
            }
          } else {
            silenceTimerRef.current = setTimeout(() => {
              if (webRecRef.current) {
                try {
                  webRecRef.current.stop();
                } catch {
                  // ignore
                }
                webRecRef.current = null;
              }
              setIsRecording(false);
              emitFinalTranscript(latestTranscriptRef.current);
            }, 1500);
          }
        };

        rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
          clearSilenceTimer();
          setIsRecording(false);
          webRecRef.current = null;
          if (
            event.error === 'network' ||
            event.error === 'not-allowed' ||
            event.error === 'service-not-allowed'
          ) {
            reportError(
              'Browser live mic is unavailable here — tap a quick reply or type below (live mic works in Android APK).'
            );
          } else if (event.error === 'no-speech') {
            reportError('No speech detected. Please try speaking again.');
          } else if (event.error && event.error !== 'aborted') {
            reportError(`Voice recognition error: ${event.error}`);
          }
        };

        rec.onend = () => {
          clearSilenceTimer();
          setIsRecording(false);
          webRecRef.current = null;
          if (latestTranscriptRef.current.trim()) {
            emitFinalTranscript(latestTranscriptRef.current);
          }
        };

        webRecRef.current = rec;
        rec.start();
        setIsRecording(true);
      } catch (err) {
        setIsRecording(false);
        webRecRef.current = null;
        reportError(
          err instanceof Error
            ? `Could not start microphone: ${err.message}`
            : 'Could not start speech recognition.'
        );
      }
      return;
    }

    // Native (iOS / Android) via expo-av
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        reportError('Microphone permission is required for voice input.');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (err) {
      setIsRecording(false);
      reportError(
        err instanceof Error
          ? `Could not start recording: ${err.message}`
          : 'Could not start audio recording.'
      );
    }
  }, [clearSilenceTimer, emitFinalTranscript, reportError]);

  const stopRecording = useCallback(async (): Promise<string | null> => {
    if (Platform.OS === 'web') {
      clearSilenceTimer();
      if (webRecRef.current) {
        try {
          webRecRef.current.stop();
        } catch {
          // ignore
        }
        webRecRef.current = null;
      }
      setIsRecording(false);
      const finalText = latestTranscriptRef.current.trim();
      if (finalText) {
        emitFinalTranscript(finalText);
      }
      return finalText || null;
    }

    const recording = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);

    if (!recording) return null;

    try {
      await recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
      });

      const uri = recording.getURI();
      if (!uri) {
        reportError('No audio file was captured.');
        return null;
      }

      setIsTranscribing(true);
      const mimeType = Platform.OS === 'ios' ? 'audio/m4a' : 'audio/mp4';
      const res = await api.transcribeAudio(uri, mimeType);
      const text = (res.transcript ?? res.text ?? '').trim();

      if (text) {
        latestTranscriptRef.current = text;
        setTranscript(text);
        optionsRef.current?.onTranscript?.(text, true);
        optionsRef.current?.onFinalTranscript?.(text);
        return text;
      }

      reportError('Could not transcribe any speech from the recording.');
      return null;
    } catch (err) {
      reportError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to transcribe audio.'
      );
      return null;
    } finally {
      setIsTranscribing(false);
    }
  }, [clearSilenceTimer, emitFinalTranscript, reportError]);

  const toggleRecording = useCallback(async (): Promise<string | null> => {
    if (isRecording) {
      return stopRecording();
    }
    await startRecording();
    return null;
  }, [isRecording, startRecording, stopRecording]);

  return {
    isRecording,
    isTranscribing,
    transcript,
    error,
    clearError,
    startRecording,
    stopRecording,
    toggleRecording,
  };
}
