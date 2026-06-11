import { useEffect, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { storage } from "../storage";
import { SyncEngine } from "../sync";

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
  onToggleOnline: () => void;
};

const defaultStats: Stats = {
  streak: 0,
  coins: 0,
  focusMinutesToday: 0,
};

export function DevPanel({ deviceId, studentId, syncEngine, isOnline, onToggleOnline }: Props) {
  const [pendingCount, setPendingCount] = useState(syncEngine.getPendingOps().length);
  const [stats, setStats] = useState<Stats>(() => storage.get(deviceId, "stats") ?? defaultStats);
  const [lastServerState, setLastServerState] = useState<any>(() => storage.get(deviceId, "lastFetchedServerState"));

  const refreshLocal = () => {
    setPendingCount(syncEngine.getPendingOps().length);
    setStats(storage.get(deviceId, "stats") ?? defaultStats);
  };

  useEffect(() => {
    const timer = window.setInterval(refreshLocal, 1000);
    return () => window.clearInterval(timer);
  });

  const forceSync = async () => {
    const serverState = await syncEngine.sync();

    if (serverState) {
      storage.set(deviceId, "lastSyncServerState", serverState);
    }

    refreshLocal();
  };

  const fetchServerState = async () => {
    if (!isOnline) {
      return;
    }

    try {
      const response = await fetch(`${syncEngine.serverUrl}/state/${studentId}`);

      if (!response.ok) {
        return;
      }

      const data = await response.json();
      storage.set(deviceId, "lastFetchedServerState", data);
      setLastServerState(data);
    } catch {
      return;
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Dev Panel</Text>
      <Text style={styles.text}>Device: {deviceId}</Text>
      <TouchableOpacity style={[styles.button, isOnline ? styles.online : styles.offline]} onPress={onToggleOnline}>
        <Text style={styles.buttonText}>Online: {isOnline ? "true" : "false"}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.primaryButton} onPress={forceSync}>
        <Text style={styles.buttonText}>Force Sync</Text>
      </TouchableOpacity>

      <View style={styles.panel}>
        <Text style={styles.text}>Pending ops: {pendingCount}</Text>
        <Text style={styles.text}>Streak: {stats.streak}</Text>
        <Text style={styles.text}>Coins: {stats.coins}</Text>
        <Text style={styles.text}>Focus minutes today: {stats.focusMinutesToday}</Text>
      </View>

      <TouchableOpacity style={styles.primaryButton} onPress={fetchServerState}>
        <Text style={styles.buttonText}>Fetch Server State</Text>
      </TouchableOpacity>

      <Text style={styles.subtitle}>Last server state</Text>
      <Text style={styles.code}>{lastServerState ? JSON.stringify(lastServerState, null, 2) : "None fetched yet"}</Text>
    </ScrollView>
  );
}

const styles = {
  screen: { flex: 1, backgroundColor: "#1a1a2e" },
  content: { padding: 20, paddingBottom: 96 },
  title: { color: "white", fontSize: 30, fontWeight: "700" as const, marginBottom: 18 },
  subtitle: { color: "white", fontSize: 20, fontWeight: "700" as const, marginTop: 18, marginBottom: 8 },
  text: { color: "white", fontSize: 16, marginBottom: 10 },
  code: { color: "white", backgroundColor: "#242747", padding: 12, borderRadius: 8, fontFamily: "monospace" },
  panel: { marginVertical: 14 },
  button: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 8, marginBottom: 12, alignSelf: "flex-start" as const },
  primaryButton: { backgroundColor: "#4a90e2", paddingVertical: 12, paddingHorizontal: 14, borderRadius: 8, marginBottom: 12, alignSelf: "flex-start" as const },
  online: { backgroundColor: "#2f8f5b" },
  offline: { backgroundColor: "#c94f4f" },
  buttonText: { color: "white", fontWeight: "700" as const },
};
