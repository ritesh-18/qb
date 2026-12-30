# Practice

| Folder | For | Count | Format |
| --- | --- | --- | --- |
| [dsa/](./dsa/README.md) | Coding round: data structures and algorithms, by pattern | 150 | Code + tests |
| [sde/](./sde/README.md) | SDE-2 (level 1): backend, system design in code, low-level design, concurrency | 110 | Code + tests |
| [ai/](./ai/README.md) | AI engineer, about 2 years' experience: tokenizers, RAG, agents, evals, LLM infrastructure, in pure TypeScript | 100 | Code + tests |
| [bug-squash/](./bug-squash/README.md) | AI-assisted debugging round (Stripe-style Bug Squash): fix bugs in a real-looking codebase, with AI allowed | 20 | Buggy code + tests |
| [hld/](./hld/README.md) | System design (HLD) whiteboard round | 25 + guide | Written |
| [behavioral/](./behavioral/README.md) | Managerial, behavioural, bar raiser and HR rounds | 40 + guide | Written |
| [puzzles/](./puzzles/README.md) | Puzzle round | 30 + guide | Written |

The code tracks each have their own `package.json`. Run `npm install` once inside each of `dsa/`, `sde/`, `ai/` and `bug-squash/`. Each track's README explains how its questions and tests work.

## Which rounds use which folder

| Interview round | Practise with |
| --- | --- |
| Online assessment and DSA coding | `dsa/` |
| Machine coding and LLD | `sde/` 065 to 092, plus other `sde/` questions |
| Backend and concurrency deep dive | `sde/` |
| System design (HLD) | `hld/` |
| AI or LLM engineering round | `ai/`, `hld/` 24 and 25 |
| AI-assisted coding or Bug Squash | `bug-squash/` |
| Hiring manager, behavioural, bar raiser, HR | `behavioral/` |
| Puzzles and guesstimates | `puzzles/` |

## A 12-week plan (about 2 hours a day)

| Weeks | Focus |
| --- | --- |
| 1 to 2 | `dsa/` arrays, two pointers, sliding window, stack. Write your story bank (`behavioral/00`). |
| 3 to 4 | `dsa/` binary search, linked lists, trees. `hld/00` and three designs. |
| 5 to 6 | `dsa/` heaps, backtracking, graphs. `sde/` caching, rate limiting and concurrency. |
| 7 to 8 | `dsa/` dynamic programming and greedy. LLD: `sde/` 065 to 092. Five more HLD designs. |
| 9 to 10 | `sde/` distributed systems, or `ai/` if you're targeting AI roles. Two `bug-squash/` rounds a week. |
| 11 to 12 | Mock interviews: one coding, one LLD, one HLD and one behavioural each week. Puzzles if your target companies ask them. Revisit anything you got wrong. |

Before you start, run `git init && git add . && git commit -m "starters"` here, so you can reset any question later with `git checkout -- <folder>/src`.
