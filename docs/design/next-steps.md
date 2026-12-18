# Ignoa: game-dev review and next steps (as of 2026-12-19)

## Where the game is
Playable end to end:
- **Home:** wake in My Room, then the farm, with decorating, grid movement and a minimap.
- **Notice board:** a yellow "!" for anything new, last night's sales, quests.
- **Getting around:** the map, the travel card, then the Schoolhouse level board.
- **The lesson loop:** the lesson, the cave floor, turn-based battles, then results.
- **The word book:** it fills as you clear lessons, and that unlocks more of the farm.
- **The other five places** (plus the market's six shops) open from the map as baseline screens.
- **Saving:** a menu on every screen, save and new game, all saved on the device.

## The biggest gaps, ranked like a game dev would

### 1. A new player has nothing real to do on Day 1 (blocker)
Only Lesson 3 exists, and its level board shows Lv 1–2 as "being written". A brand-new player has 0 words, so watering, the coop and the cow are all locked, and the only lesson assumes two earlier ones.
**Next:** write **Lesson 1** (greetings + Cyrillic sounds; ends with Огонёк waking by the rope bridge) and **Lesson 2** (Э́то… / "this is"). Then script a **first-day tutorial**:
1. Wake in My Room, then the mirror.
2. Go outside: the board shows "!", and your first quest is "Go to the Schoolhouse".
3. Map, then Lv 1, then the cave floor.
4. Огонёк wakes, the first words land in the word book, and you come home to the farm with something to show for it.

### 2. There is no sound at all (blocker for a language app)
Listening is half of ТЭУ, and pronunciation can't be learned silently. Nothing has audio yet: words, the teacher, the station, Огонёк.
**Next:** an audio layer:
- every word in the YAML gets a recording (licensed TTS first, a native speaker later), with a 🔊 on every word card;
- short UI sounds (step, harvest, coin, a correct cast, the "!" chime);
- a mute switch in Settings.

### 3. Game feel ("juice") is thin
- Harvesting, earning coins and unlocking all happen as a toast. Coins should fly to the HUD counter, and a harvested crop should pop up and land in the bag.
- **Unlocks deserve a moment:** "📖 10 words! Watering is open" as a short celebration card (rare, so it can afford delight), then the notice board shows "!".
- Battles need a tiny hit-stop (2–3 frames) and a 2px screen nudge on a hit; calming a monster needs a sparkle.
- The farmer still has one standing sprite. Walk cycles are requested, and the game uses them automatically when they land.

### 4. Time of day and the shape of a day
There's no clock, so Lantern Lane ("evenings only") and festivals can't work.
**Recommendation:** use **day phases** (morning, afternoon, evening) that advance when you finish activities, *not* a real-time clock, so there's no rush. Evening opens Lantern Lane; the bed is always there.

### 5. Coins have nowhere to go
Coins come from quests, lessons and shipping, but nothing sells you anything yet.
**Next:** Market Street shops: seeds (Ма́ша), furniture (Сте́па), clothes (Ва́ся), and a trader (Ли́са) who buys crops and monster gifts. Then the **Valley Board** community projects from the story doc.

### 6. Friendship and speaking (designed, not built)
The six-level speaking ladder per shop owner is in `game-systems.html` but not in code. It needs:
- conversation content per owner and level;
- a heart meter;
- daily chat;
- gifts;
- the microphone step at levels 5–6.

### 7. Phone-readiness
- It isn't installable yet: needs a PWA manifest, icons and an offline service worker.
- Some buttons are under 44px tall (the small `btn small` ones): fine with a mouse, fiddly on a phone.
- Test on a real phone (Safari) over the local network.
- The cave screen re-renders every frame while walking (a Zustand update per frame). Move the walker position into a ref, as the farm does.

### 8. Art still placeholder
Room walls and floor, the farmhouse exterior, the hedge, the cave backgrounds (the pack has them now but the game doesn't use them yet), menu icons (emoji today), and three villager portraits. All of these are requested from Neon; the game swaps them in automatically by sprite name.

## Animation and movement review (Emil Kowalski standards)
Fixed in commit `b34395b`:
- **Огонёк:** jumped 24px whenever the farmer turned. He now trails on a spring.
- **The action prompt:** re-animated every time you stepped near something. It now appears without animation.
- **Toasts:** used keyframes. They're now interruptible transitions.

Still to do:
- **Cave walking:** constant speed with no easing in or out. A two-frame ease-out when stopping at a monster would read better, and Grid Step should come to the cave too for consistency.
- **Screen wipe:** about 600ms between screens in total. Fine for travel, but too slow for menu ↔ map, which happens often. Use a 150ms crossfade for in-place menu screens and keep the wipe for real travel.
- **Travel card flip:** 360ms in 6 steps is in character (pixel) and rare, so it's fine.
- **Grid steps:** 190ms per tile, linear, with ease-out only on a tap route's last step. Correct for grid games; keep it.

## Suggested order for the next sessions
1. Lessons 1 and 2, plus the first-day tutorial (gap 1).
2. Audio for words and UI (gap 2).
3. Unlock celebration card, coin and harvest juice, battle hit-stop (gap 3).
4. Market shops, so coins have a use; then the Valley Board (gap 5).
5. Day phases, so Lantern Lane can open in the evening (gap 4).
6. The friendship ladder with the first shop owner, Ёжик (gap 6).
7. Make it installable and test on a real phone (gap 7).
