# Ignoa

A cosy pixel farm game for learning Russian (ТЭУ / A1 first; more languages later).
Learn in the Schoolhouse, practise by casting words against monsters in the Cave, and grow your farm with daily reviews.

## Layout

| Folder | What it is |
|---|---|
| `apps/web` | The phone app (React + Vite, landscape). Schoolhouse lesson → Cave → turn-based battle, drawn on a 210×98 canvas at 4× with HTML UI on top. |
| `packages/engine` | Pure TypeScript game + learning logic: question templates, battle rules, FSRS review scheduling. No UI. |
| `packages/content` | Lessons written as YAML, validated with Zod (stress marks, gender rules, traps), built to JSON. |
| `packages/ui` | Design tokens for the pixel UI. |

## Commands

```sh
pnpm install
pnpm test            # all tests
pnpm typecheck
pnpm content:check   # validate every lesson file
pnpm dev             # run the app at http://localhost:5173
```

## Content rules (enforced by `pnpm content:check`)

- Every Russian word of 2+ syllables shows its stress (´) or ё.
- Non-trap nouns must follow the ending → gender rule. Traps must break it and carry a note.
- Each lesson's battle ends with exactly one boss.

## Art

Approved pixel art lives in `apps/web/public/art` (1× PNGs + `sprites.json`). To bring in a new pack:

```sh
node scripts/import-art.mjs <path-to-pack>   # folder with manifest.json and png/1x/
```

Anything the pack doesn't have yet is drawn as a placeholder in code, and the real sprite takes over automatically once it exists:
- `apps/web/src/art/placeholders.ts`: bear, honey jar, bear claw, bandage, chamomile tea
- `apps/web/src/scenes/cave.ts`: the cave background and battle arena
