# My Room, My Farm and the notice board

How the home part of Ignoa is built: the system architecture (where the code and data live, and what the rules are) and the design architecture (screens, views, modes, and how decorating works).

## In plain words

- **The world is one save file.** Your day number, coins, bag, every piece of furniture and every garden plot live in one object called `World`. It's saved on your phone (IndexedDB) a moment after anything changes. Nothing needs the internet.
- **The rules are separate from the screens.** "Can this armchair go here?", "does this carrot grow tonight?" and "what sold?" are answered by the engine, a plain TypeScript library with no screens. It has tests, so the rules can't quietly break when the art or screens change.
- **The screens only draw and ask.** My Room and My Farm draw the world on a pixel canvas, send your taps to the engine, and show what it decides. If the engine says no, the screen shows the reason ("Keep the doorway clear").
- **Watering is locked until you've learned some words.** Watering a crop means answering one review word, and those words come only from your **word book**: every word from a lesson whose cave floor you've cleared. Until the word book has **10 words**, watering is greyed out with a 🔒 and rain waters the farm at night, so crops still grow. Clearing Lesson 3 unlocks it. From then on, crops grow only when you water them by reviewing.
- **You can move almost anything.** Furniture in the room, and on the farm the plots, bin, board, coop, barn, well and fences. The engine refuses only placements that would break something: overlaps, wall vs floor, doorways, and anything that would cut off a door or something you use.

## System architecture

```mermaid
flowchart LR
  subgraph Content["packages/content (YAML → JSON)"]
    L[Lessons: words, rules]
  end
  subgraph Engine["packages/engine (pure TypeScript, tested)"]
    Q[questions + battle]
    S[srs: FSRS review timing]
    W[world/: catalog, maps, layout rules, path, farm, day, quests]
  end
  subgraph App["apps/web (React + canvas)"]
    TD[TopDown: My Room / My Farm]
    P[Panels: notice board, watering card, plot, bin, sleep]
    DP[DecorPanel]
    ST[(useWorld store)]
  end
  DB[(IndexedDB via Dexie: saves, memories, answers)]
  SB[(Supabase: later sync)]
  L --> Q
  L --> P
  W --> ST
  S --> P
  ST <--> TD
  ST <--> P
  ST <--> DP
  ST -- autosave 300 ms --> DB
  P -- review result --> DB
  DB -. step 6 .-> SB
```

### Engine modules (`packages/engine/src/world/`)

| File | What it owns |
|---|---|
| `catalog.ts` | Every placeable thing: size in tiles, layer (`floor`, `rug`, `wall`), which maps it's allowed on, whether it blocks walking, what using it does, its sprite, its shop price. Core art and rules; the Russian names are the `locale-ru` skin. |
| `maps.ts` | The fixed shape of each map: size, walls, the farmhouse, doors and the farm gate (warps), reserved doorway tiles, the entry tile. |
| `layout.ts` | Placement rules (`canPlace`), what blocks walking, where you stand to use an item (`accessTiles`), and the reachability check. |
| `path.ts` | A* pathfinding for tap-to-walk, plus flood fill for reachability. |
| `world.ts` | The `World` save, crops, actions (move/store/place, plant, water, harvest, eggs, ship, buy, claim a quest), daily quests, and `sleep()`, which ends the day. |

Every action is a pure function, `(world, …) → { ok: true, world } | { ok: false, error }`. It never changes the old world, so undo and replays stay easy later. The screens call `apply(result)`, which saves on success or shows the error text.

### The `World` save

```ts
World {
  version: 1, day, coins,
  inventory: { 'seed:carrot': 3, 'crop:strawberry': 1, 'egg': 2, 'furniture:armchair': 1, … },
  maps: {
    room: { map: 'room', items: Placed[] },
    farm: { map: 'farm', items: Placed[] }   // plots carry { crop, stage 0–3, growth, watered }
  },
  shipping: { 'crop:carrot': 2 },            // sold overnight
  today: { watered, shipped, eggs },          // quest counters
  eggsReady, lessonCleared,
  dictionary: string[],                      // the word book: ids of words from cleared lessons
  summary: { day, sold[], coins, grew, ripe, rained } | null,   // shown on the notice board
  quests: Quest[], nextUid
}
Placed { uid, defId, x, y, plot? }           // (x, y) = top-left tile of the footprint
```

IndexedDB tables (`apps/web/src/save/db.ts`):
- `saves` (the world);
- `memories` (FSRS state for each word × skill);
- `answers`, an append-only log of every answer. This is what gets synced to Supabase later.

### Placement rules (`canPlace`)

Each check runs in order, and the first one that fails is the reason shown to the player.

1. **wrong-map:** a barn can't go in the bedroom.
2. **out-of-bounds.**
3. **wrong-area:** floor things on the floor rows, wall things on the room's top two wall rows.
4. **blocked:** walls, the farmhouse, the hedge.
5. **doorway:** door tiles and the tile in front of each door stay clear.
6. **overlap:** with anything else on the same layer. Furniture *can* stand on a rug.
7. **blocks-path:** after placing a solid thing, the player must still be able to walk from the entry to every door and gate, and to a spot next to every usable item (bed, mirror, board, bin, plots, coop…). This stops you from trapping yourself or walling off the bed.

There are two more rules for moving things:
- **plot-in-use:** a plot with a crop in it can't be moved or stored. Harvest it first.
- **essential:** the bed, mirror, shipping bin and notice board can be moved but never put in the bag.

### The day loop

```mermaid
sequenceDiagram
  participant Room as My Room
  participant Farm as My Farm
  participant Board as Notice board
  participant E as Engine
  Room->>Farm: walk out of the door
  Farm->>Board: tap the board
  Board-->>Farm: last night's sales + today's quests
  Farm->>E: water(plot) after a right answer on the review card
  Farm->>E: harvest / collect eggs / ship
  Farm->>E: gate → Schoolhouse → cave → lessonCleared = true
  Room->>E: sleep()
  E-->>Room: summary: sold, coins, grew, ripe → new day, new quests
```

### The word book and the watering unlock

- `learnWords(world, ids)` adds a cleared lesson's words to `dictionary`. The lesson flow calls it when the final boss of a floor is calmed.
- `WATERING_UNLOCK_WORDS = 10`. `wateringUnlocked(world)` is true from then on.
- Locked: `water()` returns `watering-locked`; the plot prompt is greyed with a 🔒; the board shows a **Learn 10 words** quest in place of the watering quest; `sleep()` marks `rained: true` and grows every planted crop.
- Unlocked: the watering card draws only from the word book. Due words come first (FSRS), then words never reviewed.
- `migrateWorld()` upgrades older saves that don't have a word book yet.

`sleep()`:
1. Sells the shipping bin and adds the coins.
2. Grows watered crops (all planted crops while it's still raining, before the unlock). Each crop needs `daysPerStage` watered days per stage: cabbage 2, the others 1. Dry crops simply wait; nothing dies.
3. Clears watering for the next day, refills the nest, resets the counters and makes new quests.

Two clocks: crops run on **in-game days** (sleeping), while word reviews run on **real time** (FSRS). Watering always asks a word that is due, or a new one when nothing is due.

## Design architecture

### Views

| View | Screens |
|---|---|
| **A · Top-down** (walking, camera follows) | My Room (12×8 tiles), My Farm (28×16 tiles) |
| **C · Close-up / panel** (fixed, over a dimmed map) | Notice board, watering card, plant or harvest, shipping bin, sleep prompt, morning summary |
| **B · Side view** | The cave and battles: the lesson flow, not this part |

### Navigation

```mermaid
flowchart LR
  Room[My Room] -- door --> Farm[My Farm]
  Farm -- farmhouse door --> Room
  Farm -- east gate --> School[Schoolhouse lesson] --> Cave[Cave floor] --> Results
  Results -- Back to the farm --> Farm
  Room -- bed --> Sleep[Sleep → morning summary] --> Room
```

The game opens in My Room, beside the bed.

### Modes

```mermaid
stateDiagram-v2
  [*] --> Walk
  Walk --> Decorate: ✎ Decorate
  Decorate --> Walk: ✓ Done
  Walk --> Panel: use an item (board, plot, bin, bed)
  Panel --> Walk: close / finished
  state Decorate {
    [*] --> Choosing
    Choosing --> Holding: tap an item, or pick from the bag
    Holding --> Holding: tap a tile / arrows to move the ghost
    Holding --> Choosing: Place (if valid) / Put in bag / Cancel
  }
```

- **Walk:** WASD or arrow keys plus E or Space; or tap a tile to walk there (pathfinding), or tap a usable thing to walk up to it and use it. There's no on-screen d-pad. A prompt button at the bottom names what you can do here.
- **Decorate:**
  - A grid appears. Tap a thing to pick it up; it's shown as a ghost.
  - Tap where it should go. The footprint glows **green** if it fits, or **red** with the reason in words.
  - Then **Place**, **Put in bag** or **Cancel**. Arrow buttons nudge the ghost one tile.
  - On a keyboard: arrows nudge, Enter places, Esc cancels, Backspace puts it in the bag.
  - Your bag (stored furniture) is listed in the same panel. Tap an item to start placing it.
- **Panel:** the map stays visible but dimmed, and walking stops until the panel closes.

### Screen layout (840×392 landscape, art at 4×)

- Top-left: day, coins and the place name. Top-right: **Decorate / Done**.
- Bottom centre: the prompt for the nearest action, or a one-line hint. In Decorate mode, the bottom strip is the decorate panel.
- Toasts appear near the top centre. Panels are centred.
- Text is always HTML in the Allo font, never drawn into the pixel art.

### Art slots and placeholders

| Uses the approved art pack | Placeholder (drawn in code until the art exists) |
|---|---|
| Farm tiles (grass, flowers, path, dry and wet soil, fences), crops ×4 in 4 stages, coop, barn, well, shipping bin, notice board, nest with eggs, chickens, cow, farmer, Огонёк; bed, mirror, rug, lamps, armchair, desk, tea table, radio, shelf, pictures, clock, window, hanging plant | Room walls and floor, the farmhouse exterior, the hedge border |

## What's next

1. The wardrobe mirror: choose N1/N2/N3 and a skin tone. This needs the per-preset art.
2. **Feed the cow** (she asks for a crop in Russian) and **egg spelling** (spell the word from letter tiles).
3. Market Street shops: buy seeds and furniture, and sell to the trader.
4. Sync to Supabase: `answers` and world snapshots.
5. Bigger farm maps with warps to the Village Square, once the village exists.
