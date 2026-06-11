# Alcovia

Alcovia is an offline-first study app built with TypeScript, React Native (Expo), Express, and n8n.

## 1. Overview

Alcovia is an offline-first study app for grades 6-12 with focus sessions, syllabus progress tracking, two-device sync, and automated notifications via n8n.

## 2. How to Run

### Prerequisites

- Node.js 20+

### Step 1 - Start n8n

```bash
npx n8n
# opens at http://localhost:5678
```

### Step 2 - Start the server

```bash
cd apps/server
npx tsx index.ts
# runs at http://localhost:3000
```

### Step 3 - Start the client

```bash
cd apps/client
npx expo start --web
# runs at http://localhost:8081
```

### Step 4 - Open two devices

- Device A: [http://localhost:8081/?device=A](http://localhost:8081/?device=A) in a normal browser
- Device B: [http://localhost:8081/?device=B](http://localhost:8081/?device=B) in an incognito browser

### Step 5 - Import n8n workflow

1. Open [http://localhost:5678](http://localhost:5678)
2. Click `+ New Workflow` -> `Import from file`
3. Select `n8n-workflow.json`
4. Publish the workflow

## 3. Conflict Cases Handled

- Same task edited on both devices: vector clock comparison, then `done` > `in_progress` > `not_started` priority
- Task deleted on one device, edited on other: tombstone wins
- Same sync message arriving twice: deduped by `opId` on server
- Same focus session synced from both devices: coins/streak awarded once, n8n notification fired once

## 4. Known Limitations / What I'd Do Next

- Server state resets on restart because there is no persistent database
- No real WhatsApp integration; `httpbin.org` is used as a mock sink
- Sync sends full pending operations, not a delta, which is inefficient at scale
- No user-facing conflict resolution UI
- In production, we would add PostgreSQL, proper auth, and delta sync

## 5. n8n Workflow

The n8n workflow is located at `n8n-workflow.json`. Import it into any n8n instance.

The workflow:

- Receives a webhook from Express when a focus session succeeds
- Checks if `sessionId` was already notified using static data for deduplication
- Sends a notification to `httpbin.org/post` as a mock sink
