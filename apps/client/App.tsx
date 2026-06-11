import { useEffect, useMemo, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { DevPanel } from "./screens/DevPanel";
import { FocusScreen } from "./screens/FocusScreen";
import { SyllabusScreen } from "./screens/SyllabusScreen";
import { SyncEngine } from "./sync";

type Tab = "focus" | "syllabus" | "dev";

const studentId = "student_001";
const serverUrl = "http://localhost:3000";

const readDeviceId = () => {
  if (typeof window === "undefined") {
    return "device_A";
  }

  const device = new URLSearchParams(window.location.search).get("device") ?? "A";
  return `device_${device}`;
};

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("focus");
  const [isOnline, setIsOnline] = useState(true);
  const deviceId = useMemo(readDeviceId, []);
  const syncEngine = useMemo(() => new SyncEngine(deviceId, studentId, serverUrl), [deviceId]);

  useEffect(() => {
    syncEngine.setOnline(isOnline);

    if (isOnline) {
      syncEngine.sync();
    }
  }, [isOnline, syncEngine]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (syncEngine.isOnline) {
        syncEngine.sync();
      }
    }, 10000);

    return () => window.clearInterval(timer);
  }, [syncEngine]);

  const sharedProps = {
    deviceId,
    studentId,
    syncEngine,
    isOnline,
  };

  return (
    <View style={styles.app}>
      <View style={styles.main}>
        {activeTab === "focus" && <FocusScreen {...sharedProps} />}
        {activeTab === "syllabus" && <SyllabusScreen {...sharedProps} />}
        {activeTab === "dev" && (
          <DevPanel
            {...sharedProps}
            onToggleOnline={() => setIsOnline((current) => !current)}
          />
        )}
      </View>

      <View style={styles.tabs}>
        <TabButton label="Focus" active={activeTab === "focus"} onPress={() => setActiveTab("focus")} />
        <TabButton label="Syllabus" active={activeTab === "syllabus"} onPress={() => setActiveTab("syllabus")} />
        <TabButton label="Dev Panel" active={activeTab === "dev"} onPress={() => setActiveTab("dev")} />
      </View>
    </View>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.tabButton, active && styles.activeTab]} onPress={onPress}>
      <Text style={styles.tabText}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = {
  app: { flex: 1, backgroundColor: "#1a1a2e" },
  main: { flex: 1 },
  tabs: {
    position: "absolute" as const,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row" as const,
    backgroundColor: "#111124",
    borderTopColor: "#2f365f",
    borderTopWidth: 1,
    padding: 10,
    gap: 8,
  },
  tabButton: {
    flex: 1,
    backgroundColor: "#2f365f",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center" as const,
  },
  activeTab: { backgroundColor: "#4a90e2" },
  tabText: { color: "white", fontWeight: "700" as const },
};
