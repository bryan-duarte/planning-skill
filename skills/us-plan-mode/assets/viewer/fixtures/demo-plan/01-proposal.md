# Demo Plan: Every Viewer Component

> "A test fixture is a plan that never ships and never disappoints."
> - El Barto

## Overview

**Request**: Show one example of every component of the plan viewer.

**Created**: 2026-11-01

## What

- Each module spec uses a different set of components.
- Module 01 holds every diff form. Module 02 holds every diagram. Module 03 uses the legacy format.

## Why

| Component | Module |
|---|---|
| Change card, Today → Proposed, Files table | 01, 02 |
| Unified diff, multi-hunk diff, new and deleted file | 01 |
| Legacy `// path` diff, bullet Files list | 03 |
| `callstack`, `mermaid diff`, `mermaid`, `services` | 02 |

## Impact

Links to check: [Core diffs](04-implementation/01-core-diffs/spec.md), [the diagrams section](04-implementation/02-diagrams/spec.md#diagramas-de-flujo), [the legacy module](04-implementation/03-legacy-format/spec.md), and [an external page](https://example.com).

## Flow

```mermaid
flowchart LR
  A[01 Core diffs] --> B[02 Diagrams]
  B --> C[03 Legacy format]
```

## Watch out

> [!WARNING]
> Keep this fixture in sync with the spec format. The viewer tests depend on it.

> [!NOTE]
> A note callout in the proposal.
