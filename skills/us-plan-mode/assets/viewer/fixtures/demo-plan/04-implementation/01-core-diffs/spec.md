# Core Diffs

| | |
|---|---|
| **What changes** | Sessions move from an in-memory map to a session store. |
| **Who notices** | Every user who logs in after a restart. |
| **Files** | 3 new · 5 edited · 1 deleted |
| **Depends on** | Nothing |

## Today → Proposed

**Today.** The server keeps sessions in a map. A restart logs every user out.

**Proposed.** The server keeps sessions in a store. A restart keeps every session.

## Files

| File | Change | +/− | What happens |
|---|---|---|---|
| `src/session/store.ts` | `NEW` | `+12` | `SessionStore` with `find` and `save`. |
| `src/server.ts` | `EDIT` | `+3 −2` | `requireSession` reads from the store. |
| `src/session/memory.ts` | `DELETE` | `−6` | The map goes. |
| `src/config.py` | `EDIT` | `+2 −1` | Renames the TTL setting. The table count is wrong on purpose. |
| `src/legacy/huge.ts` | `EDIT` | `+1 −1` | One edit inside a long run of context lines. |
| `src/a.ts` | `EDIT` | `+1 −1` | A git-style diff with a `diff --git` header. |
| `src/b.ts` | `NEW` | `+1` | A new file in the same fence. |
| `src/routes/orders.ts` | `EDIT` | `~+8 −3` | Estimate only. No fence. |
| `README.md` | `EDIT` | | No count. |

## What the user sees

```text
BEFORE                         AFTER
┌──────────────────────┐       ┌──────────────────────┐
│ Session expired      │       │ Welcome back, Alice  │
└──────────────────────┘       └──────────────────────┘
A restart logs you out.        A restart keeps you in.
```

## Steps

- [x] **1. Add the session store.** Write `SessionStore` with `find` and `save`.
    - *Done when* a unit test saves and finds one session.
- [ ] **2. Remove the memory map.** Delete `memory.ts` and its import.
    - *Done when* `grep -r sessions.get src` returns nothing.

> [!WARNING]
> Run the migration before the deploy. The store table must exist.

## Changes

> [!NOTE]
> Snippets are orientative.

### `src/session/store.ts` (new)

```diff
--- /dev/null
+++ b/src/session/store.ts
@@ -0,0 +1,12 @@
+import type { Session } from "./types";
+
+export class SessionStore {
+  async find(id: string): Promise<Session | null> {
+    const rows = await db.query("SELECT * FROM sessions WHERE id = $1", [id]);
+    return rows[0] ?? null;
+  }
+
+  async save(session: Session): Promise<void> {
+    await db.query("INSERT INTO sessions VALUES ($1, $2)", [session.id, session.userId]);
+  }
+}
```

### `src/server.ts`

```diff
--- a/src/server.ts
+++ b/src/server.ts
@@ -1,4 +1,4 @@ imports
 import express from "express";
-import { sessions } from "./session/memory";
+import { SessionStore } from "./session/store";
 
 const app = express();
@@ -20,4 +20,5 @@ export function requireSession
 export function requireSession(req, res, next) {
-  const session = sessions.get(req.cookies.id);
+  const store = new SessionStore();
+  const session = await store.find(req.cookies.id);
   if (!session) return res.status(401).end();
   next();
```

> [!DECISION]
> Create the store per request. A shared pool lives inside `db`.

### `src/session/memory.ts`

```diff
--- a/src/session/memory.ts
+++ /dev/null
@@ -1,6 +0,0 @@
-import type { Session } from "./types";
-
-export const sessions = new Map<string, Session>();
-export function clearSessions(): void {
-  sessions.clear();
-}
```

### `src/config.py`

```diff
--- a/src/config.py
+++ b/src/config.py
@@ -10,3 +10,3 @@ class Settings
 class Settings(BaseSettings):
-    session_ttl: int = 3600
+    session_ttl_seconds: int = 3600
     debug: bool = False
```

### `src/legacy/huge.ts`

```diff
--- a/src/legacy/huge.ts
+++ b/src/legacy/huge.ts
@@ -40,14 +40,14 @@ function render
 function render(order: Order): string {
   const lines: string[] = [];
   lines.push(order.id);
   lines.push(order.customer);
   lines.push(order.address);
   lines.push(order.city);
   lines.push(order.country);
   lines.push(order.phone);
   lines.push(order.email);
   lines.push(order.notes);
   lines.push(order.status);
   lines.push(order.createdAt);
-  return lines.join("\n");
+  return lines.join("\r\n");
 }
```

### `src/a.ts` and `src/b.ts`

```diff
diff --git a/src/a.ts b/src/a.ts
index 1111111..2222222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,2 +1,2 @@
-export const a = 1;
+export const a = 2;
 export const keep = true;
diff --git a/src/b.ts b/src/b.ts
new file mode 100644
--- /dev/null
+++ b/src/b.ts
@@ -0,0 +1,1 @@
+export const b = 3;
```

## Contracts

```ts
export interface Session {
  id: string;
  userId: string;
  expiresAt: Date; // UTC
}
```

```json
{ "id": "s_123", "userId": "u_42", "expiresAt": "2026-11-01T00:00:00Z" }
```

```bash
pnpm migrate --name add-sessions-table
```

```python
def ttl_seconds(settings: Settings) -> int:
    return settings.session_ttl_seconds
```
