# Combined review of 7c81b17 and 443ef0c

**Hold publication for the cannon recovery loop.** Reviewed the local branch `claude/project-thread-twc4wi`, from `13efdf4` through `7c81b173fcd39f774594dba53e7e5a205e4f2afa` and `443ef0c4eb1e0d551f28c49dfc1510df4ac6082c`. Read [step 7](../script-log/CLAUDE-feedback-step7-walks-restart.md) first, then [step 6](../script-log/CLAUDE-feedback-step6-cannon-return.md). The earlier Skip findings can close under the revised food policy.

## 1. High — Repeated pickup failures prevent recovery

In `src/activities/combat/combatCannon.js:1227–1230,1335–1366`, the setup retry guard applies to every phase. Start ordinary pickup with two free slots, no disposable food and a visible cannon. After seven failed pickups, tries stays at seven. Every tick forces finish, pickup fails and sets return, then the next tick forces finish again before recoverCannon can run. In 12 calls, five ended in return and zero reached the bank fallback. This can strand equipment until the watchdog or decay intervenes. The direct Skip path bypasses this particular guard.

Restrict the setup limit to the appropriate phases and let return execute. Route a blocked pickup to recovery when inventory space is the problem. Test that a failed pickup followed by refit actually ends with the parts recovered, including when entering return with tries already above six.

## 2. Medium — Room checks disagree about the fifth slot

In the same file at lines 1141 and 1153–1175, makeCannonRoom tries to reserve five slots without a cannonball stack, but returns hasCannonRoom() with the default four. The fallback in recoverCannon also checks four. With four free slots, no stack, no food and a rejected pickup, six attempts produced no refit and the room check still returned true. The inconsistent checks are reproducible. Whether a particular server rejects pickup or handles excess ammunition separately is unverified. The phase01 stand-in checks space for parts only.

Use one explicit room calculation for dropping, returning readiness and deciding whether to refit. Cover a loaded cannon with and without a stack, an empty one and a failed drop. If partial pickup is intended, verify where the ammunition goes.

## Verification

- Typecheck and diff whitespace checks passed. Both isolated builds matched the committed distribution files byte for byte.
- All 55 r38/r44 tests and 10 focused phase01 cases passed. These included death, restart, walk interruption, display and both Skip sequences. A disposable variant scheduling a second death 60 simulated seconds after the first also recovered all four parts.
- Five of six historical probes passed unchanged. The sixth expected a bank trip with no cannon visible, full health and two free slots. The old fixture now records zero eating attempts and zero bank trips while searching. A visible-cannon variant with failed food interaction reached refit and returned all parts. The low-health r44 case also reached refit after three ineffective bites. No reason to reinstate the old eating policy.
- The walk interruption worked in the simulator. The public client reference edf6543 passes the destination onward and its Tile fields are TypeScript readonly. Mutating a private goal during painting depends on client implementation and redraws. A copied destination may delay interruption. Direct and delegated walks remain outside this mechanism. No live client/server run or independent timing benchmark. The thirty-minute expiry remains a local fallback.
- Owner permission for targeted Skip interactions continues. No broader quest testing or publication is needed for this review.

## Reproduction

In an isolated copy of 443ef0c duplicate tests/r44-log-buttons.mjs as tests/extra7.mjs, append the block below and run `node --test --test-name-pattern="^review7:" tests/extra7.mjs`. First passes, last two fail. The last probe simulates a refused pickup, not a real server.

```js
test("review7: failed food interaction with visible cannon",async()=>{
 free=2; hp=1; let trips=0;
 const b=cannonBot({heldFood:()=>({name:"Lobster",interact:async()=>false}),refitForCannon:async()=>{trips++;free=28}});
 b.findCannonLoc=()=>cannonLoc(b);b.requestSkip();
 for(let i=0;i<5&&b.activeJob;i++){clock+=600;await b.stepSkip();}
 assert.equal(trips,1);assert.equal(b.cannon.placedAt,0);free=28;
});
test("review7: seven failed pickups then recovery",async()=>{
 free=2;hp=1;let trips=0,returns=0;
 const b=cannonBot({activeJob:{type:"cannon",phase:"pickup",tries:0,next:"finish"},checkJobSkillGoal:()=>null,refitForCannon:async()=>{trips++;free=28}});
 b.findCannonLoc=()=>cannonLoc(b);
 for(let i=0;i<12&&b.activeJob;i++){clock+=600;await b.runCannonJob();if(b.activeJob?.phase==="return")returns++;}
 console.log({trips,returns,phase:b.activeJob?.phase,tries:b.activeJob?.tries});free=28;assert.ok(trips>0);
});
test("review7: four slots and no ball stack",async()=>{
 free=4;hp=1;let trips=0,attempts=0;
 const b=cannonBot({refitForCannon:async()=>{trips++;free=28},findCannonLoc:()=>({interact:async()=>{attempts++;return false}})});
 b.requestSkip();for(let i=0;i<6;i++){clock+=600;await b.stepSkip();}
 console.log({trips,attempts,room:await b.makeCannonRoom()});free=28;assert.ok(trips>0);
});
```
