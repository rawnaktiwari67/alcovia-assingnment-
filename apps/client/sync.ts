import { storage } from "./storage";

export type Operation = {
  opId: string;
  type: "focus_session_update" | "task_status_update";
  payload: any;
  deviceId: string;
  studentId: string;
  vectorClock: Record<string, number>;
};

export class SyncEngine {
  deviceId: string;
  studentId: string;
  serverUrl: string;
  isOnline = true;

  constructor(deviceId: string, studentId: string, serverUrl: string) {
    this.deviceId = deviceId;
    this.studentId = studentId;
    this.serverUrl = serverUrl;
  }

  setOnline(isOnline: boolean): void {
    this.isOnline = isOnline;
  }

  tickClock(): Record<string, number> {
    const clock = storage.get(this.deviceId, "vectorClock") ?? {};
    const nextClock = {
      ...clock,
      [this.deviceId]: (clock[this.deviceId] ?? 0) + 1,
    };

    storage.set(this.deviceId, "vectorClock", nextClock);
    return nextClock;
  }

  addPendingOp(op: Operation): void {
    const pendingOps = this.getPendingOps();
    storage.set(this.deviceId, "pendingOps", [...pendingOps, op]);
  }

  async sync(): Promise<any> {
    if (!this.isOnline) {
      return null;
    }

    const pendingOps = this.getPendingOps();

    try {
      const response = await fetch(`${this.serverUrl}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: this.studentId,
          deviceId: this.deviceId,
          ops: pendingOps,
        }),
      });

      if (!response.ok) {
        return null;
      }

      const data = await response.json();

      if (data.success) {
        storage.set(this.deviceId, "pendingOps", []);

        if (data.serverState) {
          storage.set(this.deviceId, "lastSyncServerState", data.serverState);
          storage.set(this.deviceId, "sessions", data.serverState.sessions ?? {});
          storage.set(this.deviceId, "taskStates", data.serverState.taskStates ?? {});
          storage.set(this.deviceId, "stats", {
            streak: data.serverState.streak ?? 0,
            coins: data.serverState.coins ?? 0,
            focusMinutesToday: data.serverState.focusMinutesToday ?? 0,
          });
        }

        return data.serverState ?? null;
      }
    } catch {
      return null;
    }

    return null;
  }

  getPendingOps(): Operation[] {
    return storage.get(this.deviceId, "pendingOps") ?? [];
  }
}
