# Alcovia Decisions

Alcovia is an offline-first study app. These decisions document how we handle local changes, synchronization, conflicts, and idempotency.

## 1. Data & Sync Model

We use an operation log + vector clocks.

Each device maintains pending operations locally in `localStorage`, namespaced by `deviceId`. On sync, operations are `POST`ed to the server, which applies them in order and deduplicates them by `opId`.

## 2. Conflict Resolution

Task status conflicts use vector clock comparison first. If the operations are concurrent, priority is:

1. `done`
2. `in_progress`
3. `not_started`

This priority ensures progress never silently regresses.

Tombstones always win over edits. If a task has been deleted, later or concurrent edits do not restore it.

Focus sessions are immutable once completed. Duplicate `sessionId` values are ignored.

## 3. Why Two Devices Always Converge

Both devices send all pending operations to the same server. The server is the single source of truth.

After sync, both devices receive the same server state. Vector clocks ensure causal ordering is respected, so each device eventually converges to the same result.

## 4. Idempotency

Backend idempotency is based on stable operation IDs. Every operation has a stable `opId` generated as a UUID. The server stores all processed `opId` values and skips duplicates.

n8n idempotency uses `$getWorkflowStaticData` to store seen `sessionId` values. If the same `sessionId` arrives twice, the second event is dropped. The notification fires exactly once per session.

## 5. One Tradeoff

Server state is in-memory, so it resets on restart.

A production system would use a real database. We chose the in-memory approach for simplicity given the time constraint.
