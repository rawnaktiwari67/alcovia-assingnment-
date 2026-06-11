import { useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { storage } from "../storage";
import { SyncEngine } from "../sync";
import { SYLLABUS } from "../syllabusData";

type TaskStatus = "not_started" | "in_progress" | "done";

type TaskState = {
  taskId: string;
  status: TaskStatus;
  vectorClock: Record<string, number>;
  deviceId: string;
  tombstone?: boolean;
};

type Props = {
  deviceId: string;
  studentId: string;
  syncEngine: SyncEngine;
  isOnline: boolean;
};

const statuses: { value: TaskStatus; label: string }[] = [
  { value: "not_started", label: "Not Started" },
  { value: "in_progress", label: "In Progress" },
  { value: "done", label: "Done" },
];

const makeId = () => `${Date.now()}_${Math.random().toString(16).slice(2)}`;

export function SyllabusScreen({ deviceId, studentId, syncEngine }: Props) {
  const [taskStates, setTaskStates] = useState<Record<string, TaskState>>(
    () => storage.get(deviceId, "taskStates") ?? {}
  );

  const getTaskStatus = (taskId: string): TaskStatus => taskStates[taskId]?.status ?? "not_started";

  const setTaskStatus = (taskId: string, status: TaskStatus) => {
    const vectorClock = syncEngine.tickClock();
    const nextTaskState: TaskState = {
      taskId,
      status,
      vectorClock,
      deviceId,
    };
    const nextTaskStates = { ...taskStates, [taskId]: nextTaskState };

    storage.set(deviceId, "taskStates", nextTaskStates);
    setTaskStates(nextTaskStates);

    syncEngine.addPendingOp({
      opId: makeId(),
      type: "task_status_update",
      payload: nextTaskState,
      deviceId,
      studentId,
      vectorClock,
    });
  };

  const progressForTasks = (tasks: { id: string }[]) => {
    const done = tasks.filter((task) => getTaskStatus(task.id) === "done").length;
    return Math.round((done / tasks.length) * 100);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Syllabus</Text>
      {SYLLABUS.map((subject) => {
        const subjectTasks = subject.chapters.flatMap((chapter) => chapter.tasks);

        return (
          <View key={subject.id} style={styles.section}>
            <Text style={styles.subject}>
              {subject.name} - {progressForTasks(subjectTasks)}%
            </Text>
            {subject.chapters.map((chapter) => (
              <View key={chapter.id} style={styles.chapter}>
                <Text style={styles.chapterTitle}>
                  {chapter.name} - {progressForTasks(chapter.tasks)}%
                </Text>
                {chapter.tasks.map((task) => (
                  <View key={task.id} style={styles.task}>
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    <Text style={styles.statusText}>Status: {getTaskStatus(task.id).replace("_", " ")}</Text>
                    <View style={styles.buttonRow}>
                      {statuses.map((status) => (
                        <TouchableOpacity
                          key={status.value}
                          style={[
                            styles.button,
                            getTaskStatus(task.id) === status.value && styles.activeButton,
                          ]}
                          onPress={() => setTaskStatus(task.id, status.value)}
                        >
                          <Text style={styles.buttonText}>{status.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = {
  screen: { flex: 1, backgroundColor: "#1a1a2e" },
  content: { padding: 20, paddingBottom: 96 },
  title: { color: "white", fontSize: 30, fontWeight: "700" as const, marginBottom: 18 },
  section: { marginBottom: 26 },
  subject: { color: "white", fontSize: 24, fontWeight: "700" as const, marginBottom: 12 },
  chapter: { marginBottom: 16, paddingLeft: 8 },
  chapterTitle: { color: "white", fontSize: 19, fontWeight: "700" as const, marginBottom: 10 },
  task: { backgroundColor: "#242747", padding: 14, borderRadius: 8, marginBottom: 10 },
  taskTitle: { color: "white", fontSize: 17, fontWeight: "700" as const, marginBottom: 8 },
  statusText: { color: "white", marginBottom: 10 },
  buttonRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
  button: { backgroundColor: "#2f365f", paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, marginBottom: 4 },
  activeButton: { backgroundColor: "#4a90e2" },
  buttonText: { color: "white", fontWeight: "700" as const },
};
