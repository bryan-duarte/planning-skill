# Legacy Format

| | |
|---|---|
| **What changes** | An old spec without the new sections still opens. |
| **Who notices** | Readers of old plans. |
| **Size** | 1 new · 2 edited · M |
| **Depends on** | [Core Diffs](../01-core-diffs/spec.md), [Diagrams](../02-diagrams/spec.md) |

## Files to Modify

- `src/legacy/old.ts` - Rename the export.
- `src/legacy/new-helper.ts` (new) - A helper module.
- `src/legacy/dead.ts` (delete) - Unused code.

## Steps

- [x] **1. Read the old plan.** The viewer reads the bullet list.
    - *Done when* three files show in the overview.

> [!DECISION]
> Keep the legacy reader. Old plans stay readable.

## Changes

```diff
// src/legacy/old.ts (exportName)
- export const oldName = 1;
+ export const newName = 1;
```

| Setting | Before | After |
|---|---|---|
| Export | `oldName` | `newName` |
