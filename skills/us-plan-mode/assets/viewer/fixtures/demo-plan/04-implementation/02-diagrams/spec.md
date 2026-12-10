# Diagrams

| | |
|---|---|
| **What changes** | Each diagram fence renders once, with a valid and an invalid example. |
| **Who notices** | The reviewer of a plan. |
| **Files** | 0 new · 1 edited · 0 deleted |
| **Depends on** | [Core Diffs](../01-core-diffs/spec.md) |

## Today → Proposed

**Today.** A reviewer reads call paths as plain text.

**Proposed.** A reviewer sees a call stack, a flow change and a service animation.

## Files

| File | Change | +/− | What happens |
|---|---|---|---|
| `src/x.ts` | `EDIT` | `+1 −1` | A diff fence with no file headers. The heading names the file. |

## Diagramas de flujo

This heading has Spanish characters. [Link to the next heading](#diseño). [Link back to the core module](../01-core-diffs/spec.md#steps).

### Diseño

```callstack [GET /orders]
 response = handle(GET /orders)
 ├── requireSession(req, res, next)
-│   └── session = sessions.get(id)        # empty after a restart
+│   └── session = await store.find(id)    # survives a restart
 └── return listOrders(session.userId)
```

```mermaid diff [Sessions move to Postgres]
 flowchart LR
-  API --> Map[(in-memory Map)]
+  API --> Store[SessionStore]
+  Store --> PG[(sessions table)]
   Client -- HTTP --> API
-  API -.-> Cache{{cache}}
+  Worker & Cron --> Store
```

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  C->>A: GET /orders
  A-->>C: 200 OK
```

```services
title "Session login"
summary "The API writes a session row. The worker reads it later."
%% A comment line
service API "HTTP server"
  state sessions = 0
  service Router "Express router"
    state routes = 3
service Postgres
  state rows = 0

start "Alice logs in"
  > The API stores the session in Postgres.

step "The API writes the session"
  API -> Postgres: INSERT session
  > One row per login.
  Postgres.rows = 1

step "The router counts the session"
  Router -> API: session ready
  API.sessions = 1
```

### Broken fences

The two fences below are invalid on purpose. Each must show a code block with an error chip.

```services
service API
step "Bad"
  API -> Nowhere: call
  this line is not valid
```

```mermaid
flowchart LR
  A -->
```

### `src/x.ts`

```diff
-const port = 3000;
+const port = Number(process.env.PORT ?? 3000);
```

### Nested fences

````markdown
```callstack [GET /orders]
 response = handle(GET /orders)
-│   └── session = sessions.get(id)        # empty after a restart
```

```mermaid diff [Flow]
 flowchart LR
-  API --> Map[(in-memory Map)]
```

    an indented code line
`inline code` and **bold** and a [link](https://example.com)
````
