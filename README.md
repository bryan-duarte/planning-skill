<p align="center">
  <img src=".github/assets/banner.png" alt="planning-skill: turn a change request into a reviewable implementation plan" width="100%">
</p>

<p align="center">
  <a href="https://skills.sh"><img alt="skills.sh" src="https://img.shields.io/badge/skills.sh-us--plan--mode-3fb950?style=flat-square"></a>
  <a href=".github/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/bryan-duarte/planning-skill/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square"></a>
  <img alt="Agent: Claude Code" src="https://img.shields.io/badge/agent-Claude%20Code-d97757?style=flat-square">
</p>

# planning-skill

`us-plan-mode` is an agent skill that turns a change request into an implementation plan that a person can review and an agent can execute.

The skill explores your codebase with parallel subagents, asks you the design questions that matter, and writes a plan folder. Each plan has a proposal, your decisions, a task list with commit points, and one spec per module with predicted diffs. A local viewer shows the plan as a dashboard, with diagrams and live reload.

## Install

The skill installs with the [`skills`](https://skills.sh) CLI from Vercel:

```bash
npx skills add bryan-duarte/planning-skill
```

To install it for your user, in every project:

```bash
npx skills add bryan-duarte/planning-skill -g
```

To install it for Claude Code only, with no prompts:

```bash
npx skills add bryan-duarte/planning-skill -a claude-code -g -y
```

### Requirements

| Requirement | Why |
|---|---|
| [Claude Code](https://claude.com/claude-code) | The skill uses the `AskUserQuestion` and `Task` tools and the `Explore` subagent. |
| Python 3.9 or later | The viewer server and the snapshot builder. Standard library only. |
| Git | The plan folder name starts with the current branch name. |

Node.js is not necessary to use the skill. The viewer ships as one prebuilt HTML file.

## Usage

Call the skill with three flags and the change request:

```text
/us-plan-mode --mid --mid --mid add rate limiting to the public API
```

The flags set three dimensions, in this order:

| Position | Dimension | `--low` | `--mid` | `--high` |
|---|---|---|---|---|
| 1 | Context (exploration depth) | Superficial: 2 subagents | Moderate: 6 subagents | Deep: 8 to 12 subagents |
| 2 | Participation (questions to you) | Critical only: 3 to 5 | Balanced: 8 to 15 | Full control: 15 to 25 |
| 3 | Detail (code in the plan) | Pseudocode | Example snippets | Near-final code |

If you give no flags, or fewer than three, the skill asks you for the three levels first.

More examples:

```text
/us-plan-mode --high --high --high implement user authentication
/us-plan-mode --low --low --low refactor the payment module
/us-plan-mode --high --low --mid migrate the auth module
```

## How it works

```mermaid
flowchart LR
  A[Flags or<br/>preference questions] --> B[Parallel<br/>exploration]
  B --> C[Synthesis and<br/>grey areas]
  C --> D[Design questions<br/>to you]
  D --> E[Plan folder]
  E --> F[Live viewer<br/>and snapshot]
```

1. **Preferences.** The skill reads the three flags, or asks for the levels.
2. **Exploration.** `Explore` subagents map the structure, the target code, its dependencies, the data contracts, the conventions, security and performance.
3. **Synthesis.** The skill cross-checks the findings and lists the grey areas: edge cases, hidden assumptions, migration risks.
4. **Decisions.** The skill asks you about each grey area with structured options.
5. **Plan.** The skill writes the plan folder.
6. **Review.** The skill starts the viewer and writes an offline snapshot.

## What you get

```text
docs/plans/<branch>-<feature>-<DDMMYY>/
├── 01-proposal.md          what changes and why
├── 02-preferences.md       your levels and every decision, with the rejected option
├── 03-tasks.md             the task list, with a commit point after each unit of work
├── 04-implementation/
│   ├── 01-<module>/spec.md change card, files table, steps, predicted diffs, contracts
│   └── 02-<module>/spec.md
└── index.html              offline snapshot of the viewer
```

Every plan:

- splits the work into **units of work**, one Conventional Commit each;
- gives each key file a **predicted diff** with real hunk headers;
- puts each risk as a warning next to the step that it affects;
- ends with a **quality gate**: a bug sweep and a polish pass over the applied change.

The plan files use [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/), so each sentence holds one fact or one instruction.

## The plan viewer

The skill starts a local server and prints its URL. The page reloads when a plan file changes.

### Overview

The totals of the plan, and every changed file with its change type and size.

![The overview of a plan in the viewer](.github/assets/screenshots/overview.png)

### Module spec

The change card, the today and proposed states, and the files table of one module.

![The spec of one module in the viewer](.github/assets/screenshots/module-spec.png)

### Diagrams

Call stacks, flowchart diffs and step-by-step service animations, from plain fenced blocks.

![Call stack, flowchart diff and services diagrams in the viewer](.github/assets/screenshots/diagrams.png)

### Tasks

The task list with its progress count.

![The task list of a plan in the viewer](.github/assets/screenshots/tasks.png)

To open a plan folder by hand:

```bash
python3 ~/.claude/skills/us-plan-mode/assets/serve.py docs/plans/<plan-folder>
```

To write an offline snapshot (`index.html` in the plan folder):

```bash
python3 ~/.claude/skills/us-plan-mode/assets/build.py docs/plans/<plan-folder>
```

The server listens on `localhost` only and refuses other `Host` headers.

## Works well with

These are optional. The skill uses them when they are installed and falls back when they are not.

| Name | Kind | Use in the skill |
|---|---|---|
| `technical-researcher` | Subagent | Checks library APIs and versions. Fallback: a `general-purpose` subagent with web access. |
| `codebase-change` | Skill | The polish pass of the quality gate. Fallback: the rules in the task. |
| `us-implement-plan` | Skill | Executes a plan folder and commits at each unit of work. |

## Repository layout

```text
skills/us-plan-mode/
├── SKILL.md                 the skill
└── assets/
    ├── serve.py             live viewer server
    ├── build.py             offline snapshot builder
    └── viewer/              React source of the viewer
        ├── dist/index.html  prebuilt single-file bundle
        └── fixtures/        demo plan
```

## Develop the viewer

```bash
cd skills/us-plan-mode/assets/viewer
pnpm install
pnpm dev        # Vite dev server
pnpm demo       # serve the demo plan with the built bundle
pnpm check:ci   # Biome lint and format check
pnpm build      # type check, then write dist/index.html
```

Commit `dist/index.html` with every source change. CI fails when the bundle does not match the source.

## License

[MIT](LICENSE)
