import { describe, expect, it } from 'vitest';
import {
  learnWords, wateringUnlocked, WATERING_UNLOCK_WORDS, plotLocked, plotLimit, nextUnlock, clearLesson, boardHasNews, markBoardSeen, isUnlocked,
  canPlace, claimQuest, collectEggs, everythingReachable, findPath, harvest, moveItem, newWorld, placeFromBag,
  plant, questProgress, ship, sleep, storeItem, walkBlocker, water, FARM, ROOM, type World,
} from '../src/world/index';

const ok = (r: { ok: boolean; world?: World; error?: string }) => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.world!;
};
const WORDS = Array.from({ length: WATERING_UNLOCK_WORDS }, (_, i) => `w${i}`);
const unlocked = () => learnWords(newWorld(), WORDS);
const withWords = (n: number) => learnWords(newWorld(), Array.from({ length: n }, (_, i) => `w${i}`));
const plotUid = (w: World, i: number) => w.maps.farm.items.filter((x) => x.defId === 'plot')[i]!.uid;
const uidOf = (w: World, map: 'room' | 'farm', defId: string) => w.maps[map].items.find((x) => x.defId === defId)!.uid;

describe('a new world', () => {
  it('starts with a valid room and farm where everything is reachable', () => {
    const w = newWorld();
    expect(everythingReachable(w.maps.room)).toBe(true);
    expect(everythingReachable(w.maps.farm)).toBe(true);
    for (const map of ['room', 'farm'] as const)
      for (const it of w.maps[map].items) expect(canPlace(w.maps[map], it.defId, it.x, it.y, it.uid)).toBeNull();
  });
});

describe('decorating rules', () => {
  const w = newWorld();
  it('rejects floor furniture on the wall rows and wall things on the floor', () => {
    expect(canPlace(w.maps.room, 'armchair', 6, 0)).toBe('wrong-area');
    expect(canPlace(w.maps.room, 'picture', 6, 4)).toBe('wrong-area');
    expect(canPlace(w.maps.room, 'picture', 9, 1)).toBeNull();
  });
  it('rejects overlaps on the same layer but lets furniture stand on a rug', () => {
    expect(canPlace(w.maps.room, 'armchair', 1, 2)).toBe('overlap'); // the bed is there
    expect(canPlace(w.maps.room, 'armchair', 5, 4)).toBeNull(); // on the rug
  });
  it('keeps doorways clear', () => {
    expect(canPlace(w.maps.room, 'potted-plant', 6, 7)).toBe('doorway');
    expect(canPlace(w.maps.farm, 'well', 4, 6)).toBe('doorway');
  });
  it('never lets you build on the farmhouse or outside the map', () => {
    expect(canPlace(w.maps.farm, 'well', 3, 2)).toBe('blocked');
    expect(canPlace(w.maps.room, 'armchair', 11, 5)).toBe('out-of-bounds');
  });
  it('refuses placements that would wall off the bed or a door', () => {
    // A row of solid things across the room would cut the bed off from the door.
    let room = w.maps.room;
    const wallOff = [0, 2, 4, 6, 8, 10].map((x, i) => ({ uid: 900 + i, defId: 'armchair', x, y: 5 }));
    room = { ...room, items: [...room.items.filter((i) => i.defId !== 'rug'), ...wallOff.slice(0, 5), { uid: 990, defId: 'potted-plant', x: 11, y: 5 }] };
    expect(canPlace(room, 'potted-plant', 10, 5)).toBe('blocks-path');
  });
  it('rejects things in the wrong place', () => {
    expect(canPlace(w.maps.room, 'barn', 3, 3)).toBe('wrong-map');
  });
});

describe('moving, storing and placing', () => {
  it('moves furniture and keeps the move only when valid', () => {
    const w = newWorld();
    const lamp = uidOf(w, 'room', 'lamp-table');
    const moved = ok(moveItem(w, 'room', lamp, 9, 3));
    expect(moved.maps.room.items.find((i) => i.uid === lamp)).toMatchObject({ x: 9, y: 3 });
    expect(w.maps.room.items.find((i) => i.uid === lamp)).toMatchObject({ x: 4, y: 2 }); // original untouched
    expect(moveItem(w, 'room', lamp, 1, 2)).toEqual({ ok: false, error: 'overlap' });
  });
  it('stores furniture in the bag and places it back', () => {
    const w = newWorld();
    const lamp = uidOf(w, 'room', 'lamp-table');
    const stored = ok(storeItem(w, 'room', lamp));
    expect(stored.inventory['furniture:lamp-table']).toBe(1);
    const back = ok(placeFromBag(stored, 'room', 'lamp-table', 9, 6));
    expect(back.inventory['furniture:lamp-table']).toBeUndefined();
    expect(back.maps.room.items.some((i) => i.defId === 'lamp-table' && i.x === 9)).toBe(true);
  });
  it('won’t store the bed, the mirror, the bin or the board', () => {
    const w = newWorld();
    expect(storeItem(w, 'room', uidOf(w, 'room', 'bed'))).toEqual({ ok: false, error: 'essential' });
    expect(storeItem(w, 'farm', uidOf(w, 'farm', 'notice-board'))).toEqual({ ok: false, error: 'essential' });
  });
  it('lets you rearrange the farm, but not move a plot with a crop in it', () => {
    const w = newWorld();
    expect(moveItem(w, 'farm', plotUid(w, 0), 3, 12)).toEqual({ ok: false, error: 'plot-in-use' });
    const empty = plotUid(w, 10);
    expect(ok(moveItem(w, 'farm', empty, 3, 12)).maps.farm.items.find((i) => i.uid === empty)).toMatchObject({ x: 3, y: 12 });
    expect(ok(moveItem(w, 'farm', uidOf(w, 'farm', 'notice-board'), 12, 6)).maps.farm.items.some((i) => i.defId === 'notice-board' && i.x === 12)).toBe(true);
  });
});

describe('farming and the day cycle', () => {
  it('watered crops grow overnight; dry ones don’t', () => {
    let w = unlocked();
    const carrot = plotUid(w, 0); // stage 1
    const potato = plotUid(w, 1); // stage 2, not watered
    w = ok(water(w, carrot));
    expect(water(w, carrot)).toEqual({ ok: false, error: 'already-watered' });
    w = sleep(w);
    const get = (uid: number) => w.maps.farm.items.find((i) => i.uid === uid)!.plot!;
    expect(get(carrot).stage).toBe(2);
    expect(get(potato).stage).toBe(2);
    expect(get(carrot).watered).toBe(false);
    expect(w.summary).toMatchObject({ day: 1, grew: 1 });
    expect(w.day).toBe(2);
  });
  it('cabbage needs two watered days per stage', () => {
    let w = withWords(30);
    const uid = plotUid(w, 5);
    w = ok(plant(w, uid, 'cabbage'));
    w = sleep(ok(water(w, uid)));
    expect(w.maps.farm.items.find((i) => i.uid === uid)!.plot!.stage).toBe(0);
    w = sleep(ok(water(w, uid)));
    expect(w.maps.farm.items.find((i) => i.uid === uid)!.plot!.stage).toBe(1);
  });
  it('harvest → ship → sold overnight, shown in the summary', () => {
    let w = withWords(20); // the coop is open from 20 words
    const coins = w.coins;
    w = ok(harvest(w, plotUid(w, 2))); // ripe strawberry
    w = ok(collectEggs(w));
    w = ok(ship(w, 'crop:strawberry', 1));
    w = ok(ship(w, 'egg', 2));
    w = sleep(w);
    expect(w.summary!.sold).toEqual([{ item: 'crop:strawberry', qty: 1, coins: 60 }, { item: 'egg', qty: 2, coins: 30 }]);
    expect(w.coins).toBe(coins + 90);
    expect(w.shipping).toEqual({});
  });
  it('planting needs seeds; harvesting needs a ripe crop', () => {
    const w = newWorld();
    expect(plant(w, plotUid(w, 3), 'strawberry')).toEqual({ ok: false, error: 'no-seed' });
    expect(harvest(w, plotUid(w, 0))).toEqual({ ok: false, error: 'not-ripe' });
  });
});

describe('word book and the watering unlock', () => {
  it('watering is locked until the word book has enough words', () => {
    const w = newWorld();
    expect(wateringUnlocked(w)).toBe(false);
    expect(water(w, plotUid(w, 0))).toEqual({ ok: false, error: 'watering-locked' });
    expect(w.quests.some((q) => q.counter === 'words')).toBe(true);
    expect(w.quests.some((q) => q.counter === 'watered')).toBe(false);
    const u = learnWords(w, WORDS);
    expect(wateringUnlocked(u)).toBe(true);
    expect(water(u, plotUid(u, 0)).ok).toBe(true);
    expect(u.quests.some((q) => q.counter === 'watered')).toBe(true);
  });
  it('before the unlock, rain waters the farm overnight', () => {
    const w = sleep(newWorld());
    expect(w.summary!.rained).toBe(true);
    expect(w.summary!.grew).toBe(2); // the carrot and the potato; the strawberry was already ripe
  });
  it('after the unlock, only watered crops grow', () => {
    const w = sleep(unlocked());
    expect(w.summary!.rained).toBe(false);
    expect(w.summary!.grew).toBe(0);
  });
  it('the word book has no duplicates', () => {
    expect(learnWords(learnWords(newWorld(), ['a', 'b']), ['b', 'c']).dictionary).toEqual(['a', 'b', 'c']);
  });
});

describe('notice board quests', () => {
  it('tracks progress and pays out once', () => {
    let w = withWords(20);
    const waterQ = w.quests.find((q) => q.counter === 'watered')!;
    expect(questProgress(w, waterQ)).toBe(0);
    expect(claimQuest(w, waterQ.id).ok).toBe(false);
    const eggs = w.quests.find((q) => q.counter === 'eggs')!;
    w = ok(collectEggs(w));
    const before = w.coins;
    w = ok(claimQuest(w, eggs.id));
    expect(w.coins).toBe(before + eggs.reward);
    expect(claimQuest(w, eggs.id).ok).toBe(false);
  });
  it('new quests every morning', () => {
    const w = sleep(newWorld());
    expect(w.quests.every((q) => q.id.startsWith('d2-'))).toBe(true);
  });
});

describe('pathfinding', () => {
  it('walks around furniture from the door to the bed', () => {
    const w = newWorld();
    const blocked = walkBlocker(w.maps.room, ROOM);
    const path = findPath(ROOM.spawn, { x: 2, y: 4 }, ROOM.w, ROOM.h, blocked)!;
    expect(path.at(-1)).toEqual({ x: 2, y: 4 });
    expect(path.every((t) => !blocked(t.x, t.y))).toBe(true);
  });
  it('finds the farm gate', () => {
    const w = newWorld();
    const path = findPath(FARM.spawn, { x: 27, y: 7 }, FARM.w, FARM.h, walkBlocker(w.maps.farm, FARM));
    expect(path).not.toBeNull();
  });
});

describe('the farm unlock ladder', () => {
  it('starts small and grows with the word book', () => {
    const w = newWorld();
    expect(plotLimit(w)).toBe(5);
    expect(plotLocked(w, plotUid(w, 4))).toBe(false);
    expect(plotLocked(w, plotUid(w, 5))).toBe(true);
    expect(plant(w, plotUid(w, 7), 'carrot')).toEqual({ ok: false, error: 'locked' });
    expect(isUnlocked(w, 'coop')).toBe(false);
    expect(collectEggs(w)).toEqual({ ok: false, error: 'locked' });
    expect(nextUnlock(w)?.id).toBe('water');
  });
  it('gives each unlock’s seed packet once', () => {
    const a = withWords(10);
    expect(a.inventory['seed:potato']).toBe(3);
    expect(plotLimit(a)).toBe(10);
    const b = learnWords(a, ['w0', 'w1']); // no new words, no new gifts
    expect(b.inventory['seed:potato']).toBe(3);
    const c = withWords(45);
    expect(c.inventory['seed:cabbage']).toBe(2);
    expect(c.inventory['seed:strawberry']).toBe(2);
    expect(plotLimit(c)).toBe(15);
    expect(nextUnlock(c)).toBeNull();
  });
});

describe('lesson progress', () => {
  it('first clear pays 60, replays 15, plus combo coins', () => {
    const w = newWorld();
    const first = clearLesson(w, 'L03', 2);
    expect(first.coins).toBe(62);
    expect(first.firstClear).toBe(true);
    const again = clearLesson(first.world, 'L03');
    expect(again.coins).toBe(15);
    expect(again.world.progress.L03).toEqual({ clears: 2 });
  });
});

describe('notice board news', () => {
  it('shows “!” until read, and again when something new appears', () => {
    let w = newWorld();
    expect(boardHasNews(w)).toBe(true);
    w = markBoardSeen(w);
    expect(boardHasNews(w)).toBe(false);
    expect(boardHasNews(sleep(w))).toBe(true); // new day
    expect(boardHasNews(learnWords(w, WORDS))).toBe(true); // unlock changed the quests
  });
});
