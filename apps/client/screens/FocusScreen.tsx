import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { storage } from "../storage";
import { SyncEngine } from "../sync";

type FocusStatus = "in_progress" | "success" | "failed";

type FocusSession = {
  id: string;
  studentId: string;
  deviceId: string;
  targetMinutes: number;
  startedAt: number;
  status: FocusStatus;
  failReason?: "give_up" | "app_switch";
  completedAt?: number;
  vectorClock: Record<string, number>;
};

type Stats = {
  streak: number;
  coins: number;
  focusMinutesToday: number;
};

type Props = {
  deviceId: string;
  studentId: string;
  syncEngine: SyncEngine;
  isOnline: boolean;
};

const durations = [25, 45, 60, 90, 120];

const makeId = () => `${Date.now()}_${Math.random().toString(16).slice(2)}`;

const defaultStats: Stats = {
  streak: 0,
  coins: 0,
  focusMinutesToday: 0,
};

export function FocusScreen({ deviceId, studentId, syncEngine }: Props) {
  const [selectedMinutes, setSelectedMinutes] = useState(25);
  const [activeSession, setActiveSession] = useState<FocusSession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [stats, setStats] = useState<Stats>(() => storage.get(deviceId, "stats") ?? defaultStats);

  useEffect(() => {
    if (!activeSession) {
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeSession]);

  const formattedTime = useMemo(() => {
    const minutes = Math.floor(secondsLeft / 60);
    const seconds = secondsLeft % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  }, [secondsLeft]);

  const startSession = () => {
    const vectorClock = syncEngine.tickClock();
    const session: FocusSession = {
      id: makeId(),
      studentId,
      deviceId,
      targetMinutes: selectedMinutes,
      startedAt: Date.now(),
      status: "in_progress",
      vectorClock,
    };

    setActiveSession(session);
    setSecondsLeft(selectedMinutes * 60);
  };

  const finishSession = (status: "success" | "failed") => {
    if (!activeSession) {
      return;
    }

    const vectorClock = syncEngine.tickClock();
    const completedSession: FocusSession = {
      ...activeSession,
      status,
      failReason: status === "failed" ? "give_up" : undefined,
      completedAt: Date.now(),
      vectorClock,
    };
    const sessions = storage.get(deviceId, "sessions") ?? {};
    const nextSessions = { ...sessions, [completedSession.id]: completedSession };

    storage.set(deviceId, "sessions", nextSessions);

    if (status === "success") {
      const nextStats = {
        streak: stats.streak + 1,
        coins: stats.coins + 50,
        focusMinutesToday: stats.focusMinutesToday + completedSession.targetMinutes,
      };

      storage.set(deviceId, "stats", nextStats);
      setStats(nextStats);
    }

    syncEngine.addPendingOp({
      opId: makeId(),
      type: "focus_session_update",
      payload: completedSession,
      deviceId,
      studentId,
      vectorClock,
    });

    setActiveSession(null);
    setSecondsLeft(0);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Focus</Text>
      <View style={styles.statsRow}>
        <Text style={styles.stat}>Streak: {stats.streak}</Text>
        <Text style={styles.stat}>Coins: {stats.coins}</Text>
        <Text style={styles.stat}>Focus: {stats.focusMinutesToday}m</Text>
      </View>

      {!activeSession ? (
        <View>
          <Text style={styles.label}>Duration</Text>
          <View style={styles.durationRow}>
            {durations.map((minutes) => (
              <TouchableOpacity
                key={minutes}
                style={[styles.button, selectedMinutes === minutes && styles.activeButton]}
                onPress={() => setSelectedMinutes(minutes)}
              >
                <Text style={styles.buttonText}>{minutes}m</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.primaryButton} onPress={startSession}>
            <Text style={styles.buttonText}>Start Session</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.timerPanel}>
          <Text style={styles.timer}>{formattedTime}</Text>
          <Text style={styles.label}>{activeSession.targetMinutes} minute session</Text>
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.primaryButton} onPress={() => finishSession("success")}>
              <Text style={styles.buttonText}>Complete</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dangerButton} onPress={() => finishSession("failed")}>
              <Text style={styles.buttonText}>Give Up</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = {
  screen: { flex: 1, backgroundColor: "#1a1a2e" },
  content: { padding: 20, paddingBottom: 96 },
  title: { color: "white", fontSize: 30, fontWeight: "700" as const, marginBottom: 18 },
  statsRow: { gap: 8, marginBottom: 24 },
  stat: { color: "white", fontSize: 18 },
  label: { color: "white", fontSize: 16, marginBottom: 12 },
  durationRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 10, marginBottom: 18 },
  button: { backgroundColor: "#2f365f", paddingVertical: 12, paddingHorizontal: 14, borderRadius: 8 },
  activeButton: { backgroundColor: "#4a90e2" },
  primaryButton: { backgroundColor: "#4a90e2", paddingVertical: 14, paddingHorizontal: 18, borderRadius: 8, marginRight: 10, marginBottom: 10 },
  dangerButton: { backgroundColor: "#c94f4f", paddingVertical: 14, paddingHorizontal: 18, borderRadius: 8, marginBottom: 10 },
  buttonText: { color: "white", fontSize: 16, fontWeight: "700" as const },
  timerPanel: { alignItems: "flex-start" as const },
  timer: { color: "white", fontSize: 64, fontWeight: "800" as const, marginBottom: 10 },
  actionRow: { flexDirection: "row" as const, flexWrap: "wrap" as const },
};
