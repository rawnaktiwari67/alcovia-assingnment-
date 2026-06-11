import express from "express";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";

type TaskStatus = "not_started" | "in_progress" | "done";

type TaskState = {
  taskId: string;
  status: TaskStatus;
  vectorClock: Record<string, number>;
  deviceId: string;
  tombstone?: boolean;
};

type FocusSession = {
  id: string;
  studentId: string;
  deviceId: string;
  targetMinutes: number;
  startedAt: number;
  status: "in_progress" | "success" | "failed";
  failReason?: "give_up" | "app_switch";
  completedAt?: number;
  vectorClock: Record<string, number>;
};

type StudentState = {
  processedOpIds: Set<string>;
  notifiedSessionIds: Set<string>;
  sessions: Record<string, FocusSession>;
  taskStates: Record<string, TaskState>;
  streak: number;
  coins: number;
  focusMinutesToday: number;
  vectorClock: Record<string, number>;
};

type Operation = {
  opId: string;
  type: "focus_session_update" | "task_status_update";
  payload: any;
  deviceId: string;
  studentId: string;
  vectorClock: Record<string, number>;
};

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || "http://localhost:5678/webhook/focus-success";
const app = express();

const port = 3000;
const store: Record<string, StudentState> = {};

app.use(cors());
app.use(express.json());

function getStudent(studentId: string): StudentState {
  if (!store[studentId]) {
    store[studentId] = {
      processedOpIds: new Set<string>(),
      notifiedSessionIds: new Set<string>(),
      sessions: {},
      taskStates: {},
      streak: 0,
      coins: 0,
      focusMinutesToday: 0,
      vectorClock: {},
    };
  }

  return store[studentId];
}

function mergeClocks(
  a: Record<string, number>,
  b: Record<string, number>
): Record<string, number> {
  const merged: Record<string, number> = { ...a };

  for (const [key, value] of Object.entries(b)) {
    merged[key] = Math.max(merged[key] ?? 0, value);
  }

  return merged;
}

function compareClock(
  a: Record<string, number>,
  b: Record<string, number>
): "before" | "after" | "concurrent" {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let aLess = false;
  let aGreater = false;

  for (const key of keys) {
    const aValue = a[key] ?? 0;
    const bValue = b[key] ?? 0;

    if (aValue < bValue) {
      aLess = true;
    }

    if (aValue > bValue) {
      aGreater = true;
    }
  }

  if (aLess && !aGreater) {
    return "before";
  }

  if (aGreater && !aLess) {
    return "after";
  }

  return "concurrent";
}

function resolveTaskConflict(existing: TaskState | undefined, incoming: TaskState): TaskState {
  if (!existing) {
    return incoming;
  }

  if (existing.tombstone || incoming.tombstone) {
    return existing.tombstone ? existing : incoming;
  }

  const comparison = compareClock(incoming.vectorClock, existing.vectorClock);

  if (comparison === "after") {
    return incoming;
  }

  if (comparison === "before") {
    return existing;
  }

  const priority: Record<TaskStatus, number> = {
    not_started: 0,
    in_progress: 1,
    done: 2,
  };

  return priority[incoming.status] >= priority[existing.status] ? incoming : existing;
}

function toTaskState(op: Operation): TaskState {
  return {
    taskId: op.payload.taskId,
    status: op.payload.status,
    vectorClock: op.vectorClock,
    deviceId: op.deviceId,
    tombstone: op.payload.tombstone,
  };
}

function toFocusSession(op: Operation): FocusSession {
  return {
    id: op.payload.id ?? op.payload.sessionId ?? uuidv4(),
    studentId: op.studentId,
    deviceId: op.deviceId,
    targetMinutes: op.payload.targetMinutes ?? 0,
    startedAt: op.payload.startedAt ?? Date.now(),
    status: op.payload.status,
    failReason: op.payload.failReason,
    completedAt: op.payload.completedAt,
    vectorClock: op.vectorClock,
  };
}

function publicServerState(student: StudentState) {
  return {
    streak: student.streak,
    coins: student.coins,
    focusMinutesToday: student.focusMinutesToday,
    sessions: student.sessions,
    taskStates: student.taskStates,
  };
}

function fullStudentState(student: StudentState) {
  return {
    ...publicServerState(student),
    processedOpIds: Array.from(student.processedOpIds),
    notifiedSessionIds: Array.from(student.notifiedSessionIds),
    vectorClock: student.vectorClock,
  };
}

async function notifyFocusSuccess(student: StudentState, session: FocusSession) {
   const webhookUrl = N8N_WEBHOOK_URL;

  if (!webhookUrl || student.notifiedSessionIds.has(session.id)) {
    return;
  }

  await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: session.id,
      studentId: session.studentId,
      streak: student.streak,
      coins: student.coins,
      message: "Focus session completed successfully.",
    }),
  });

  student.notifiedSessionIds.add(session.id);
}

app.post("/sync", async (req, res) => {
  const { studentId, deviceId, ops = [] } = req.body as {
    studentId: string;
    deviceId: string;
    ops: Operation[];
  };

  if (!studentId || !deviceId || !Array.isArray(ops)) {
    return res.status(400).json({ success: false, error: "Invalid sync payload" });
  }

  const student = getStudent(studentId);

  for (const op of ops) {
    if (!op.opId || student.processedOpIds.has(op.opId)) {
      continue;
    }

    if (op.type === "task_status_update") {
      const incoming = toTaskState(op);
      const resolved = resolveTaskConflict(student.taskStates[incoming.taskId], incoming);
      student.taskStates[incoming.taskId] = {
        ...resolved,
        vectorClock: mergeClocks(
          student.taskStates[incoming.taskId]?.vectorClock ?? {},
          incoming.vectorClock
        ),
      };
    }

    if (op.type === "focus_session_update") {
      const incoming = toFocusSession(op);
      const existing = student.sessions[incoming.id];
      const wasAlreadySuccessful = existing?.status === "success";

      student.sessions[incoming.id] = {
        ...(existing ?? incoming),
        ...incoming,
        vectorClock: mergeClocks(existing?.vectorClock ?? {}, incoming.vectorClock),
      };

      if (incoming.status === "success" && !wasAlreadySuccessful) {
        student.coins += 50;
        student.streak += 1;
        student.focusMinutesToday += incoming.targetMinutes;
        await notifyFocusSuccess(student, student.sessions[incoming.id]);
      }
    }

    student.vectorClock = mergeClocks(student.vectorClock, op.vectorClock);
    student.processedOpIds.add(op.opId);
  }

  return res.json({
    success: true,
    serverState: publicServerState(student),
  });
});

app.get("/state/:studentId", (req, res) => {
  const student = getStudent(req.params.studentId);
  return res.json(fullStudentState(student));
});

app.listen(port, () => {
  console.log("Server running on port 3000");
});
