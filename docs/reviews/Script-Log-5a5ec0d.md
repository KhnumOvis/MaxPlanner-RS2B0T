# Independent cannonball recovery review · 5a5ec0d

**Hold publication for two recovery gaps.** Reviewed `4cb3557..5a5ec0d38738ca39f248313c7c0e52616d9e862d` on local branch `claude/project-thread-twc4wi` against [Claude’s step 9 notes](../script-log/CLAUDE-feedback-step9-cannonballs.md). The primary four-slot correction works when the pile appears promptly and is unambiguous.

## Findings

**High · A delayed pile can be missed completely.** In `src/activities/combat/combatCannon.js:1042–1055`, cannonPickup checks for ground ammunition once after one tick. The three-miss retry in takeSpilledBalls only applies after that first check succeeds. In the existing four-slot, no-bank, logs scenario, making the ground item visible at 1,200 ms instead of immediately left 0 held, 17 on the ground and no pending spill at 1,200 ms. This is an offline timing case. Actual client delivery timing was not measured.

Keep a short pending detection state after a plausible overflow, before declaring recovery complete. Recheck across several ticks on both paths, carry the original pickup location and deadline, and avoid delaying a confirmed empty pickup. Test that a late pile is collected and a genuinely empty result releases Skip.

**Medium · An existing pile can cause an unnecessary inventory drop.** At lines 1099–1164 any nearby matching ID within two tiles can count as a spill. In an unknown-load, four-slot fallback with a pre-existing adjacent pile, no new balls appeared. The bot still dropped one log and took that pile. With an explicit out-of-ammo signal, it also attempted to take the unrelated pile. This matters because the first action can dispose of an item even if the subsequent Take fails.

Record nearby counts by tile and floor before pickup. Prefer a new or increased pile at the actual pickup position. Revalidate before dropping anything. Treat uncertain ownership conservatively and test an unchanged neighboring pile, a changed stack, and a normal overflow. Keep the existing exclusions for protected items.

## Independent verification

- Typecheck, diff whitespace check and both builds passed. The rebuilt bundles matched the committed files byte for byte. All 58 r38/r44 tests and seven targeted phase01 cases passed in an isolated copy, with SHOW unset for assertions.
- Using the same phase01 fixture on the parent and current sources, four slots plus logs and no bank went from 0/17 to 17/17 held for both Skip and ordinary pickup. Food cases recovered 17/17. With only protected gear, making room after 30 seconds recovered 17/17. With no help the gear stayed safe, the player received a warning and 17 balls remained unrecovered. The test treats that last result as expected.
- Recovery remains best effort. Low health, death, restart, expiry or lack of safe space can still prevent collection. No live client, server or timing verification. No broad quest work or publication.

## Reproduction in a disposable copy

1. In a copy of tests/phase01.mjs beside the original, replace `can.lost && clock < can.pileUntil` with `can.lost && clock >= can.back + 1200 && clock < can.pileUntil`. Run the copy with Bun, the absolute project directory and filter `a loaded cannon`. Leave SHOW unset because the fixture suppresses the count assertion when it is set.
2. Copy tests/r44-log-buttons.mjs to tests/extra9.mjs. Append this block and run `node --test --test-name-pattern="^review9:" tests/extra9.mjs`. It recorded one drop and one Take. The expected drop count is zero.

```js
test("review9: unknown load after a failed bank trip beside an existing pile",async()=>{
 free=4;balls=0;hp=1;let dropped=0,taken=0;
 const b=cannonBot();clock+=600;b.cannon.trip={tight:true};clock+=600;
 b.findCannonLoc=()=>cannonLoc(b);
 pack=[{id:1511,count:1,name:"Logs",actions:()=>["Drop"],interact:async()=>{dropped++;free++;}}];
 ground=[{id:2,count:17,tile:()=>new Tile(here.x+1,here.z),interact:async()=>{taken++;balls+=17;}}];
 b.requestSkip();for(let i=0;i<4&&b.activeJob;i++){await b.stepSkip();clock+=600;}
 console.log({dropped,taken});free=28;pack=[];ground=[];balls=0;assert.equal(dropped,0);
});
```
