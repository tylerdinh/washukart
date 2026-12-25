# Kart soccer, for Mudd Ball

Research done 2026-12-24 for Mudd Ball, the kart-soccer mode on Mudd Field. Eight topics were each traced to the source that owns the claim where one could be reached. Rocket League is the best-documented game of the kind, so its numbers come up throughout as a yardstick for pace and scale. Mudd Ball is its own game: its pitch, pads, ball, bears, scoring, name and look are original, and nothing here should be traced from another game's arena, art or sound.

**How far to trust it.** The developer publishes few of its numbers. Most physics constants come from community reverse engineering (RocketSim, Samuel Mish's notes, the RLBot wiki). rocketleague.com and Epic's help pages refused automated reading, so claims from them come from search extracts or mirrors and are marked. Each part ends with what couldn't be confirmed.

## What Mudd Ball took from it

| Finding | In the game |
|---|---|
| Crossing the pitch takes about 4.5 s flat out | 132 m long, 30 m/s boosting |
| Physics alone feels weak; games of this kind add a scripted kick on every hit, flattened toward the horizon | `PUNCH` in `src/mudd-match.js`, tuned for our own ball and karts |
| Gas alone tops out well below boosting, which makes boost worth fetching | 20 m/s on gas, 30 m/s boosting; a tank lasts 3 s |
| Fixed small steps keep hits consistent | 120 steps a second, whatever the frame rate |
| Whole ball over the line; play goes on after 0:00 until the ball lands; level goes to next goal wins | The same, with an 8 s limit after 0:00 |
| `Math.sin`, `exp` and `hypot` round differently from browser to browser | The match uses only plain arithmetic and `Math.sqrt` |
| A server should run the match, with players' browsers predicting ahead and rewinding to correct | `Match.state` is plain data; inputs are small and rounded to a byte a stick; CPUs only press buttons |
| Two buttons and a stick suit a phone, if the game does the rest | Jump and Boost, with gas, levelling out and aiming flips done for the player when Driving Assist is on |
| A side settles whose ball it is and sticks to it, with one player last back | `Forecast.share` in `src/mudd-cpu.js` |
| Difficulty should be judgment, not a faster kart | Every CPU drives the same kart; levels differ in reactions, aim, dithering and flips |
| Holding back when a rival will be first to the ball | Tried and dropped: over 97 matches, CPUs that never held back won 50 to 32 |
| Physics libraries cost 61 to 1,196 KB and are more than this needs | A small solver of our own |

## Online play, later

The plan the research points to: one Cloudflare Durable Object per room code running `src/mudd-match.js`, with WebSockets, and GitHub Pages still serving the game. Prototype a steady 60 Hz loop there first; that is the one part nobody has confirmed. A player's seat then takes its input from the network in place of a `Cpu`.

## Parts

1. The ball and hitting it
2. Driving and boost
3. Jumps, flips and flight
4. Rules, scoring and modes
5. Camera, HUD and touch controls
6. CPU players
7. Netcode and backend
8. Arena shape and collision

---

## 1. The ball and hitting it

Reference notes for an original kart-soccer mode. The numbers describe how the best-documented game in the genre behaves. Use them to understand the shape of the model, then tune our own ball, kart and arena; section 9 suggests how.

**Units.** 1 uu = 1 cm ([RLBot wiki][b-wiki]). RocketSim's internal Bullet unit is 50 uu ([BulletLink.h][b-link]). z is up in every formula.

**Confidence labels**
- **[P]** stated by the developer (Psyonix).
- **[S]** read directly in reverse-engineered source or in the author's own measurements. This is the best evidence available, but it isn't official.
- **[C]** calculated here from [S] values.
- **[J]** design judgement, not a sourced fact.

RocketSim was read at commit `c2baacb`. Its README says it is not a perfect replica ([README][b-readme]).

### 1.1 Ball constants

| Quantity | Unreal units | Metric | Source |
|---|---|---|---|
| Radius | 91.25 uu | 0.9125 m | [S] [RLConst.h][b-const], [wiki][b-wiki] |
| Resting centre height | 93.15 uu | 0.9315 m | [S] same; the extra is the collision margin |
| Mass | 30, against a car's 180 (1:6) | ratio only | [S] [RLConst.h][b-const] |
| Inertia | 0.4 m R^2 (solid sphere) | same | [S] [RLUtilities ball.cc][b-rlu] |
| Gravity | 650 uu/s^2 | 6.5 m/s^2 | [S] [RLConst.h][b-const], [wiki][b-wiki] |
| Drag | 3% of speed lost per second | same | [S] [RLConst.h][b-const], [btRigidBody.cpp][b-rb] |
| Max speed | 6000 uu/s | 60 m/s | [S] [RLConst.h][b-const], [wiki][b-wiki] |
| Max spin | 6 rad/s | same | [S] same |
| Car max speed, for scale | 2300 uu/s | 23 m/s | [S] [RLConst.h][b-const] |

- **Drag formula [S]:** each step multiplies velocity by `(1 - 0.03)^dt`. That equals `dv/dt = -0.03046 v` [C], which agrees with the wiki's measured 0.03056. Speed halves in about 23 s [C], so drag barely shows within one play.
- **Spin has no drag** of its own: only linear damping is set ([Ball.cpp][b-ball]) [S].
- **No Magnus effect:** neither model has a term that curves the ball from spin in flight ([Ball.cpp][b-ball], [RLUtilities][b-rlu]) [S].
- **Spin cap matters:** 6 rad/s x 0.9125 m = 5.5 m/s (547.5 uu/s) [C]. Above that speed the ball cannot roll without slipping.

### 1.2 Bounce off floor and walls

`n` = unit surface normal, `v` = velocity, `w` = spin, `R` = radius, `m` = mass.

**Normal part [S]** ([Mish, part 1][b-m1]):
- `vn = (v . n) n`, applied only when moving into the surface.
- `dv_normal = -(1 + e) vn`, with `e = 0.6`.
- A drop therefore rebounds to 0.6^2 = 36% of its height [C].

**Tangential part [S]** ([Mish, part 1][b-m1]):
- Slip at the contact point: `s = (v - vn) + R (n x w)`.
- `dv_tangent = -min(1, 2 |vn| / |s|) * 0.285 * s`
- `dw = 0.0003 R (dv_tangent x n)`, with R in uu. Unit-free form: `dw = (2.5 / R) (dv_tangent x n)` [C].

**What the constants mean [C].** 0.285 is 2/7, the share of slip a solid sphere must lose to reach pure rolling. So the rule is: grip fully if possible, otherwise slide with a friction limit. RocketSim reaches the same limit another way:

| Model | Friction limit on tangential dv |
|---|---|
| Mish | 2 x 0.285 x \|vn\| = 0.57 \|vn\| |
| RocketSim | 0.35 x (1 + 0.6) x \|vn\| = 0.56 \|vn\| |

**Material mixing [S]:** ball 0.35 friction and 0.6 restitution; arena 0.6 and 0.3 ([RLConst.h][b-const]). Against static objects RocketSim takes the lower friction and the higher restitution ([btManifoldResult.cpp][b-mani]), giving 0.35 and 0.6. Floor and walls share these values.

**Several surfaces at once [S].** RocketSim averages the normals of all ball-world contacts and solves one contact ([solver][b-solver]). This avoids double bounces at seams.

**Accuracy [S].** Mish's 10 s test ended about 10 uu (0.1 m) off in x and 1.5 uu in y ([part 1][b-m1]).

### 1.3 Resting and rolling

- **Small bounces stop [S]:** Bullet drops restitution below 0.2 internal units/s of approach speed ([btContactSolverInfo.h][b-info]). That is 10 uu/s, or 0.1 m/s [C].
- **No rolling friction [S]:** it is set to 0 on the arena ([Arena.cpp][b-arena]). A rolling ball slows only through the 3% drag, so it runs a long way.
- **Sleep [S]:** RocketSim sleeps the ball only at exactly zero velocity and spin ([Arena.cpp][b-arena]).
- **Unconfirmed:** Mish suspects the game zeroes vertical speed while rolling, but does not prove it ([part 1][b-m1]).

### 1.4 Detecting contact: sphere against a box

- The car is one oriented box; the visible model is ignored ([Mish, part 3][b-m3]) [S].
- Method: move the ball centre into box space, clamp each axis to the half-size, and transform back. That is the closest point. Contact exists when its distance to the ball centre is below the radius [S].
- The contact normal runs from the closest point to the ball centre [S].
- If the ball centre is inside the box, Bullet pushes out through the nearest face ([btSphereBoxCollisionAlgorithm.cpp][b-sbox]) [S].
- Example hitbox: 120.5 x 86.7 x 38.7 uu (1.21 x 0.87 x 0.39 m), centred 13.9 uu forward of and 20.8 uu above the car origin ([CarConfig.cpp][b-carcfg]) [S].
- RocketSim's author says commonly published sizes are slightly too large ([CarConfig.cpp][b-carcfg]) [S].

### 1.5 The hit is two impulses added together

#### 5a. Physical impulse (acts on car and ball)

- Restitution 0, friction 2.0 ([RLConst.h][b-const]) [S]. The bounce is dead and the grip is strong.
- Find the impulse that makes both surfaces share one velocity at the contact point, then limit the sideways part to `2.0 x` the normal part ([Mish, part 3][b-m3]) [S].
- The full version uses both inertia tensors and a 3x3 solve ([RLUtilities][b-rlu]) [S].
- Centred head-on case, ball at rest: the ball gets 180/210 = 86% of the closing speed and the car keeps 86% of its own [C].

#### 5b. Scripted impulse (acts on the ball only)

From [Ball.cpp][b-ball] and [Mish, part 3][b-m3] [S]:

1. `d = ballPos - carPos`, using the **car origin**, not the contact point.
2. Multiply `d.z` by 0.35 and normalise. This flattens the hit.
3. Remove 35% of the part of `d` along the car's forward axis, then normalise. This exaggerates sideways aim.
4. `speed = min(|vBall - vCar|, 4600 uu/s)` (46 m/s).
5. `dv = d * speed * k(speed)`

| Relative speed | k | Scripted dv [C] | Centred head-on total [C] |
|---|---|---|---|
| 500 uu/s (5 m/s) | 0.65 | 325 uu/s (3.3 m/s) | 754 uu/s (7.5 m/s) |
| 1400 uu/s (14 m/s) | 0.60 | 840 uu/s (8.4 m/s) | 2040 uu/s (20.4 m/s) |
| 2300 uu/s (23 m/s) | 0.55 | 1265 uu/s (12.7 m/s) | 3236 uu/s (32.4 m/s) |
| 4600 uu/s (46 m/s) | 0.30 | 1380 uu/s (13.8 m/s) | not calculated |

`k` is constant from 0 to 500 uu/s, then linear between the listed breakpoints 500, 2300 and 4600. The 1400 row is interpolated.

Details that affect a build [S] ([Ball.cpp][b-ball]):
- **It cannot fire on consecutive ticks.** In sustained contact it can fire every second tick, scaled by the small relative speed.
- **It is added after the solver,** at the end of the tick. The speed and spin caps are applied after that.
- **It adds no spin** and gives the car no recoil, so momentum is not conserved (also noted in [part 3][b-m3]).
- **It does not check for approach.** It uses the size of the relative velocity, not its direction.

**Effect on direction [C]**, for the example box flat on the ground and a resting ball dead ahead:
- Plain contact normal: 23 degrees up. Scripted direction: 15 degrees up.
- Ball centre 40 uu (0.4 m) to one side: car-to-ball angle 14 degrees, scripted angle 21 degrees.

**Accuracy [S].** Mish reports 0.1% to 3% error for dribbles, wall shots, aerials and dodge shots. The model does not cover wheel hits or pinches ([part 3][b-m3]).

### 1.6 Tick rate and order

- **[P]** Fixed 120 Hz, with discrete collision detection ([GDC talk][b-gdc], about 4:50 to 5:40).
- **[P]** Why 120 Hz: with bigger steps the car sinks further into the ball before contact is noticed. The normal changes, so near-identical hits fly differently (about 5:43 to 7:45).
- **[P]** Cone calls the higher rate the easy fix. Given another chance he would first try accounting for penetration depth (about 47:40 to 48:12).
- **[P]** A ball touching two meshes at once could be solved in varying order and give different results. They fixed the order (about 58:45 to 60:00).
- **[C]** Travel per tick at the ball's top speed: 0.5 m at 120 Hz, 1.0 m at 60 Hz, which is more than the radius.

Order of one tick in RocketSim [S] ([Arena.cpp][b-arena], [btDiscreteDynamicsWorld.cpp][b-world]):
1. Car controls and forces.
2. Find contacts at current positions. Car-ball contacts compute and store the scripted impulse here, from velocities before the solve.
3. Solve contacts and friction.
4. Move bodies.
5. Finish cars.
6. Add the stored scripted impulse to the ball, then cap speed and spin.
7. Check for a goal.

### 1.7 Ball prediction

- RLBot gives bots 6 s of future ball states at 60 per second, 360 in all. It covers bounces and curved walls, is described as inexact, and should be refreshed often ([wiki][b-pred]) [S].
- RocketSim runs a second arena with no cars and stores one state per tick ([BallPredTracker.cpp][b-predsrc]) [S].
- It reuses the stored path while the real ball still matches it, dropping old states and adding new ones. It recomputes everything only after a mismatch, such as a touch [S].
- Match tolerances: 0.8 uu position, 0.4 uu/s velocity, 0.02 rad/s spin ([Ball.h][b-ballh]) [S].
- For triangle-mesh arenas Mish needed a bounding volume tree: 1000 queries fell from about 1 s to about 0.5 ms ([part 2][b-m2]) [S].

### 1.8 What matters for feel

- **[P]** The stated goals were responsive vehicles and consistent, controllable physics, not realism ([GDC talk][b-gdc], about 2:45 to 3:15).
- **[P]** Cone confirms they adjust the hit direction with custom forces and refers to a colleague's talk for details (about 7:01 to 7:26). **I did not find that talk**, so there is no developer source here for the formula itself.
- **[S]** Mish's reading is that the extra impulse makes hits more predictable and more fun ([part 3][b-m3]). That is an outside view.
- **[S]** Small orientation changes still matter: in one test a few degrees made the strongest hit 40% faster than the weakest ([part 3][b-m3]).

Ranked by likely effect on feel [J]:
1. Scripted hit: power, flattening and sideways aim.
2. Low gravity with 0.6 restitution, which gives players time to read the ball.
3. A dead physical contact (restitution 0), which makes carrying the ball possible.
4. Consistent contact normals from small steps or a swept test.
5. Grip and spin on bounces.
6. Drag and the exact spin cap.

### 1.9 Suggestions for our mode [J]

**Safe to simplify**
- **Arena:** use planes plus quarter-cylinder ramps, solved with formulas. No mesh or tree needed.
- **Bounce:** use section 2 directly. It needs no solver.
- **Physical hit:** use a scalar effective mass along the normal, plus a capped sideways impulse. Skip the 3x3 solve. The loss is some accuracy on off-centre hits.
- **Kart recoil:** apply a reduced share to the kart's speed and skip most of its spin. This protects steering.
- **Kart shape:** one box. Round its corners by a few centimetres to soften edge hits.
- **Ball rotation:** track spin for bounces and visuals only. Leave out curve in flight.

**Do not simplify**
- Fixed steps, independent of frame rate: 120 Hz, or 60 Hz with a swept sphere test for the ball.
- One fixed collision order: walls, then karts in a stable order, then caps.
- Position correction after contact, so the ball does not stay inside a kart or get squeezed through the floor.
- One shared `stepBall` function for play and prediction, so CPU players see the same physics.

**Differences worth making**
- Fire the scripted hit only when kart and ball are closing, with a short per-kart cooldown of about 0.1 s. Playtest carrying the ball, since this changes it.
- Compute the hit direction at the swept moment of contact. This follows Cone's own hindsight.
- Treat every constant as our own tuning value, set by outcomes: how far a full-speed hit should travel in our arena, how high it should rise, and how long it should hang.

**Scaling method.** Choose ball radius relative to kart width, then hang time, then hit distance. If lengths scale by `L` and timing should feel the same, scale speeds and gravity by `L` too. Restitution, friction, mass ratio and `k` have no units, so they carry over; the speed breakpoints for `k` scale by `L`.

**Useful tests**
- Drop test: rebound is `e^2` of the drop height.
- A sliding ball settles into rolling and never gains energy.
- Same hit from slightly different start distances: launch angle stays within a small tolerance.
- Prediction matches live play exactly when nobody touches the ball.
- A full-speed ball never leaves the arena at seams or corners.

### 1.10 Gaps

- No official source for the ball constants, the `k` curve, or the 0.35 factors. All come from community reverse engineering.
- The colleague's design talk mentioned by Cone was not found.
- GDC times are approximate and come from automatic captions.
- The calculated launch angles and totals are for idealised cases and were not checked in a simulator.

[b-wiki]: https://wiki.rlbot.org/v4/botmaking/useful-game-values/
[b-pred]: https://wiki.rlbot.org/v4/botmaking/ball-path-prediction/
[b-readme]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/README.md
[b-const]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/RLConst.h
[b-link]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/BulletLink.h
[b-ball]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Ball/Ball.cpp
[b-ballh]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Ball/Ball.h
[b-arena]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Arena/Arena.cpp
[b-carcfg]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Car/CarConfig/CarConfig.cpp
[b-predsrc]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/BallPredTracker/BallPredTracker.cpp
[b-rb]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/libsrc/bullet3-3.24/BulletDynamics/Dynamics/btRigidBody.cpp
[b-world]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/libsrc/bullet3-3.24/BulletDynamics/Dynamics/btDiscreteDynamicsWorld.cpp
[b-mani]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/libsrc/bullet3-3.24/BulletCollision/CollisionDispatch/btManifoldResult.cpp
[b-sbox]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/libsrc/bullet3-3.24/BulletCollision/CollisionDispatch/btSphereBoxCollisionAlgorithm.cpp
[b-solver]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/libsrc/bullet3-3.24/BulletDynamics/ConstraintSolver/btSequentialImpulseConstraintSolver.cpp
[b-info]: https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/libsrc/bullet3-3.24/BulletDynamics/ConstraintSolver/btContactSolverInfo.h
[b-rlu]: https://github.com/samuelpmish/RLUtilities/blob/develop/src/simulation/ball.cc
[b-m1]: https://www.smish.dev/rocket_league/ball_simulation_1/
[b-m2]: https://www.smish.dev/rocket_league/ball_simulation_2/
[b-m3]: https://www.smish.dev/rocket_league/ball_simulation_3/
[b-gdc]: https://www.youtube.com/watch?v=ueEmiDM94IE

---

## 2. Driving and boost

Units: 1 uu = 1 cm (RLBot wiki [W]), so 100 uu = 1 m. Angles in radians unless noted. Purpose: reference numbers for an original kart-soccer mode, not a clone spec.

### Sources and how far to trust them

| Tag | URL | Status |
|---|---|---|
| [RS-C] | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/RLConst.h | Read in full. Reverse-engineered simulator, not Psyonix code; its README says it is close but not perfect |
| [RS-Car][d-RS-Car] | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Car/Car.cpp | Read in full |
| [RS-V] | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/btVehicleRL/btVehicleRL.cpp | Read in full (wheels, suspension, friction) |
| [RS-Pad] | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/BoostPad/BoostPad.cpp | Read in full |
| [RS-Grid] | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/BoostPad/BoostPadGrid/BoostPadGrid.cpp | Read in full |
| [RS-Cfg] | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Car/CarConfig/CarConfig.cpp | Read in full (hitboxes) |
| [RS-A] | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Arena/Arena.cpp | Read the car-to-car callback |
| [SM] | https://www.smish.dev/rocket_league/ground_control/ (redirect target of samuelpmish.github.io) | Read, including the table images. Measured in the real game |
| [RLU] | https://github.com/samuelpmish/RLUtilities/blob/develop/src/mechanics/drive.cc | Read; same numbers as [SM] in code |
| [W] | https://wiki.rlbot.org/v4/botmaking/useful-game-values/ | Read. Community measurements |
| [HD] | https://www.youtube.com/watch?v=xgfa-qZyInw (HalfwayDead, boost pad hitboxes) | Read the captions. In-game experiments |
| [GD] | https://www.gamedeveloper.com/design/game-design-deep-dive-rocket-jumping-in-i-rocket-league-i- | Psyonix founder on boost design. Developer source, read through a page summariser |
| [AJ] | https://dignitas.gg/articles/how-to-manage-your-boost-in-rocket-league-with-apparentlyjack | Pro player advice, secondary |
| [DG] | https://dignitas.gg/articles/boost-management-in-rocket-league | Coaching article, secondary |
| (calc) | none | My own arithmetic or simulation from the numbers above. Not a published figure |

**No official source publishes the physics numbers.** What follows is measured or reverse-engineered by the community; independent sources agree closely.

**Not read:**
- GDC 2018 talk by Psyonix's Jared Cone (https://www.youtube.com/watch?v=ueEmiDM94IE, https://www.gdcvault.com/play/1024972/): YouTube blocked caption download, no transcript found. Nothing below relies on it. Worth watching by hand.
- rocketleague.com and epicgames.com pages returned 403. Where cited, only the search-result excerpt was seen, and it is marked as such.
- HalfwayDead's "Car Hitboxes & Turning" (Ymv_ARs33rY), "Supersonic != Max speed" (mlWY6x8g5Ps) and "best turning cars" (4OBMq9faWzg): captions blocked.

### 2.1 Speeds

| Quantity | uu/s | m/s | km/h | Source |
|---|---|---|---|---|
| Top speed on throttle alone, forward or reverse | 1410 | 14.1 | 50.8 | [SM] [W] [RS-C] |
| Supersonic starts | 2200 | 22.0 | 79.2 | [W] [RS-C] |
| Supersonic may be kept down to | 2100 | 21.0 | 75.6 | [RS-C] |
| Hard cap on car speed, any direction | 2300 | 23.0 | 82.8 | [W] [RS-C] |
| Max spin rate | 5.5 rad/s | | 315 deg/s | [W] [RS-C] |

- Supersonic hysteresis: a car that is already supersonic keeps the state while at or above 2100, limited by a 1 s timer [RS-C].
- Caveat: RocketSim's comment and code differ. The comment says the 1 s counts time spent between 2100 and 2200. The code counts all time since going supersonic, so after 1 s the state drops as soon as speed is below 2200 [RS-Car][d-RS-Car]. I could not settle which matches the real game. The comment's version is the friendlier rule: "below the line for under 1 s keeps it".
- Supersonic gives no extra speed or grip in the simulator. It is a flag used by the demolition check, and presentation hangs off it [RS-Car][d-RS-Car] [RS-A].

### 2.2 Straight-line acceleration

Throttle acceleration, linear between points, multiplied by the analog throttle [SM] [RLU]; RocketSim gets the same curve from a torque factor of 1.0 / 0.1 / 0 [RS-C]:

| Speed uu/s (m/s) | Accel uu/s2 (m/s2) |
|---|---|
| 0 (0) | 1600 (16.0) |
| 1400 (14.0) | 160 (1.6) |
| 1410 (14.1) and above | 0 |

So for v < 1400: a = 1600 - 1.0286 v.

| Other | uu/s2 | m/s2 | Source |
|---|---|---|---|
| Boost, on ground (added on top of throttle) | 991.67 | 9.92 | [SM] [W] [RS-C] |
| Boost, in air | 1058.33 | 10.58 | [W] [RS-C] |
| Throttle in air | 66.67 | 0.67 | [W] [RS-C] |
| Brake (input opposite to motion; any amount brakes fully) | 3500 | 35.0 | [SM] [W] [RS-Car][d-RS-Car] |
| Coast (input under about 0.01) | 525 | 5.25 | [SM] [W] |
| Gravity | 650 | 6.5 | [W] [RS-C] |

Behaviour that matters:
- Holding boost forces throttle to 1 [SM] [RS-Car][d-RS-Car].
- **With throttle held above 1410, nothing slows the car on a straight**: engine force is 0, no brake applies, and cars have no air drag ([W] for drag, [RS-Car][d-RS-Car] for the rest). A car at 2300 stays there free until it turns, hits something or lifts off throttle. Coast braking applies only with no input.
- Below 25 uu/s (0.25 m/s) with no input, the full brake applies so the car stops cleanly [RS-C] [RS-Car][d-RS-Car].
- Brake is constant and speed-independent; reversing from forward motion is brake first, then the throttle curve [RS-Car][d-RS-Car].
- With handbrake held, neither the opposite-input brake nor the coast brake is applied [RS-Car][d-RS-Car]. In a straight line the car just rolls.
- With fewer than 3 wheels down, drive force is quartered [RS-Car][d-RS-Car].

Derived times (calc, integrating the above on flat ground):

| Manoeuvre | Time | Distance |
|---|---|---|
| 0 to 1000, throttle | 1.00 s | 5.9 m |
| 0 to 1400, throttle | 2.24 s | 21 m |
| 0 to 1410, throttle + boost | 0.80 s | 6.4 m |
| 0 to 2200, throttle + boost | 1.59 s (53 boost) | 20.8 m |
| 1410 to 2200, boost | 0.80 s (27 boost) | 14.4 m |
| Brake 1410 to 0 | 0.40 s | 2.8 m |
| Brake 2300 to 0 | 0.66 s | 7.6 m |
| Coast 1410 to 0 | 2.7 s | 18.9 m |

Arena length 10240 uu (102.4 m) [W] takes 7.3 s at 1410 and 4.5 s at 2300 (calc). **If your arena or kart scale differs, keep these crossing times rather than the raw speeds.**

### 2.3 Turning

Maximum curvature at full steer, linear between points [SM] [RLU]. Radius = 1 / curvature. Curvature is roughly proportional to steer input [SM].

| Speed uu/s (m/s) | Curvature 1/uu | Curvature 1/m | Radius m (calc) | Yaw rate rad/s (calc) | Time for 180 deg (calc) |
|---|---|---|---|---|---|
| 0 | 0.00690 | 0.690 | 1.45 | 0 | |
| 500 (5) | 0.00398 | 0.398 | 2.5 | 1.99 | 1.58 s |
| 1000 (10) | 0.00235 | 0.235 | 4.3 | 2.35 | 1.34 s |
| 1410 (14.1) | 0.00155 (interp.) | 0.155 | 6.4 | 2.19 | 1.44 s |
| 1500 (15) | 0.001375 | 0.1375 | 7.3 | 2.06 | 1.52 s |
| 1750 (17.5) | 0.00110 | 0.110 | 9.1 | 1.93 | 1.63 s |
| 2300 (23) | 0.00088 | 0.088 | 11.4 | 2.02 | 1.55 s |

- **Yaw rate is nearly flat at about 2.0 to 2.35 rad/s from 5 m/s up.** The wiki reports the same thing from measurement: about 0.775 s per 90 deg, 1.55 s per 180 deg [W]. A safe simplification is a constant yaw rate of about 2.1 rad/s with a ramp below 5 m/s.
- Turning costs speed. At full lock and full throttle speed settles near 1234 uu/s (12.3 m/s) whether entering slower or faster [W]. The approach from rest is v = 1234 (1 - exp(-t / 0.747)) [W]. From 2300, the wiki fit gives about 1944 after 1 s and 1596 after 2 s of full lock [W].
- Wheel steer angle by speed in the simulator: 0.534 rad at 0, 0.319 at 500, 0.182 at 1000, 0.106 at 1500, 0.085 at 1750, 0.035 at 3000 [RS-C]. Both front wheels use the same angle [RS-Car][d-RS-Car].

### 2.4 Grip and powerslide

How the simulator does it [RS-Car][d-RS-Car] [RS-V] [RS-C]:
1. For each wheel, slip ratio s = |sideways speed| / (|sideways| + |forward|) at that wheel, taken as 0 when sideways speed is 5 uu/s or less.
2. Lateral grip factor falls linearly from 1.0 at s = 0 to 0.2 at s = 1.
3. Handbrake is an analog 0 to 1 value: rises at 5 per second (full in 0.2 s), falls at 2 per second (0.5 s to clear).
4. At full handbrake, lateral grip is multiplied by 0.1, and drive force by 0.5 (s = 0) up to 0.9 (s = 1). In-between values blend.
5. Handbrake also blends in another steer table: 0.392 rad at 0 to 0.126 rad at 2500. That is less lock than normal at low speed and more at high speed.
6. Sideways force is proportional to sideways speed at the wheel, **not to wheel load**. No tyre load model is involved.
7. With no throttle or boost, grip is scaled by surface tilt: 1.0 on floor, 0.5 at about 45 deg, 0.1 on a vertical wall.

I reproduced this as a flat 2D four-wheel model with the Octane shape (calc). It settles at 1244 uu/s in a full-lock turn versus the wiki's 1234, and lands within a few percent of the [SM] curvature at 1000 and 1500, so it is a reasonable guide. Results, full lock and full throttle:

| Case | Yaw after 0.5 s | Direction of travel after 0.5 s | Speed after 1 s |
|---|---|---|---|
| 1410, normal grip | 55 deg | 52 deg | 1314 |
| 1410, handbrake tapped 0.2 s | 75 deg | 52 deg | 962 |
| 1410, handbrake 0.4 s | 73 deg | 27 deg | 600 |
| 1410, handbrake held | 73 deg | 23 deg | 855, facing about 180 deg |
| 2200, normal grip | 50 deg | 45 deg | 1870 |
| 2200, handbrake held | 72 deg | 19 deg | 1296, facing about 170 deg |

Other results (calc): peak spin is about 3 to 4.8 rad/s sliding versus 2.0 to 2.4 gripping. Sliding purely sideways at 1000 uu/s, normal grip takes that down to 430 in 0.2 s; under held handbrake it is still 540 after 0.5 s.

Reading: the handbrake **turns the nose quickly while the car keeps travelling the old way, and costs a lot of speed**. It is a recover-and-face-the-ball tool, unlike a racing drift, which holds a line and rewards speed. The slow 0.5 s release makes grip return smoothly.

### 2.5 Boost

| Quantity | Value | Source |
|---|---|---|
| Tank | 100 | [RS-C] |
| Use | 33.3 per s, so a full tank lasts 3.0 s | [W] [RS-C] |
| Start and respawn amount | 33.3 (shown as 33), 1 s of boost | [RS-C] [DG] |
| Minimum burn per tap | 0.1 s, about 3.3 boost | [RS-C] [RS-Car][d-RS-Car] |
| Optional recharge mutator defaults | 10 per s after a 0.25 s delay | [RS-C] (off by default) |

- Force acts through the centre of mass along the car's nose in the simulator [RS-Car][d-RS-Car]. Psyonix's founder describes it as a force on the back of the car, keeping the simulation as unfaked as they could, after first trying turbo pads and nitro-style ideas [GD].

Value of pads (calc): 1 small pad (12) = 0.36 s = +357 uu/s (3.6 m/s) above throttle speed. **About 27 boost takes a car from throttle top speed to supersonic: the starting 33 is just enough, as are three small pads (36).** Boost spent at the 2300 cap on a straight is wasted.

### 2.6 Boost pads

| | Small | Big | Source |
|---|---|---|---|
| Count | 28 | 6 | [W] [RS-C] |
| Gives | 12 | 100 (fills tank) | [W] [RS-C] |
| Respawn | 4 s | 10 s | [W] [RS-C]; [DG] says 5 s for small, outvoted |
| Pickup cylinder radius | 144 (1.44 m) | 208 (2.08 m) | [HD] [W] [RS-C] |
| Cylinder top above floor | 165 (1.65 m) | 168 (1.68 m) | [HD] [W]; RocketSim's +-95 around pad centre agrees |
| "Parked on it" box half-width | 96 [HD] or 120 [RS-C], sources disagree | 160 | [HD] [RS-C] |

Pickup rules:
- The test uses the **car's centre point, not its body**. Car size and facing do not matter [HD] [W].
- A car already locked on collects a respawning pad if any part of its body touches the box [HD] [RS-Pad].
- A car with a full tank does not consume a pad [RS-Grid].
- A partly full tank is capped at 100 and the excess is lost [RS-Pad] [DG].
- When two cars are waiting on a respawning pad, who gets it is odd in the real game (often the farther car) [HD]. Do not copy; use nearest.
- Big pads now show a refill-progress visual over their 10 s: official patch v2.66, March 2026, https://www.rocketleague.com/news/rocket-league-patch-notes-v2-66 (**search excerpt only, page blocked**).

Layout, uu, mirrored in both axes [W] [RS-C]. Divide by 100 for metres:

- Big: (+-3584, 0) on the side walls at midfield; (+-3072, +-4096) in the four corners.
- Small, x = 0 line: y = +-1024, +-2816, +-4240 (6)
- Small, midfield: (+-1024, 0) (2)
- Small: (+-2048, +-1036), (+-1788, +-2300), (+-940, +-3308), (+-1792, +-4184), (+-3584, +-2484) (20)

What the layout does (calc / my reading unless cited):
- All big pads sit at the edges, none on the direct goal-to-goal line. A full tank costs leaving the play. Psyonix's actual reasoning was not found in a primary source.
- Small pads form lanes: down the middle, and along diagonals from goal mouth to the sides. A pro player says pads were placed deliberately and work as rotation waypoints, with a few small ones giving about 60 boost in seconds [AJ].
- Nearest-neighbour spacing averages 13.4 m (range 10.6 to 18.5). Any floor point is on average 6.2 m from some pad and 18.5 m from a big one. Pickup circles cover only about 3% of the floor, so steering over them is a real skill.
- Supply if everything were taken at once: 84 boost/s from small, 60 from big. Small pads collectively carry more.
- The back-centre kickoff spot (0, -4608) faces three small pads on its line to the ball.

### 2.7 Sticky force, walls and ceiling

[d-RS-Car]: when any wheel touches the arena, the car is pushed **into the surface** along the averaged wheel contact normal n, with acceleration:

    650 * (0.5 + (moving or driving ? 1 - |n.up| : 0))     uu/s2

"Moving or driving" means throttle/boost held or forward speed over 25 uu/s.

| Surface | Stick accel uu/s2 (m/s2) | Net effect (calc) |
|---|---|---|
| Floor | 325 (3.25) | 1.5 g total pressing down |
| 45 deg ramp | 515 (5.15) | |
| Vertical wall, driving | 975 (9.75) | Holds on; gravity still pulls it down the wall |
| Vertical wall, parked with no input | 325 (3.25) | Grip falls to 0.1 as well, so it slides off |
| Ceiling | 325 (3.25) up against 650 down | Net 325 downward, so the car peels off |

- Gravity still acts along the wall, by g times the nose direction [SM]. On throttle alone straight up a wall, speed settles near 924 uu/s (9.2 m/s) where engine force equals gravity; boost still accelerates to the cap (calc).
- Wall-to-floor curves have about a 256 uu (2.56 m) radius, not exactly circular [W]. They are what make wall driving possible.
- Wheels are ray casts with springs that push only, never pull [RS-V]. Three or more wheels touching counts as "on ground" [RS-Car][d-RS-Car].
- If throttle is held with 1 to 3 wheels down, or the body is touching the world, an auto-roll torque plus a 100 uu/s2 push turns the car onto its wheels [RS-Car][d-RS-Car] [RS-C].

### 2.8 Car body and mass

Mass is 180 in arbitrary units, ball 30, so 6 to 1 [W] [RS-C]. All bodies share the same mass and drive curves in the simulator; they differ in box, wheel positions and radii [RS-Cfg].

| Body class | L x W x H uu | m |
|---|---|---|
| Octane | 120.5 x 86.7 x 38.7 | 1.21 x 0.87 x 0.39 |
| Dominus | 130.4 x 85.8 x 33.8 | 1.30 x 0.86 x 0.34 |
| Plank | 131.3 x 87.2 x 31.9 | 1.31 x 0.87 x 0.32 |
| Breakout | 134.0 x 83.0 x 32.8 | 1.34 x 0.83 x 0.33 |
| Hybrid | 129.5 x 84.7 x 36.7 | 1.30 x 0.85 x 0.37 |
| Merc | 123.2 x 79.2 x 44.2 | 1.23 x 0.79 x 0.44 |

Source [RS-Cfg]. Its author notes other published sizes are a little different, because the game's own reported extents do not match the simulated ones, and says these reproduce the real inertia. The Octane box centre sits 13.9 uu ahead of and 20.8 above the centre of mass [RS-Cfg]; centre of mass rests 17 uu above the floor [W]. Epic says there are six hitbox types with the same stats (https://www.epicgames.com/help/c-202300000001622/c-202300000001682/a202300000018007?lang=en-US, **search excerpt only, page blocked**).

Car length to ball diameter (182.5 uu [W]) is about 0.66, and the arena is about 85 car lengths long (calc).

### 2.9 Car-to-car bumps (non-demolition)

[RS-A] [RS-C]:
- The plain body collision is nearly dead: friction 0.09, bounce 0.1. The feel comes from an **added velocity kick**.
- Conditions: the attacker moves toward the victim faster than the victim moves away, and the contact point is more than 64.5 uu ahead of the attacker's centre of mass (front bumper).
- Kick on the victim, along the attacker's travel direction, plus an upward part along the victim's roof (world up if airborne). Linear between points by closing speed:

| Attacker speed toward victim | Kick, victim on ground | Kick, victim in air | Upward part |
|---|---|---|---|
| 0 | about 1 | about 1 | about 0 |
| 1400 (14 m/s) | 1100 (11.0 m/s) | 1390 (13.9 m/s) | 278 (2.8 m/s) |
| 2200 (22 m/s) | 1530 (15.3 m/s) | 1945 (19.5 m/s) | 417 (4.2 m/s) |

- 0.25 s cooldown per attacker/victim pair.
- Rule of thumb (calc): victim gets 0.7 to 0.8 of the attacker's speed, plus about 0.2 upward. The attacker gets no matching kick back.

### 2.10 What drives feel and skill (judgement, built on the facts above)

1. **Two-tier speed.** 14.1 m/s free against 23 m/s bought with boost, a 63% gap. This is the whole reason to want pads.
2. **Speed is kept until you turn.** No drag above throttle speed means momentum is an asset; good players boost briefly then coast on throttle.
3. **Short tank, thin pads.** 3 s of boost and 12 per small pad force a choice between grabbing and playing. Big pads are off the action line.
4. **Snappy response.** 16 m/s2 from rest, 35 m/s2 braking and near-zero side slip. Cars feel light and obedient, not like real cars.
5. **Steady turn rate** at any speed is predictable, which lets players time an approach to the ball.
6. **Slide to re-aim.** Quick facing change at a cost of speed.
7. **A supersonic cue** with hysteresis: a clear state for trail and sound that does not flicker.

### 2.11 Simplifications safe for a phone-first arcade version (recommendations, not sourced)

Safe:
- One hitbox for every kart.
- Skip suspension physics. Use a point or 4-ray ground probe with visual-only spring.
- Use the curvature table (or constant 2.1 rad/s) directly: set yaw rate = steer * speed * curvature(speed), and damp sideways velocity exponentially. Suggested damping: about 10 to 20 per s gripping, about 1 to 2 per s sliding, blended over 0.2 s in and 0.5 s out. Those rates are eyeballed from my model; tune by feel.
- With that approach the turning speed loss must be added by hand: ease speed toward about 12.3 m/s while at full lock, scaled by steer amount.
- One pickup cylinder per pad, nearest kart wins. Make radii more generous for touch, for example 2 m small and 2.6 m big.
- Fewer, clearer pads: 6 big stays; 28 small could drop to roughly 14 to 18 in obvious lanes. Raise the small amount in proportion to keep supply.
- Bump as a scripted velocity kick, with the front-of-kart check and cooldown.
- Auto-throttle on phones. If used, keep a clear brake/reverse input.
- Make the ceiling non-drivable, and use the sticky rule for walls only if walls are in scope.

Newcomer help worth trying:
- A slow passive refill to a low ceiling (for example up to 33), so nobody is ever stuck without boost. Precedents: the recharge option above, and the mobile 2D spin-off Sideswipe, reported to refill boost automatically without pads (https://www.liputan6.com/tekno/read/4725154/rocket-league-sideswipe-rilis-di-ios-dan-android, **one news source only, not confirmed officially**).
- Stop consuming boost once at the speed cap on the ground.
- Respawn progress ring on big pads.

Keep, or the genre feel goes:
- The free-speed versus boost-speed gap, and no drag while throttle is held.
- Limited tank, with big pads away from the middle.
- Strong braking and strong low-speed acceleration.
- Handbrake that turns the kart faster than its path. **An existing racing drift with a speed reward would teach the opposite habit, so give this mode its own tuning.**

### 2.12 Open points
- Which reading of the 1 s supersonic rule is right (section 1).
- Small pad box: 96 or 120 uu.
- No developer statement found on why pads are placed as they are.
- Patch drift: community numbers are from various years; I found no patch changing drive curves, but the official notes could not be opened to check.

---

## 3. Jumps, flips and flight

Scope note: this is reference on how the genre's physics behaves, to inform an original kart-soccer mode with its own name, look, arena and tuning. Everything is restated in our own words; no source code is reproduced.

Units: 1 uu = 1 cm, so 100 uu = 1 m. Reference tick is 120 Hz. "Up" and "forward" mean the car's own axes unless "world" is stated.

### Sources and confidence

| Tag | Source | Standing |
|---|---|---|
| RS-const | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/RLConst.h | Reverse-engineered simulator, read directly |
| RS-car | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Car/Car.cpp | Same, read directly |
| RS-carh | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Car/Car.h | Same |
| RS-veh | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/btVehicleRL/btVehicleRL.cpp | Same |
| RS-ball | https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Ball/Ball.cpp | Same |
| RLU-car | https://github.com/samuelpmish/RLUtilities/blob/develop/src/simulation/car.cc | Mish's library, read directly |
| RLU-dodge | https://github.com/samuelpmish/RLUtilities/blob/develop/src/mechanics/dodge.cc | Same |
| RLU-jump | https://github.com/samuelpmish/RLUtilities/blob/develop/src/mechanics/jump.cc | Same |
| Mish-air | https://samuelpmish.github.io/rocket_league/aerial_control | Mish's notes, read directly |
| Wiki-jump | https://wiki.rlbot.org/v5/botmaking/jumping-physics/ | Read directly |
| Wiki-values | https://wiki.rlbot.org/v4/botmaking/useful-game-values/ | Read through a fetch summary |

None of these is the developer's own code. They are community measurements that agree closely with each other. RocketSim takes its dodge model from RLUtilities, so those two are not independent confirmation. Mish's site no longer has the separate jumping and dodging pages (404); the aerial control page is live.

Lines marked **[derived]** are my arithmetic from the sourced constants. Lines marked **[untraced]** have no primary source. Lines marked **[snippet]** come from search-result extracts of official pages that refused a direct fetch (HTTP 403).

### 3.1 First jump

| Quantity | uu | m | Source |
|---|---|---|---|
| World gravity | 650 uu/s² | 6.5 m/s² | RS-const, Wiki-jump |
| Instant velocity on press, along car up | 291.667 uu/s | 2.92 m/s | RS-const, RLU-jump |
| Extra acceleration while held, along car up | 1458.33 uu/s² | 14.58 m/s² | RS-const, RLU-jump |
| Minimum hold applied even to a tap | 0.025 s (3 ticks) | same | RS-const, RLU-jump |
| Maximum hold | 0.2 s | same | RS-const, RLU-jump |
| Velocity available from a full hold | about 292 uu/s | 2.92 m/s | Wiki-jump |
| Wheel "sticky" pull lingering after takeoff | 325 uu/s² for 3 ticks, about 8 uu/s lost | 3.25 m/s², 0.08 m/s | Wiki-jump |

- Holding roughly doubles takeoff speed. The first three ticks run at reduced strength: 0.62x in RS-car, 0.75x plus a small rearward push in RLU-car. The two disagree, so treat it as a fudge factor and skip it.
- A jump starts only on a fresh press while grounded. Grounded means at least 3 of 4 wheels touching (RS-car).
- The push follows the car's up axis, so a jump off a wall goes away from the wall (RS-car).

Heights and times **[derived]** (flat ground, 120 Hz integration, height gained by the car's centre):

| Input | Peak | Time to peak | Total air time |
|---|---|---|---|
| Tap | 71 uu / 0.71 m | 0.47 s | 0.93 s |
| Full hold | 220 uu / 2.20 m | 0.87 s | 1.71 s |
| Tap, second jump at 0.1 s | 241 uu / 2.41 m | 0.92 s | 1.78 s |
| Full hold, second jump right after | 479 uu / 4.79 m | 1.32 s | 2.54 s |
| Full hold, second jump near apex | 306 uu / 3.06 m | 1.32 s | 2.30 s |

A second jump taken early gains far more height than one at the apex. Newcomers tend to press at the apex, so the arcade version should be generous there.

### 3.2 Double jump

- Adds 291.667 uu/s (2.92 m/s) instantly along car up. There is no hold bonus (RS-car, Wiki-jump).
- It must come within 1.25 s, counted from when the first jump's thrust ends rather than from the press (RS-const, RS-car). Counted from the press, that is about 1.25 to 1.45 s (Wiki-jump).
- One air action per airtime: a double jump or a dodge, not both (RS-car).
- The choice is made by stick position at the second press. If |pitch| + |yaw| + |roll| reaches the dodge deadzone it is a dodge, otherwise a double jump. The simulator default is 0.5 (RS-car; https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/Sim/Car/CarConfig/CarConfig.h).
- The live game added that deadzone as a setting at 0.5 (https://rocketleague.com/en/news/patch-notes-v1-35-anniversary-update) and later raised the default to 0.8 (https://www.rocketleague.com/en/news/patch-notes-v1-74-march-update) **[snippet]**. The raise suggests accidental dodges were a real problem; that reading is mine.

### 3.3 Dodge (flip)

#### 3.1 Direction and velocity

Stick direction is normalised, so a slight tilt past the deadzone gives a full-strength dodge. Components under 0.1 snap to zero (RS-car, RLU-car).

Let s = |forward speed| / 2300. The added velocity is (RS-car, RS-const):

- Forward: 500
- Sideways: 500 x (1 + 0.9 s)
- Backward: 500 x (16/15) x (1 + 1.5 s)

"Backward" means against current travel, not against the nose. Below 100 uu/s (1 m/s) it is judged by stick direction alone (RS-car).

Values **[derived]**:

| Current speed | Forward | Side | Against travel |
|---|---|---|---|
| 0 | 500 uu/s / 5.0 m/s | 500 / 5.0 | 533 / 5.33 |
| 1000 uu/s / 10 m/s | 500 / 5.0 | 696 / 6.96 | 881 / 8.81 |
| 1410 uu/s / 14.1 m/s | 500 / 5.0 | 776 / 7.76 | 1024 / 10.24 |
| 2300 uu/s / 23 m/s | 500 / 5.0 | 950 / 9.50 | 1333 / 13.33 |

- The impulse is laid flat on the world horizontal plane using the car's heading, so pitching the nose up does not turn it into height (RS-car).
- Total car speed is capped at 2300 uu/s (23 m/s) (RS-const).
- At top speed, forward dodges therefore give no lasting speed; they are a speed tool at low and middle speeds and a shot tool throughout.

#### 3.2 Spin

| Quantity | Value | Source |
|---|---|---|
| Forward/back angular acceleration | 224 rad/s² | RS-const, RLU-dodge |
| Sideways angular acceleration | 260 rad/s² | RS-const, RLU-dodge |
| Torque duration | 0.65 s | RS-const, RLU-dodge |
| Angular speed cap | 5.5 rad/s (315 deg/s) | RS-const, RLU-car, Mish-air |

- The cap is reached in about 0.025 s, so in practice a dodge is a constant 5.5 rad/s spin **[derived]**.
- That is about 202 degrees during the torque window. Damping then lets it coast up to about 110 degrees more **[derived]**. The rest of the visual loop comes from landing and righting.
- One Unity recreation had to raise the dodge spin cap to 7.3 rad/s to match recordings (https://ar5iv.labs.arxiv.org/html/2205.05061, read through a fetch summary). This conflicts with the 5.5 cap above; tune by eye.

#### 3.3 Vertical damping

- From 0.15 s to 0.21 s after the dodge starts, world vertical speed is multiplied by 0.65 every 120 Hz tick, whether rising or falling. From 0.21 s to 0.65 s this continues only while falling (RS-car, RS-const, RLU-dodge).
- Seven or eight ticks leave about 3 to 5 percent of vertical speed **[derived]**. The effect is a flat, floating dash: rise stops at 0.15 s and gravity barely bites until 0.65 s.
- For any tick length dt, use the factor 0.65^(dt x 120) (RS-car scales it this way).

#### 3.4 Flip cancel

- Pulling the stick opposite to the dodge's pitch direction scales down the pitch torque in proportion; full opposite stick removes it (RS-car).
- The velocity gain is kept. Sideways spin cannot be cancelled this way (RS-car).
- Normal pitch control stays locked during the dodge and for 0.3 s after, until 0.95 s. Yaw and roll come back as soon as a cancel begins (RS-car, RS-const). RLU-car models only a 0.3 s pitch lock; RocketSim is newer and more detailed.
- Equal and opposite yaw and roll inputs give a dodge with no direction, torque or push, but the vertical damping still applies: the "stall" (RS-car).

#### 3.5 Dodge reset

- Jump, double jump and dodge flags clear whenever 3 or more wheels are in contact (RS-car).
- Wheel contact comes from suspension rays that accept any body, with a separate flag for static world geometry (RS-veh). So wheels placed on the ball, or another car, also restore the dodge.
- The 1.25 s limit runs only after an actual jump. A car that drives off a ledge, drops from the ceiling, or resets on the ball keeps its dodge until it is used or it lands (RS-car, RS-carh).

### 3.4 Aerial control

Angular acceleration = input torque minus damping, per car axis, no gyroscopic term (Mish-air, RS-car).

| Axis | Input accel | Damping rate | Damping while input held |
|---|---|---|---|
| Pitch | 12.46 rad/s² | 2.80 to 2.88 /s | scaled by (1 - abs(input)) |
| Yaw | 9.11 rad/s² | 1.89 to 1.92 /s | scaled by (1 - abs(input)) |
| Roll | 38.34 rad/s² | 4.47 to 4.79 /s | always on |

Sources: accelerations from Wiki-values and RS-const (torques 130 / 95 / 400 times a 0.09587 scale). The damping ranges span Mish-air and RS-const. Mish-air fits slightly lower accelerations: 12.15 / 8.92 / 36.08.

- Total angular speed is capped at 5.5 rad/s as a vector length, not per axis (RS-car, Mish-air).
- Inertia behaves as if equal on all axes (Mish-air), so plain JS can integrate angular velocity directly with no inertia tensor.
- With the stick released, spin halves in about 0.24 s (pitch), 0.36 s (yaw), 0.15 s (roll) **[derived]**.
- Time to turn from rest, ignoring stopping: 90 degrees takes 0.51 s pitch, 0.59 s yaw, 0.36 s roll; 180 degrees takes 0.79, 0.87, 0.64 s **[derived]**.

Thrust in the air:

| Quantity | uu/s² | m/s² | Source |
|---|---|---|---|
| Boost, airborne | 1058.33 | 10.58 | RS-const, Wiki-values |
| Boost, grounded | 991.67 | 9.92 | RS-const, Wiki-values |
| Throttle, airborne forward | 66.67 | 0.67 | RS-const, Wiki-jump |
| Throttle, airborne reverse | 33.33 | 0.33 | Wiki-jump (RS-car uses 66.67 both ways) |

- Boost beats gravity by 408 uu/s² (4.08 m/s²) when pointing straight up. Holding height needs the nose about 38 degrees above level, where forward acceleration is about 835 uu/s² (8.35 m/s²) **[derived]**. An aerial is mostly a matter of holding a nose angle.

### 3.5 Landing and self-righting

- **Auto-roll:** with throttle held and either 1 to 3 wheels touching or the body touching the world, the car is pushed toward the surface at 100 uu/s² (1 m/s²) and twisted to line up with it, at up to 80 rad/s² per axis, fading as it aligns (RS-car, RS-const).
- **Auto-flip:** pressing jump while the body rests on a surface whose normal is within 45 degrees of up, with roll beyond 2.8 rad (160 degrees), pushes the car off its roof at 200 uu/s (2 m/s) and rolls it at 50 rad/s² for up to 0.4 s, scaled by how inverted it is. Air control and dodging are off meanwhile (RS-car, RS-const). RocketSim's author notes this part is approximate.
- **Landing:** 3 wheels down ends any dodge at once and restores jumps (RS-car). There is no landing penalty in the code; a bad landing costs speed only through body friction and sideways wheels.
- **Sticky force:** grounded wheels are pulled to the surface at 0.5x gravity, rising to 1.5x on a vertical wall while driving (RS-car). This is what makes wall landings hold.

### 3.6 Why a dodge into the ball hits harder

The ball gets two pushes (RS-ball, RS-const): an ordinary collision (car 180 mass, ball 30, restitution 0), and an extra arcade push that acts on the ball only.

- Extra push = relative speed x a factor: 0.65 up to 500 uu/s, 0.55 at 2300, 0.30 at 4600, linear between.
- Its direction is car centre to ball centre, with the vertical part scaled by 0.35 and the part along the car's nose reduced by 35 percent, then renormalised. The low vertical part keeps hits flat.

A dodge adds power in three ways: 500 uu/s or more of closing speed, a spinning body that adds contact-point speed, and a changed contact point.

Head-on, centred, stationary ball, spin ignored **[derived]** (6/7 of closing speed from the collision, plus the extra push):

| Car speed | Ball speed, no dodge | Ball speed, forward dodge | Gain |
|---|---|---|---|
| 500 uu/s / 5 m/s | 754 / 7.5 | 1479 / 14.8 | +96% |
| 1000 / 10 | 1479 / 14.8 | 2177 / 21.8 | +47% |
| 1410 / 14.1 | 2054 / 20.5 | 2729 / 27.3 | +33% |
| 1800 / 18 | 2583 / 25.8 | 3236 / 32.4 | +25% |

The gain is largest at low speed, which suits beginners: a dodge rescues a slow approach.

### 3.7 Control mappings

- **Gamepad:** the current default preset puts air roll on the left trigger; an older "Legacy" preset keeps the 2015 layout (https://www.epicgames.com/help/en-US/rocket-league-c182/rocket-league-gameplay-c194/default-settings-changes-in-rocket-league-s-march-update-a10671) **[snippet]**. One left stick does steer, pitch and yaw; holding air roll turns its sideways axis into roll. Common layout: right trigger throttle, left trigger brake, A/Cross jump, B/Circle boost, X/Square powerslide **[third-party guides only: https://www.gamepressure.com/rocketleague/playstation-4/z07a71]**.
- **Keyboard:** W/S throttle and pitch, A/D steer and yaw, Shift powerslide and air roll, left mouse boost, right mouse jump **[untraced; general knowledge, and the third-party lists found disagree on throttle keys]**.
- **Keyboard conflict worth copying as a lesson:** W means both "go" and "nose down". The September 2020 update added a setting that ignores nose-down from a held throttle key until another input arrives (https://www.rocketleague.com/news/rocket-league-patch-notes-september-update) **[snippet]**.
- **Sideswipe (phone, side-on 2D):** a stick zone on the left of the screen plus two buttons, jump and boost. Second jump tap = double jump, jump again with a direction held = flip, stick up plus boost = aerial. Buttons can be moved, resized and faded (https://www.shacknews.com/article/127894/rocket-league-sideswipe-controls, read directly). Epic's help page describes the same tap, tap-again and hold-to-fly scheme (https://www.epicgames.com/help/c-202300000001621/c-202300000001677/rocket-league-sideswipe-a202300000014109) **[snippet]**.
- Two buttons are enough there because the 2D plane removes yaw, roll and depth judgement. A 3D mode needs assists to do that job.

How the genre teaches it: a basic tutorial, then goalie, striker and aerial drills in rising difficulty, and an empty-arena free play (https://www.gamepressure.com/rocketleague/how-to-start-playing/z37a74, third-party, 2016). A ring-flying aerial drill was reported for Season 25 (https://twistedvoxel.com/rocket-league-season-25-update-patch-notes/, third-party). I found no official aerial-aim assist in Rocket League; absence from search is not proof.

### 3.8 Recommendations for our arcade version (design opinion, not sourced)

**Inputs:** stick, Jump, Boost. No air-roll control on phones.

1. **Jump:** 2.9 m/s on press plus 14.6 m/s² while held, up to 0.2 s. Buffer presses for about 0.1 s before landing and allow about 0.1 s after leaving an edge.
2. **Second press:** stick past about 0.5 = dodge, otherwise double jump. On touch, use the stick direction from the last 0.1 s, since thumbs drift to centre. Drop the 1.25 s limit; one air action per airtime is limit enough.
3. **Dodge toward the ball:** if the ball is within about 4 m and 35 degrees of the stick direction, bend the dodge toward it. Always finish a full turn and land wheels-down.
4. **Leave out** flip cancels, stalls and pitch lock. Keep the reset on wheel contact, since it falls out of the grounded check for free.
5. **Air assist:** steer the kart by a spring toward a target attitude and clamp to the same limits, 5.5 rad/s and 12 / 9 / 38 rad/s², so assisted and manual karts obey one rule.
   - Boost held in the air: aim the nose at the predicted ball position, plus a lift angle that offsets gravity (about 38 degrees for level flight).
   - No boost: level the kart to the surface below and face its direction of travel.
   - Stick input blends the assist out; full stick overrides it.
   - Offer it as a setting, on by default on phones.
6. **Righting:** automatic after about 0.5 s on side or roof, with no button needed. Jump does it at once.
7. **Damping by time:** use factor^(dt x 120) or a fixed 120 Hz step, so phones at 30 or 60 fps play the same.
8. **CPU karts** can use the same air assist, which gives them aerials before any dedicated aerial planner exists.

A critically damped controller per axis is enough: acceleration = k x angle error - 2 x sqrt(k) x angular speed, clamped to the axis limit. Start near k = 40 /s² and tune by feel.

### 3.9 Open points

- First-three-tick jump scale: 0.62 (RocketSim) versus 0.75 plus rearward push (RLUtilities).
- Reverse air throttle: half strength (wiki) versus full (RocketSim).
- Dodge spin cap: 5.5 rad/s versus 7.3 in one recreation.
- Auto-roll and auto-flip values come from RocketSim alone.
- Official control pages could not be opened directly; those lines rest on search extracts.

---

## 4. Rules, scoring and modes

Scope: reference facts about the car-soccer genre, for an ORIGINAL kart-soccer mode with its own name, arena, karts, art, sounds, UI wording and tuning. Nothing here is a spec to clone. "Ours" sections are design suggestions, not sourced facts.

Source labels
- [P] primary: official site, official rulebook, or developer talk
- [P-x] official page, but read only through a search engine's extract. rocketleague.com, epicgames.com/help and Liquipedia refuse automated fetches (403), so wording was not checked on the page itself
- [T] technical: open-source simulator or bot framework that measures or interfaces with the game. Good, but not from the developer
- [C] community or press. Not traced to a primary source

### 4.1 Match structure

| Fact | Source |
|---|---|
| Regulation is 5 minutes; competitive play is 3v3, no bots, no mutators | [P] RLCS 2022-23 rules 3.1.1 https://sn9jpk.media.zestyio.com/RLCS-2022-23-Official-Rules--09.16.22-.pdf ; [P, event organiser] EWC 2026 rules 5.2 https://cdn.esportsworldcup.com/resources/uploads/EWC_26_Rocket_League_Rulebook_b345848f35.pdf |
| At 0:00 play goes on until the ball next touches the ground; goals before that count | [C] Liquipedia glossary https://liquipedia.net/rocketleague/Liquipedia:Glossary ; also reported from a developer GDC talk (search extract; article URL not pinned down) |
| Tie leads to sudden death: next goal wins, no time cap in normal play | [C] https://en.wikipedia.org/wiki/Rocket_League ; [P-x] the tournaments post calls normal overtime practically endless https://www.rocketleague.com/news/revamped-tournaments--a-closer-look |
| Overtime clock counts up | [T] https://github.com/RLBot/flatbuffers-schema/blob/main/schema/gamedata.fbs ; [P-x] https://www.rocketleague.com/en/news/patch-notes-v2-40 |
| In-game tournaments (2020 post) capped a match at 11 real minutes including kickoffs and replays; tie broken by shots, then a coin flip | [P-x] https://www.rocketleague.com/news/revamped-tournaments--a-closer-look |
| Bot framework exposes a max-time option of 1-15 min (shots decide a tie), and overtime options capped at 5 min (first score, or random team) | [T] https://github.com/RLBot/flatbuffers-schema/blob/main/schema/matchconfig.fbs |
| The mobile spin-off uses 2-minute matches, 1v1 or 2v2 | [P-x] https://www.rocketleague.com/en/news/announcing-rocket-league-sideswipe-for-mobile |

Not confirmed: that overtime opens with a fresh kickoff. Widely understood, but no source found that states it.

#### Phases and clock
RLBot's match phases [T] https://github.com/RLBot/flatbuffers-schema/blob/main/schema/gamedata.fbs :
inactive, countdown (3-2-1), kickoff, active, goal scored, replay, paused, ended.
- Kickoff phase: countdown is over, ball not yet touched. It becomes active on the first touch, or by itself after 2 s.
- The clock is described as ticking in the active phase, so it is stopped in countdown, kickoff wait, goal celebration, replay and pause. (Inference from the phase descriptions.)
- The official Stats API has events for countdown begin, goal scored, goal replay start/end, crossbar hit, podium start, clock change and stat awards; the goal event carries scorer, assister, last touch, goal speed and impact point. [P-x] https://www.rocketleague.com/developer/stats-api

### 4.2 Kickoff
[T] https://github.com/RLBot/RLBot/wiki/Useful-Game-Values , https://github.com/ZealanL/RocketSim/blob/main/src/RLConst.h , https://github.com/ZealanL/RocketSim/blob/main/src/Sim/Arena/Arena.cpp
- Five start spots per side: two wide diagonals, two slightly off-centre, one far back in the centre.
- One random order is drawn per kickoff and used for BOTH teams, with the other side rotated 180 degrees. Player i on each team gets matching spots, so distances are equal.
- Cars point toward midfield/ball. Ball is at rest at centre. All pads reset. Cars start with one third of a tank.
- Beyond five players a side, the simulator overflows to the respawn spots.
- Ball starts frozen/at rest in the standard mode; the goal-seeking mode launches it instead.

### 4.3 Goal detection and what follows
- The whole ball must cross: simulator test is |ball centre along field| > goal plane + ball radius (plane about 5124, radius 91.25, field half-length 5120). [T] RLConst.h and Arena.cpp above
- Goal opening is about 1786 wide x 643 high on a field 8192 wide x 10240 long, i.e. about 22% of the end wall's width. [T] RLBot wiki above
- Goal, then a short celebration phase, then replay, then countdown. [T] gamedata.fbs above
- Replays can be switched off per match in the bot framework ([T] matchconfig.fbs). In private matches spectators have a skip control ([P-x] https://www.rocketleague.com/news/patch-notes-v1-08). A 2026 patch added a toggle for the scorer's view in goal replays ([P-x] https://www.rocketleague.com/news/rocket-league-patch-notes-v270-season-23-live).
- Players can interact in the celebration: "high five"/"low five" are tracked stats. [T] gamedata.fbs
- NOT FOUND in a primary source: exact celebration and replay lengths; whether every player must skip; explosion push radius.

### 4.4 Points and stats
No official points table was found. Values below are [C], from a 2019 Steam thread https://steamcommunity.com/app/252950/discussions/0/1627412171722898765 and an explainer https://whatnerd.com/why-rocket-league-score-low-points-system-explained , which agree except where noted.

| Event | Points | Meaning |
|---|---|---|
| Goal | 100 | Last attacker to touch before it crosses |
| Epic save | 75 | Save when the ball was about to go in |
| Save | 50 | Ball heading for own goal turned away |
| Assist | 50 | Pass to a teammate who scores within about 3 s |
| 3 goals / 3 assists / 3 saves in a match | +25 | One poster said 50, later corrected |
| Overtime goal | +25 | |
| Style goal (aerial, long, backwards...) | +20 | |
| Clear | 20 | Ball sent away from own goal area |
| Shot on goal | 10 | Ball sent on target |
| Centre ball | 10 | Ball sent to the middle in front of the opposing goal |
| Ball touch | 2 | With a short cooldown |
| Seventh demolition in a match | 20 | |
| High five / low five | 20 / 5 | Teammates touch after a goal |

- First touch, a single demolition and MVP: no value traced. An older wiki lists different numbers (e.g. an MVP bonus); treat as conflicting.
- The names are confirmed as real in-game events: shot, assist, centre, clear, goal types, first touch, save, epic save, hat trick, saviour, playmaker, MVP, own goal, demolition. [T] gamedata.fbs
- MVP = highest scorer on the WINNING team. [C] Giant Bomb wiki, search extract https://giantbomb.com/wiki/Games/Rocket_League
- Match history shows goals, assists, saves, shots, score and MVP. [P-x] https://www.rocketleague.com/news/introducing-rocket-league-match-history-and-player-profiles

Workable detection logic [T] https://github.com/ZealanL/RocketSim/tree/main/src/Sim/GameEventTracker (its author says these thresholds are his own choices, not the game's):
- Shot: ball at 1750+ units/s and predicted to enter the goal within 2 s; 1 s cooldown between shots.
- Save: ball was flagged as a shot, a defender touches it, and it is no longer predicted to go in.
- Goal credit: last attacking-side touch within 4 s. Assist: different teammate's touch within 2 s before the scorer's.

### 4.5 Demolitions and bumps
- Speed gate: supersonic starts at 2200 of a 2300 top speed (about 96%) and holds down to 2100. [P-x] https://www.rocketleague.com/en/news/patch-notes-v1-78 ; the simulator adds that the slower hold lasts at most 1 s. [T] RLConst.h
- The attacker must be driving into the victim, closing faster than the victim moves away, and hit with the front of the car. The one that gets hit is removed; the attacker carries on. [T] Arena.cpp
- Sideswipes face a stricter angle test; bumps use the same checks minus speed. [P-x] v1.78 above
- Since Sept 2025 reversing at the required speed also counts. [P-x] https://www.rocketleague.com/news/rocket-league-patch-notes-v2-56-season-20-live
- Teammates are not demolished by default, only bumped. Otherwise a hit gives a push that grows with closing speed, plus a little lift; 0.25 s cooldown per pair. [T] Arena.cpp, RLConst.h
- Respawn after 3 s ([T] RLConst.h; options are 3, 2, 1 s [P-x] https://www.rocketleague.com/news/patch-notes-v1-08) at one of four spots beside the own goal, facing upfield, with a third of a tank ([T] Car.cpp, RLConst.h).
- Spot was random until June 2026; players may now pick one, random if they do not. [P-x] v2.70 above
- Options: default, off, friendly fire, on contact, on contact with friendly fire. [P-x] v1.08 above
- The developer says demos will never be perfect online because of latency. [P-x] v1.78 above

### 4.6 Teams, leavers, forfeits
- Sizes 1v1 to 4v4. [C] Wikipedia above. A 4v4 casual playlist was relaunched in 2025. [P-x] v2.56 above
- Casual: bots take over for leavers; the leaver is not put back in that match; no new humans are added once the gap is 3+ goals; repeated leaving in a day earns growing bans. [P-x] https://www.rocketleague.com/news/patch-notes-v2-01-season-4-update
- Casual forfeits: the match ends if everyone on a team votes for it. [P-x] https://www.rocketleague.com/news/gallop-into-rocket-league-season-4-on-august-11
- Competitive forfeits open after 90 s (no wait in 1v1), one vote per player. [P-x] https://www.rocketleague.com/en/news/patch-notes-v1-50-progression-update . May have changed: a third-party guide says 3:30 left on the clock, which is the same 90 s.
- Esports: a disconnected player gets 8 minutes, then the short-handed team loses that game; play resumes from a neutral kickoff or where it stopped; before a goal or 15 s, teams may agree to re-host. [P] RLCS rules above, 3.2
- Bot levels: Beginner, Rookie, Pro, All-Star. [T] matchconfig.fbs. The easiest was added at the free-to-play launch. [P-x] https://www.rocketleague.com/news/rocket-league-free-to-play--seasons--new-ranks--and-more

### 4.7 Modes and mutators
Modes (generic descriptions; [C] Wikipedia unless noted): ice-hockey puck; basketball hoops; random power-ups on a timer; breakable floor instead of goals; ball sticks to the car; ball homes toward goals; free-for-all brawl.
The first mutator release (Nov 2015) offered [P-x] v1.08: length 5/10/20/unlimited; max score none/1/3/5; plus game speed, ball speed, type, weight, size, bounce, boost amount and strength, gravity, demolish rule, respawn time. Later: extra jumps, dodge timer, points for possession, demolitions, aerial goals or assists. [P-x] https://www.rocketleague.com/news/rocket-league-patch-notes-season-18-live , [T] matchconfig.fbs
How presets are built: most are 3-5 settings changed on the standard mode, e.g. unlimited boost + light, bouncy, very fast ball; or low gravity + strong boost. [T] https://github.com/VirxEC/python-interface/tree/main/tests/gamemodes
Popularity: the unlimited-boost bouncy-ball preset is called a community favourite by the developer. [P-x] https://www.rocketleague.com/en/news/modes-of-may-kicks-off-may-1 . No player numbers per mode were found. The likely reason is instant spectacle at low skill (our reading).

### 4.8 Quick chat
- Preset messages grouped by purpose (information, reactions, apologies...), extended in 2025 and 2026. [P-x] https://www.rocketleague.com/en/news/patch-notes-v2-48 , https://www.rocketleague.com/en/news/rocket-league-patch-notes-v2-66
- Settings: hear everyone, teammates only, or nobody, and a filter for tactical messages. [P-x] https://www.rocketleague.com/news/patch-notes-v2-22
- Chat-banned players may send one preset per 5 s. [P-x] https://www.rocketleague.com/news/patch-notes-v1-43-tournaments-update

### 4.9 How newcomers are introduced
- First launch puts the player on the field to learn HUD and buttons, followed by starter challenges. [P-x] free-to-play post above
- Official advice: basic, then advanced tutorial, then striker and goalie drills, aerials later. [P-x] https://store.epicgames.com/news/rocket-league-tips-to-help-you-master-the-basics-and-start-climbing-the-competitive-ladder
- Ranked play is held back until level 20 (was 10). [P-x] https://rocketleague.com/en/news/higher-min-level-for-the-competitive-playlist-and-new-esports-shop-items-arrive-in-rocket-league-soon
- Free Play drops the countdown after goals. [P-x] https://www.rocketleague.com/en/news/patch-notes-v1-17
- The lead designer's GDC 2016 talk credits restraint: years spent on one mode. [P] slides https://media.gdcvault.com/gdc2016/Presentations/Davis_Corey_RocketLeagueThe.pdf (via search extract)

### 4.10 What matters most (our judgement)
Drama: 1) live ball at zero, 2) next goal wins, 3) fast reset after a goal, 4) a loud, readable goal moment, 5) "save" and "epic save" callouts.
Fairness: 1) mirrored kickoffs, 2) whole-ball goal line, 3) clock stopped when nobody can play, 4) short fixed respawn near own goal, 5) no team demolitions, 6) bots replace leavers.

### 4.11 Ours: suggested first version
Make it our own: own mode name, arena shape and proportions, start-spot layout, tank size, stat names, points and announcer lines. Keep the genre principles above, not another game's exact numbers.
- 1v1, 2v2, 3v3 against CPUs, empty seats filled by CPUs. Default 2v2 (3v3 may crowd a phone screen).
- Length: 2 min on phones, 3 min on computers, 5 min option. Overtime: next goal wins, cap 2 min, then more shots wins, then a draw.
- State machine: countdown 3 s > kickoff (clock starts on first touch or after 2 s) > play > goal 2 s > replay up to 4 s, skippable by tap (instantly when only one human plays) > countdown. At 0:00 a "last ball" state until the ball lands. Add a safety limit of about 8 s for a ball that never lands.
- Keep the rules a pure, seeded, fixed-step module with no rendering, so a server can run it later. The server should own clock, goals, demolitions and spots.
- Kickoff: one shuffled order used by both teams, second team rotated 180 degrees; do not repeat the same pattern twice running.
- Demolition: front hit on an opponent at top-speed state; otherwise a push. 2 s respawn for short matches, at a free spot by own goal, and 1 s of protection. Setting to turn off.
- Scoreboard: goals, assists, saves, shots, score. Start with six events: goal, assist, save, big save, shot, clear. Suggested own scale: 10 / 5 / 5 / 7 / 1 / 2. Best player comes from the winning side.
- Own goals: credit the last attacker to touch within about 4 s; otherwise show "own goal" and give nobody points.
- Newcomers: a 60-90 s practice (drive, boost, hit the ball, score in an empty goal, make one save), then a 1v1 on Easy. Leave aerials for later.
- Second: party presets (big bouncy ball, endless boost, low gravity), goal limit, six preset phrases with a rate limit.
- With the backend: CPU takeover of leavers, rejoin, team forfeit vote (CPUs do not vote).

### 4.12 Still open
Exact goal-celebration and replay timing; current forfeit timing; official points values; whether overtime starts with a kickoff (assumed yes); player numbers per mode. Easiest check: a person times one offline match.

---

## 5. Camera, HUD and touch controls

**Scope: this is for an original game.** The mode gets its own name, look, arena, sounds and UI. Rocket League (RL) and Rocket League Sideswipe (RLS) are studied for principles and numbers only. Do not reuse their names, logos, HUD artwork, arena designs, car designs, sounds or effects.

**Source tags**
- [P] primary: opened and read, from the maker or standards body.
- [P-mirror] official text read on a mirror. rocketleague.com, sideswipe.rocketleague.com and epicgames.com refused automated fetches (403).
- [P-snippet] official page seen only through search-engine extracts.
- [S] secondary: guide, press, community.
- [OURS] our recommendation or arithmetic. No source claims it; tune in playtests.

Distances: 1 uu = 1 cm by community convention, so 270 uu = 2.7 m. Scale to our kart's length, not to metres.

### 5.1 Two cameras

| | Ball camera | Car camera |
|---|---|---|
| Points at | the ball, kept near screen centre | the car's direction of travel |
| In the air | keeps tracking the ball | holds the last grounded heading |
| Good for | reading play, bounces, other players | aiming dodges, dribbling, collecting boost |
| Bad for | direction confusion, ball overhead, ball on the roof (view whips 180 degrees) | loses the ball; only a small arrow round the car shows where it is |

Source [S, team guide by an esports org]: https://dignitas.gg/articles/rocket-league-understanding-the-cameras

The same guide says lower-level players often dodge the wrong way because ball camera hides which way the car faces. That is the main beginner problem to design around.

### 5.2 Camera settings

| Setting | Range | Default | What it does |
|---|---|---|---|
| Field of view | 60-110 [S] | 90, UNVERIFIED [S] | horizontal angle on a 16:9 screen [S] |
| Distance | 100-400 uu [S] | **270** (was 260) [P-mirror] | how far behind the car |
| Height | 40-200 uu [S] | 100, UNVERIFIED [S] | how far above the car |
| Angle | -45 to 0 degrees [S] | -3 or -5, sources conflict | downward tilt |
| Stiffness | 0-1 [S] | **0.5** (was 0.3) [P-mirror] | lower = camera falls further back at speed |
| Swivel speed | 1-10 [S] | 2.5, UNVERIFIED [S] | look-around turn rate |
| Transition speed | about 1-2 seen in use; range not found | 1.0, UNVERIFIED [S] | blend rate between ball and car camera |
| Camera shake | on/off | on implied; not confirmed | reduced for most actions in v1.74 [P-mirror] |

Sources
- 270 / 0.5 defaults, Legacy preset, reduced shake (v1.74, March 2020), mirror of the official notes: https://devtrackers.gg/rocket-league/p/d04744cf-rocket-league-patch-notes-v1-74-march-update ; official page (403 to us): https://www.rocketleague.com/news/patch-notes-v1-74-march-update/
- Ranges, quoting Liquipedia: https://hone.gg/blog/best-rocket-league-camera-settings (original, 403 to us: https://liquipedia.net/rocketleague/Settings). That article also says it could not confirm the other defaults officially.
- Unverified defaults: https://tournova.games/blog/rocket-league-camera-settings-guide/ (seen via search only)
- Field names exposed to mods, no values given [P for the mod SDK]: https://bakkesplugins.com/wiki/bakkesmod-sdk/structs/wrappers/profilecamerasettings
- Transition speed and see-through goalposts were added in the same later patch [P-mirror]: https://mp1st.com/news/rocket-league-update-full-patch-notes-offer-more-details-on-gameplay-changes
- Horizontal FOV reading: https://keymap.io/games/rocket-league/camera-settings/

Experienced players: of 413 notable-player profiles, all have shake off and ball camera on toggle, 386 use the same near-maximum FOV, and 331 use distance 270 [S]: https://hone.gg/blog/best-rocket-league-camera-settings

#### three.js gotcha: FOV [OURS, arithmetic]
three.js `PerspectiveCamera.fov` is vertical. Converting horizontal to vertical:

| Horizontal | 16:9 | 19.5:9 landscape phone | 9:19.5 portrait phone |
|---|---|---|---|
| 90 | 58.7 | 49.6 | 130 (unusable) |
| 110 | 77.6 | 66.8 | 144 (unusable) |

So portrait cannot use a horizontal FOV target. Landscape: vertical 60-65. Portrait: vertical about 75-80, camera further back and higher.

### 5.3 Placing the ball camera

The maker has not published its formula. No primary source found. The approach below is the common one in open-source projects, checked by reading:
- https://github.com/tahababou12/rocket-league-godot (scripts/camera/match_camera.gd)
- https://github.com/uozuAho/rocket-league-unity (Assets/Scripts/Ballcam.cs)
- https://github.com/Blue-Kachina/under-water-the-fish-dont-stink (scripts/follow_camera.gd)

Shared idea: flatten the car-to-ball vector onto the ground, normalise it, put the camera behind the car on that line at fixed distance and height, then look toward the ball. One project falls back to the car's forward direction when the flattened distance is tiny (the overhead case), raises the camera slightly for a high ball, aims at a blend of ball and car, and pulls in on wall hits.

Our version, from scratch [OURS]:

1. `flat = (ball - kart)` with y = 0; `d = |flat|`.
2. Overhead: do not switch at a hard threshold. Use `w = smoothstep(1, 3 kart lengths, d)` and aim `dir = normalize(lerp(lastDir, flat/d, w))`. At w = 0 the heading freezes, so the view cannot whip round when the ball is on the roof.
3. Limit turn rate to about 240 degrees/s with eased acceleration.
4. `pos = kart - dir * dist + up * height`.
5. `dist = base * (1 + (1 - stiffness) * 0.25 * speed/maxSpeed)`.
6. Look target: about 70% ball, 30% kart, then clamp pitch to roughly -25 to +35 degrees so the kart never leaves the frame. If the ball is beyond the clamp, let it leave the top and show the edge marker.
7. Clamp `pos.y` to at least 0.4 kart heights above the floor. Pull in along the kart-camera ray for solid geometry; make goal frames and near walls see-through instead of jerking the camera.
8. Toggle blend: 0.35 s ease-in-out on heading and look target, never on position alone.

Smoothing: per-frame averaging (`x += (target - x) * k`) depends on frame rate. Use `1 - exp(-rate * dt)` [OURS for the exp form]. Averaging, asymmetric rates and blending points of interest [P, talk slides]: http://www.mathforgameprogrammers.com/gdc2016/GDC2016_Eiserloh_Squirrel_JuicingYourCameras.pdf

### 5.4 Finding the ball

- Car camera uses a small arrow around the car [S]: https://dignitas.gg/articles/rocket-league-understanding-the-cameras
- A ground marker under the ball exists; official fixes refer to a ball height indicator [P-mirror]: https://www.gamewatcher.com/2016-08-12-rocket-league-patch-notes-1-25
- Players describe it as a circle whose inner ring grows as the ball drops [S, forum/guides]: https://op.market/blog/focus-ball-rocket-league . Whether it marks the point directly below or the predicted landing point is disputed between sources. UNVERIFIED.
- A separate wall "cage" indicator shows when the ball nears a wall, and it was later made consistent across arenas [P-snippet]: https://www.rocketleague.com/news/patch-notes-v2-21

Build [OURS]
- Two separate ground marks: a soft shadow directly under the ball, and a landing ring at the predicted first bounce, shown only when the ball is above about 2 kart heights. Beginners need the landing point most.
- Off-screen: a chunky pixel arrow on the screen edge, kept inside the safe area and clear of the thumbs, growing as the ball gets closer. If the ball is behind the camera, flip the projected point before clamping, or the arrow points the wrong way.

### 5.5 HUD

Documented: nameplate scale, nameplate mode and team-coloured boost meter are options [S, seen only in a search summary that did not say which guide it came from; likely https://dotesports.com/rocket-league/news/here-are-the-best-rocket-league-controller-settings or a sibling guide, UNVERIFIED]. The first-run tutorial covers the basic HUD and controls [P-snippet]: https://www.rocketleague.com/news/rocket-league-free-to-play--seasons--new-ranks--and-more?lang=en . No primary source found for the full layout.

Build [OURS]
- Top centre: score, clock, score. Nothing else up there.
- Boost: number plus ring, drawn around the boost button on touch, bottom right on desktop. One element, not two.
- Name tags: teammates always; opponents only when near or on screen. Add a team shape (for example triangle and square) beside the colour.
- Events ("GOAL", "SAVE"): one short pixel label at upper centre, about 1 s.
- Text at least 11 pt, default 17 pt on iPhone [P]: https://developer.apple.com/design/human-interface-guidelines/designing-for-games

### 5.6 Feedback

Facts
- Shake: keep a trauma value 0-1, add 0.2 or 0.5 per event, decay linearly, shake by trauma squared or cubed, use smooth noise, and in 3D rotate only, do not translate [P]: slides linked in section 3.
- Supersonic starts at 2200 uu/s; top speed is 2300 [S, community measurements]: https://github.com/RLBot/RLBot/wiki/Useful-Game-Values , https://rlgym.org/Cheatsheets/game_values/
- Demolished cars return after 3 s; boost drains 33.3 per second, so a full tank lasts about 3 s [S]: https://rlgym.org/Cheatsheets/game_values/
- Crowd sound was one of the hardest jobs: many iterations and roughly 1000 crowd assets. Music was kept out of play so crowd and effects carry the excitement [P, audio lead interview]: https://gamesided.com/2015/08/17/sound-rocket-league-interview-psyonixs-mike-ault/2/ and /3/
- The phone version exaggerates hit and goal effects more than the console one [S]: https://www.gameanalytics.com/blog/adapting-games-for-mobile
- Goal explosions sometimes demolished cars and that was treated as a bug [S, tracker]: https://patchmeter.com/game/rl/
- NOT FOUND in any primary source: goal explosion force or radius, goal slow-motion length, per-event shake values, demolition effect timings.

Starting values [OURS]

| Event | Trauma | Other |
|---|---|---|
| Light touch | 0 | soft thud, pitch and volume by impact speed |
| Hard hit | 0.2-0.35 by speed | 40-60 ms hit pause on the ball's visuals only, spark burst |
| Boost | none | FOV +4 degrees, looped roar, trail |
| Top-speed state | one 0.15 bump on entry | FOV +4 more, speed lines at edges, wind layer |
| Wrecked | 0.5 | chrome debris, 3 s countdown, camera moves to the ball |
| Goal | 0.6 | 0.3x speed for 0.6 s, outward shove, crowd swell, big label |

Online play: slow motion must be visual only or start after the goal is confirmed for everyone. Never pause the simulation for a hit.

Vibration: `navigator.vibrate` has limited support and needs a prior tap [P]: https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate . Treat it as a bonus; press glow and sound must work alone.

### 5.7 Goal replays

- The phone version dropped instant replays, and matches are far shorter [S]: https://www.gameanalytics.com/blog/adapting-games-for-mobile
- Skipping goal replays is an official setting for custom training, March 2026 [P-snippet]: https://www.rocketleague.com/news/rocket-league-patch-notes-v2-66
- Build [OURS]: keep a 4 s ring buffer of transforms. Show one 3 s replay from a low side angle on desktop, any tap skips. On phones default to a 1.5 s goal celebration with no replay, and offer the replay in settings.

### 5.8 How the phone version simplified control

- Controls: a joystick, jump, and boost. Tap jump again in the air for a double jump; tap while steering to dodge; hold boost [P-snippet]: https://www.epicgames.com/help/en-US/c-202300000001621/c-202300000001677/getting-started-in-rocket-league-sideswipe-a202300000014109
- Play sits on one side-on plane, which is what makes so few controls enough [S]: https://www.pcgamer.com/a-free-rocket-league-mobile-game-is-releasing-this-year . There is therefore no ball camera to toggle. **Our 3D mode cannot copy that simplification; we need automation instead.**
- Boost refills on the ground instead of from pickups [S]: https://techraptor.net/gaming/guides/rocket-league-sideswipe-tips-beginners (via search). Worth testing for our beginners.
- Buttons can be moved, resized and faded [S]: https://shacknews.com/article/127894/rocket-league-sideswipe-controls . A fixed joystick option came in Season 3 because thumbs drifted [P-snippet]: https://sideswipe.rocketleague.com/patch-notes/sideswipe-patch-notes-s3/
- Designers' own account [P]: https://www.pocketgamer.biz/making-of-rocket-league-sideswipe/
  - Prototype began April 2018 with three people, growing to about eight.
  - Players can fly by pointing the car up and boosting, with no jump needed, because it is more natural and easier to judge.
  - Veterans struggled to unlearn old habits, so every difference from the original costs something for them.
  - They tested with the studio's strongest players as well as aiming at newcomers.
- Criticism: touch lacks the feel of a real stick [S]: https://gamespot.com/videos/rocket-league-sideswipe-video-review/2300-6457120/

### 5.9 Touch sizes and placement

- Frequently used game controls at least 44x44 pt; less important ones at least 28x28 pt. Show the thumbstick where the thumb lands. Movement left, camera right. Show visible press states. Hide controls that do nothing right now. Combine actions into one control [P]: https://developer.apple.com/design/human-interface-guidelines/game-controls
- Android: 48x48 dp (about 9 mm), 8 dp apart [P]: https://support.google.com/accessibility/android/answer/7101858
- Web minimum 24x24 CSS px, enhanced level 44x44 [P]: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- Observed grips: 49% one-handed, 36% cradled, 15% two-handed among people touching the screen. That was general phone use, not games [P, study author; via search]: https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php
- Set CSS `touch-action: none` on the play surface [P]: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action

### 5.10 Recommended phone layout [OURS]

**Three controls: steer, BOOST, JUMP. Ball camera is a small fourth button that beginners never need.**

| Control | Landscape | Portrait |
|---|---|---|
| Steer | floating stick anywhere in the left 45%, 120 px ring, 12% dead zone | floating stick in the bottom-left half, below 60% of screen height |
| BOOST (hold) | 84 px, bottom right, boost ring drawn on it | 80 px, bottom right |
| JUMP (tap) | 76 px, up and left of BOOST, 16 px gap | 72 px, directly above BOOST |
| BALL CAM (toggle) | 48 px, right edge above JUMP | 48 px, right edge above JUMP |
| Pause | 44 px, top corner inside the safe area | same |

- All sizes are CSS px and sit inside `env(safe-area-inset-*)`. Hit areas extend 10 px past the art.
- The right thumb can roll from BOOST to JUMP without lifting. Support both held at once.
- Landscape is the recommended orientation. Portrait works, with camera about 25% further back and 20% higher, looking down more, and the score strip below the notch.
- Mirror option for left-handers; size and opacity sliders; fixed-stick option.

**Handled automatically**
- Throttle: always on toward the stick direction. Stick pulled back = brake, then reverse. Stick released = coast.
- Jump: first tap jumps. Second tap with the stick pushed dodges that way; with the stick centred it double-jumps.
- Dodge direction is relative to the screen, not the kart. This removes the wrong-way dodge that ball camera causes.
- Dodge assist: if the ball is within 2 kart lengths and within 35 degrees of the pushed direction, bend the dodge toward it. Strong on Easy, off on Hard.
- Powerslide: automatic when the stick is more than about 100 degrees off heading at speed.
- Air: self-levels to land on wheels; holding BOOST with the stick up pitches the nose up. No air-roll button.
- Stuck upside down for 1 s: flip upright.
- Camera: ball camera by default. Switch briefly to a kart view when the ball is overhead (section 3) or when no ball is in play. A manual toggle always wins for the rest of that play.
- Auto-boost option for Easy: boosts when driving straight at the ball with a clear path.

**Other inputs.** Keyboard: WASD or arrows, Space jump, Shift boost, C ball camera. Gamepad: left stick, triggers for throttle and brake, two face buttons for jump and boost, one more for ball camera.

### 5.11 Accessibility

- Colour-blind mode that forces every car to high-contrast orange and blue [P-mirror]: https://www.gamewatcher.com/2016-08-12-rocket-league-patch-notes-1-25 . But Apple lists blue-orange as a pairing some people confuse, and says to add shapes or icons [P]: https://developer.apple.com/design/human-interface-guidelines/accessibility . So use colour **and** shape **and** light/dark difference.
- An effect-intensity setting (Default/Low) was added after an arena's effects reportedly triggered seizures [S]: https://www.theloadout.com/rocket-league/effect-intensity
- Flashes: avoid more than about 3 per second, over about 20% of the screen or more; saturated red is stricter [P]: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118
- Let players turn off or scale shake, blur and automatic camera movement, and adjust FOV [P]: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117
- Build [OURS]: Shake 0-100% (default 50% on phones), Flashes Normal/Low, Team colours Standard/High contrast, Button size, FOV. Start with shake at 0 when `prefers-reduced-motion` is set.

### 5.12 Teaching beginners

- New players get a first-run tutorial on the pitch covering HUD and controls, then starter challenges [P-snippet]: https://www.rocketleague.com/news/rocket-league-free-to-play--seasons--new-ranks--and-more?lang=en
- Built-in training covers striking, goalkeeping and aerials, plus free practice with no opponents [S]: https://www.cbr.com/rocket-league-beginner-tips/ , https://www.familygamingdatabase.com/accessibility/Rocket+League
- Build [OURS], about 45 s, playable, one short label each, skippable:
  1. DRIVE: touch the ball.
  2. BOOST: hit it hard.
  3. JUMP: pop it.
  4. DODGE: tap twice, into an open goal.
  Then a short match against one easy bot. Teach BALL CAM only after the first match. In early matches keep the landing ring and edge arrow large.

### 5.13 Not verified, do not quote as fact
- Default FOV, height, angle, swivel and transition values.
- The real ball camera formula.
- Ground marker: directly below versus predicted landing.
- Goal explosion force, goal slow-motion length, shake values per event.
- The control-design reasoning beyond the one designer interview in section 8.

---

## 6. CPU players

Scope: how open-source bots play car-soccer, and a design for CPU players in our own kart-soccer mode. Techniques and numbers are in my own words. Read 2026-12-24.

**Units.** Bot code works in "uu". 100 uu = 1 m on the usual scale. The reference pitch is 102 m long with cars at 14.1 m/s unboosted and 23 m/s boosted. Ours (`src/mudd-pitch.js`, `src/mudd-match.js`) is 132 m long, 20 and 30 m/s. ReliefBot has its own unit of 50 uu, or 0.5 m (its centre kickoff spot is 92.16, against 4608 uu). So distances taken from bots are given as metres and, where useful, as a share of pitch length.

**Labels.** [S] = read in the linked source. [M] = measured by me on a snapshot of our own physics or CPU file (section 9). [D] = my design suggestion, untested unless it says otherwise. [U] = could not be traced to a primary source.

### Sources

| Tag | What | URL (commit read) |
|---|---|---|
| Gos | GoslingUtils | https://github.com/ddthj/GoslingUtils/tree/395f614ced (`routines.py`, `tools.py`, `utils.py`, `ExampleBot2.py`) |
| Bot | BotimusPrime | https://github.com/Darxeal/BotimusPrime/tree/6f1c5d8224 (`tools/`, `maneuvers/`, `strategy/`) |
| Rel | ReliefBot | https://github.com/tarehart/ReliefBot/tree/8a5ba0ba75 (`tactics/`, `steps/`, `planning/`) |
| Bst | BeastBot, in the RLBot pack | https://github.com/RLBot/RLBotPack/tree/0033a98d4e/RLBotPack/beastbot |
| Vrx | VirxERLU | https://github.com/VirxEC/VirxERLU/tree/4f2a985e90 |
| VrxR | VirxERLU-RLib | https://github.com/VirxEC/VirxERLU-RLib/tree/bee853c06b |
| RLU | RLUtilities (Sam Mish) | https://github.com/samuelpmish/RLUtilities/tree/b9d1cdbd39 |
| Ex | RLBot Python example | https://github.com/RLBot/python-example/tree/fd061f457b |
| Wiki | RLBot wiki source | https://github.com/RLBot/wiki/tree/6373d6d3a0/docs/v5/botmaking |
| Nex | Nexto and Nexto EZ | https://github.com/RLBot/RLBotPack/tree/0033a98d4e/RLBotPack/Necto |
| STK | SuperTuxKart soccer AI, a real kart-soccer AI (GPL, so ideas only) | https://github.com/supertuxkart/stk-code/tree/master/src/karts/controller |
| UT | RoboCup champions' role assignment paper | https://www.cs.utexas.edu/~AustinVilla/papers/LNAI12-MacAlpine.pdf |
| West | Mick West, "Intelligent Mistakes" | https://www.gamedeveloper.com/programming/intelligent-mistakes-how-to-incorporate-stupidity-into-your-ai-code |
| Rey | Reynolds, steering behaviours, GDC 1999 | https://www.red3d.com/cwr/steer/gdc99/ |

---

### 6.1 Splitting roles in 2v2 and 3v3

#### What real bots do

- **One player goes; the test is time to the ball, filtered by which side of the ball you are on.** Bot works out every teammate's earliest intercept. It keeps the "good" ones, whose approach already points at the enemy goal (alignment above 0), and sends the earliest. If nobody is goal-side, it sends whoever is nearest their own goal, not whoever is nearest the ball. [S] `strategy/teamplay_strategy.py`
- **Bot's hivemind is stricter.** A good intercept needs alignment above 0.3 and more than 20 m of run-up. The pick stays "the one going for the ball" until that manoeuvre ends, so there is no re-vote each frame. [S] `strategy/hivemind_strategy.py`
- **Alignment** is the dot product of (car to ball) and (ball to goal), taking the best of the goal's centre and two points 8 m either side. [S] `tools/vector_math.py`
- **Rel separates "first to the ball" from "best shot".** Best shot is the lowest of: seconds to the ball + 4 x radians of approach error. [S] `tactics/TacticsAdvisor.kt`
- **Last back is chosen by time to own goal**, and that player holds back. A player goes up only if a teammate can get home sooner ("team has me covered"). Otherwise it shadows, even in a neutral position. Urgent cases (save, clear, imminent challenge) override. [S] `tactics/RotationAdvisor.kt`, `SoccerTacticsAdvisor.kt`
- **Standing distances from the ball, toward own goal:** Bot uses 40 m for the supporting player and 70 m for the one nearest its own goal (39% and 68% of pitch length). [S] `teamplay_strategy.py`. Rel shadows at up to 45 m, stopping 2.5 m short of goal. [S] `steps/teamwork/ShadowThePlayStep.kt`
- **Spacing:** Rel pushes its spot sideways when a teammate is within 15 m. [S] same file. Vrx shifts along the goal line if a teammate is within 4 m of its post. [S] `util/routines.py`, `retreat`
- **Rotating out goes by the far side.** Rel steers via a point 20 m wide on the side away from the ball, then bends in to goal. [S] `RotateBackToGoalStep.kt`. Bot picks the far one of two points 18 m either side of the ball-goal line, or the near one when close to goal (4 m either side) or already wide. [S] `maneuvers/general_defense.py`
- **Low-boost players drop out of the vote.** Bot in teams fetches boost below 20 before considering the ball. [S] `teamplay_strategy.py`. Vrx does so below 36, but in 1v1 only after finding no shot. [S] `main.py`
- **Pads are reserved** so two teammates do not fetch the same one. [S] `hivemind_strategy.py`
- **Published etiquette between bots (TMCP):** say BALL (with arrival time), BOOST (pad), READY (time I could arrive) or DEFEND. Resend only when something changes, or when a time moves by more than 0.1 s. [S] https://github.com/RLBot/wiki/blob/main/docs/v5/botmaking/tmcp.md
- **STK** is simpler: the nearest kart chases, the next nearest AI attacks the enemy chaser, others collect items. It has no defender role. [S] `soccer_ai.cpp`, https://github.com/supertuxkart/stk-code/blob/master/src/modes/soccer_world.cpp
- **Assigning the other roles:** UT gives "on ball" to the closest player, then picks the mapping whose longest trip is shortest, comparing the next longest on ties. They prove it does not flip while players move toward fixed spots, and that paths do not cross at equal speeds. Their backs stand on the line from own goal to ball. [S] UT, sections 3-4
- **Caution:** in UT's own tests, sending every player but the keeper at the ball scored about level with their formation (goal difference 0.09, error 0.08). Roles matter for looks, spacing and fairness to human teammates as much as for results. [S] UT, table 2

#### Design [D]

Run one "team brain" per side at 10 Hz. Karts read their role from it, rather than each voting alone.

```
cost(k)  = eta(k) + 0.8 * max(0, -align(k)) + (justPlayed(k) ? 0.7 : 0) + (tank < 10 and eta > 1.5 ? 0.4 : 0)
first    = lowest cost, but the present first keeps it unless beaten by 0.3 s
locked   : no change of first while it is within 0.6 s of the ball, jumping or flipping
last     = of the others, the one soonest at own goal
support  = whoever is left
```

- `justPlayed`: within 1.2 s of its touch, or of missing. This is what makes rotation happen.
- With three, map the two remaining karts to two spots by the shorter longest trip (two mappings to compare).
- Swap last back only if the new one is 0.4 s sooner.

| Role | Spot (from ball toward own goal) | Sideways |
|---|---|---|
| Support | 22 m; 30 m when the ball is past halfway in our end | 10 m toward the middle from the ball |
| Last back, 3v3 | 45% of the way from goal to ball, between 8 m and 55 m off own line | on the goal-ball line |
| Second man, 2v2 | 55% of the way from goal to ball, same limits | on the goal-ball line, 4 m to the far-post side |

- **2v2 has no parked keeper.** The second man is both support and last back. Parking on the line gives the other side the midfield.
- **Human teammates.** Give the human the ball unless the bot is 0.4 s sooner, or the human is heading away from it. Drop the claim if the human turns for the ball. Humans hate being raced to it. (The numbers are guesses.)
- **Rotating out:** if first has just played and is ahead of the ball, drive to the far-post side, 14 m wide of the ball-goal line, then in. Never through the ball-goal line.
- **Team bumps:** predict each pair 0.3 s ahead. If closer than 3 m, the lower role lifts off and steers away. Bot hops the lower-priority car at 0.2 s and 1.5 m. [S] `hivemind_strategy.py`, `tools/game_info.py`

---

### 6.2 Challenge or hold back

#### What real bots do

- **Compare arrival times, not distances.** Everything starts from (their time) - (our time), called ball advantage below.
- **Bot, 1v1.** It holds back if all four are true: the opponent arrives sooner; the opponent is lined up on my goal (alignment above -0.1 + its boost share, so a full-boost opponent must be nearly perfect); it is still more than 3 m from its contact point; and it is moving toward my goal. Otherwise it plays the ball. If the opponent is already within 3 m, it challenges, because holding is pointless by then. Holding means sitting 30 m goal-side. [S] `strategy/solo_strategy.py`
- **Rel's "challenge imminent"** needs all of: ball advantage under 0.3 s, I can reach their contact point within 1.5 s, they arrive within 1.0 s, they are driving at it, and their shot alignment beats 0.3. [S] `steps/defense/ThreatAssessor.kt`
- **Rel's way of challenging:** drive to a point on the line from their contact point to my goal, set back 10 m for each second I am behind, and at least 9 m. Commit to the ball only once near that point and no more than 0.3 s behind. [S] `steps/challenge/ChallengeStep.kt`. This is the most useful rule I found: it turns "hold or go" into one smooth position.
- **Rel's danger test** is alignment above 0.6 with a closing speed over 15 m/s. [S] `ThreatAssessor.kt`
- **Bst:** if it cannot shoot and the enemy's time is under 1.5 x its own, it goes home rather than chase. [S] `behaviours/shoot_at_goal.py`
- **Clear when** the intercept is within 30 m of own goal, unless already well lined up on the enemy goal (above 0.5), in which case shoot. [S] Bot `solo_strategy.py`
- **Shadow target:** Vrx sits 25.6 m goal-side of the predicted ball on the line to the post it would retreat to. When the ball is far upfield it takes a wide lane instead. [S] `util/routines.py`
- **Retreat to a post, not the goal centre**, since driving at the centre can push the ball in. [S] Gos `ExampleBot2.py`
- **When a shot on own goal is coming:** Bst treats it as an emergency if it goes in within 3 s, and meets the ball at least 0.5 s before the line. [S] `behaviours/save_goal.py`
- **Keep the last choice unless clearly beaten:** Bst adds 0.15 (on a 0 to 1 scale) to the present behaviour's score. [S] `behaviours/utsystem.py`

#### Design [D]

In order; the first that fits wins.

```
adv = theirEta - myEta                   # + means I'm sooner
threat = align(opponent -> contact -> my goal)

1 KICKOFF   ball untouched
2 RECOVER   off the ground, not in a planned jump
3 SAVE      path enters my goal: earliest intercept before goalTime - 0.25;
            if none, drive to where it crosses the line
4 role is not first          -> stand at the role's spot (section 1), fetching pads on the way
5 CLEAR     contact within 35 m of my goal and my align to their goal < 0.5
6 PLAY      adv > commit  or  threat < 0.2  or  opponent within 4 m of contact and I'm goal-side
7 HOLD      otherwise
```

- `commit`: Easy +0.2, Normal 0, Hard -0.15 s. Subtract 0.2 if a teammate covers (there is a last back); add 0.2 if I am last back.
- **HOLD spot** = their contact point, moved toward my goal by `clamp(10 + 15 * max(0, -adv), 10, 34)` m. Face the ball and match its speed toward my goal, so the kart is rolling when it commits. A bot that stops dead there loses the next race.
- Once PLAY is chosen, keep it 0.4 s, or until the ball's path changes.
- Drop a plan when someone touches the ball, or if the intercept slips by more than 0.4 s from the first estimate. [S for 0.4] Bot `strikes/strike.py`

---

### 6.3 Lining up a shot

#### Which direction to hit

- Take the kart-to-ball direction and clamp it between the directions from the ball to the two posts. That is the easiest hit that still scores. [S] https://github.com/RLBot/wiki/blob/main/docs/v5/botmaking/shooting-the-ball-towards-or-away-from-a-target.md, Gos `tools.py`
- Pull the posts in by more than the ball's radius (Gos uses 110 against a real 92.75) and reject shots where the ball cannot fit. [S] `utils.py`
- **Clear** with the same clamp and swapped posts ("anywhere but between these"). [S] same wiki page. Rel aims at least 22 degrees outside its own posts. [S] `KickAwayFromOwnGoal.kt`. Bst accepts anything within 63 degrees either side of straight upfield. [S] `behaviours/clear_ball.py`
- **Allow for the ball's own motion:** aim along (goal direction x (3 x ball speed + 5 m/s)) - ball velocity. [S] Bot `dodge_strike.py`
- **Wrong side of the ball:** Bot hits square to the car-ball line, whichever side helps, for a glancing touch instead of an own goal. [S] same file. STK brakes and waits, or takes a tangent round a circle about the ball. [S] `soccer_ai.cpp`

#### How to arrive in that direction

Three methods are in use:

1. **Shift** (Bot `arrive.py`): aim behind the ball by 0.56 x distance, dropping to zero inside about one turning radius.
2. **Perpendicular** (Gos, wiki): push the target sideways in proportion to the angle error x distance.
3. **Equal-distance point** (Bst `utility/curves.py`): aim for the point on the shot line that is as far from the kart as from the ball. Driving at it traces a clean curve.

**Tested on our kart [M].** Ball at rest, open goal, 400 random starts per method, best setting of each:

| Method | Goals, starting within 57 deg of the shot line | Within 126 deg | Typical time |
|---|---|---|---|
| Straight at the ball | 24% | 10% | 1.95 s |
| Perpendicular | 61% | 47% | 2.3 to 2.8 s |
| Shift | 68% | 48% | 2.1 to 2.3 s |
| **Equal-distance point** | **78%** | **70%** | 2.5 to 3.0 s |

```
T   = ball - s * 3                       # s = shot direction; 3 m is about the contact distance
d   = T - kart
u   = clamp(|d|^2 / (2 * dot(d, s)), 0, 22);  if dot(d, s) <= 0.25: u = 22
if u < 0.8 * turnRadius(max(5, speed)): u = 0
aim = T - s * u
if |d| < 3, or lined up (dot(dir(d), s) > 0.95, dot(forward, s) > 0.9) and |d| < 14: aim = ball
```

**Our kart's nose is flat, so clipping the ball barely turns it [M].** A 0.8 m sideways offset turns the shot 5 degrees; 1.2 m gives 11, 1.6 m gives 23, 2 m gives 34. Aim by the direction of approach, not by offset.

#### When to get there

- Earliest reachable slice: walk the predicted path and stop at the first slice the kart can reach in time. Bot steps every 3rd slice, Rel every 4th, Gos 2 to 15 slices, wider for a slow ball. [S]
- Needed speed = distance left / time left. [S] all of them.
- Prefer hits that are both fast and straight: Gos scores (average speed x alignment) and only takes a goal shot above 500, else clears. [S] `ExampleBot2.py`
- Re-solve every 0.2 s, and stop re-solving in the last 0.1 s. [S] Bot `strike.py`

**Time to reach a point, fitted to our kart [M]:**

```
turn = u * (0.1 + 0.34 * u + 0.015 * speed)       # u = 1 - cos(angle to target)
     + 1.1 if the target is inside the turning circle: dist < 2 * R(speed) * |sin(angle)|
R(v) = 1 / (0.27 - 0.196 * sqrt(v / 30))          # 6.4 m at 10, 9.1 m at 20, 13.5 m at 30
eta  = turn + straight-line time from the table
```

Median error 0.14 s, 90% within 0.62 s, over 648 cases. Gos's flat 0.318 s per radian is a median 0.42 s off for our kart.

| Straight, from rest | 5 m | 10 | 20 | 30 | 40 | 60 | 80 | 100 |
|---|---|---|---|---|---|---|---|---|
| Gas (s) | 0.74 | 1.10 | 1.68 | 2.19 | 2.69 | 3.69 | 4.69 | 5.69 |
| Full tank (s) | 0.58 | 0.85 | 1.27 | 1.63 | 1.97 | 2.63 | 3.31 | 4.09 |

Precompute speed and distance against time, once each for gas and boost, start at the index matching present speed, and each lookup is one subtraction. Rel's `DistancePlot` is this idea. [S]

---

### 6.4 Fair difficulty

#### What is known

- **Mistakes should look human, not crippled.** West: a random angle on easy shots made players think a snooker AI was too good, because lucky results read as intent. Do the full thinking, then choose a plausible worse option, now and then, never one that looks stupid. Leave the player openings they can use. [S] West
- **Adding noise per frame is the bad example.** Nexto EZ weakens a strong bot by replacing a share of control updates with random ones (its default strength is 80%). It works as a dial but is just jitter. [S] Nex `Nexto_EZ/bot.py`, `config.py`
- **Kart-game precedent (STK racing AI):** start delay 0.3-0.5 s on easy, 0.25-0.4 medium, 0.15-0.28 hard, 0.15-0.2 best, citing an average human reaction of about 0.215 s. Easy also uses no nitro and is held to a lower top speed, which bends with the gap to the player. [S] https://github.com/supertuxkart/stk-code/blob/master/data/stk_config.xml
- **STK arena AI on easy** only drops acceleration to 70% and notices being stuck later (2 s, not 1.5 s). [S] `arena_ai.cpp`
- **Learned bots decide 15 times a second:** 8 ticks of 120 Hz per decision. [S] Nex `Nexto/bot.py`, https://rlgym.org/Rocket%20League/training_an_agent. Nexto was put at about the top 1% of players or better at that rate (its authors' claim). [S] https://github.com/Rolv-Arild/Necto. So a fast decision rate is not what makes a bot strong.

#### The built-in Rocket League bots

First-party facts are few, and I found no Psyonix description of how they decide.
- Tiers are Beginner, Rookie, Pro and All-Star. [S] https://github.com/RLBot/wiki/blob/main/docs/v5/botmaking/config-files.md
- Bot skill was tied to the average skill of the players present in v1.03, 2015. [S] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/423688185540012503
- A developer said "no boost" bots should appear only at very low casual ratings. [S] https://devtrackers.gg/rocket-league/p/7c82fcdb-let-s-talk-a-minute-about-recent-changes-made-to-the-bots
- Two bugs worth testing for: one team's bots avoided kickoffs (v1.11, https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/295353300233094768) and a fault in dodge, roll and ball strikes (v1.53, https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2450411965566903202). [S]
- Common talk that they are predictable, weak in the air and passive in goal is **[U]**.

#### Design rules [D]

1. Every level uses the same kart: same speed, acceleration and tank. Difficulty is judgement and hands only.
2. One random draw per plan, kept until the plan ends. Never per frame.
3. Aim error is an **angle**, so close shots stay easy and long ones miss, as with people. An error in metres on the goal line does the opposite.
4. Delay **news**, not steering: after someone else's touch, keep acting on the old path for the reaction time, then switch.
5. No catch-up tuning inside a match. If wanted, suggest a level change between matches.
6. Never add error to a clear that would then aim inside own posts, and none to a save on Normal or Hard.
7. Bots on the player's side play at least at Normal positioning, whatever the opponents' level.

#### Table [D]

| | Easy | Normal | Hard |
|---|---|---|---|
| Seconds between decisions | 0.25 | 0.13 | 0.07 |
| Reaction to a new touch | 0.40 s | 0.22 s | 0.12 s |
| Aim error, one standard deviation | 13 deg | 6 deg | 2.5 deg |
| Timing error at the ball | 0.15 s | 0.07 s | 0.03 s |
| How far ahead it sees the path | 1.5 s | 2.5 s | 4 s |
| Expects wall bounces | no, straight on | yes | yes |
| Line-up | shift, half strength | equal-distance point | equal-distance point |
| Boost | kickoff, and straight runs over 35 m | if straight and over 7 m to go | the same, and keeps 20 for defence |
| Fetches pads | only on the way | below 30 | below 40, reserved per team |
| Flip into the ball | no | when under 15 m/s | whenever lined up |
| Highest ball it plays | 2.9 m, wheels down | 4.6 m, held jump | 8 m, double jump; flying higher is open |
| Challenges when | 0.2 s ahead | level | up to 0.15 s behind |
| Plausible mistake, chance per plan | 20% | 7% | 0 |

- **Mistakes to choose from:** hesitate 0.4 s before a challenge; hold when it should go; take the clear, not the shot; turn out by the near side; stand 6 m too far up. Never: drive away from an open goal, freeze, or hit it at own goal.
- **What the angle means:** from 40 m, straight on, our goal (posts pulled in 2.7 m) is about 11 degrees either side. Normal error alone then puts roughly 60% of Easy, 93% of Normal and nearly all Hard shots on target. From 20 m it is 21 degrees: about 90% for Easy.

---

### 6.5 Predicting the ball

- The framework gives bots 6 s of path at 120 slices a second, ignoring cars, and advises refreshing it. [S] https://github.com/RLBot/wiki/blob/main/docs/v5/botmaking/ball-path-prediction.md
- Search coarse then fine: jump 40 slices, then walk back. [S] Ex `ball_prediction_analysis.py`
- Rel re-plans when the path's 4 s point moves, not on a timer. [S] `BallPathDisruptionMeter.kt`
- **Ours can be exact [M]:** same `moveBall`, same 1/120 step, zero error until a touch. At 1/60 the error is a median 0.12 m at 4 s, 1.2 m at the 90th percentile. A 4 s path at 1/120 costs about 0.1 ms on an M3 Pro.
- **Design [D]:** one shared path. Add a step at the end each tick and drop one at the front. Rebuild only when the ball is more than 5 cm off it, 120 steps a tick, ready in 4 ticks. Keep every 4th step.

### 6.6 Driving, jumping, kickoffs, recovery

- **Steering:** proportional to angle. Ex uses 5 x radians, Bot 2.5 x, both clamped. [S]
- **Orbiting:** a target inside the turning circle is never reached. On our kart, plain steering circled forever for near side targets. [M] Bst checks this circle and slows. [S] `controllers/drive.py`. What worked for us: inside `2 * R(5) * |sin| + 0.5` m, reverse with the wheel turned the other way until within 25 degrees; inside the present circle, brake. All 648 cases then arrived. [M]
- **Powerslide** past about 86 degrees (Bot) to 130 degrees (Gos). [S] Ours: past about 70 degrees above 8 m/s. It saves 0.1 to 0.2 s on a half turn and ends slower. [M]
- **Boost** only within 0.3 rad (17 degrees) of the target and when more speed is needed. [S] Gos, Bot
- **Travel flips:** when straight (under 0.05 to 0.1 rad), 12 to 20 m/s, with over 1.5 to 2 s to go. [S] Gos, Bot. Ours add 8 m/s and last 1.2 s. [M]
- **Flip into the ball [M]:** jump 0.3 to 0.4 s before contact, stick forward 0.09 s later. Ball speed about 33 against 21 m/s when driving at 10, and 42 against 28 at 20.
- **Jump heights [M], kart middle:** tap 1.6 m, held 3.7 m at 0.92 s, double 7.6 m at 1.41 s. A held jump passes 2 m at 0.28 s and 3 m at 0.51 s.
- **Aerials:** drop gravity and jump impulse from the target, then ask whether 2 x gap / time^2 is within 90% of boost acceleration, with tank to spare. [S] RLU `aerial.cc`. Bot takes off as late as the simulation still succeeds. [S] `aerial_strike.py`
- **Kickoff:** nearest goes, ties settled by one fixed rule (Nexto: the left one). One fetches a big pad, the furthest covers goal. [S] Nex, Bot, Bst. Drive just goal-side of the ball and flip in when about 0.3 s away. [S] Bot, Bst. If no opponent comes (none within 15 m), do not flip; take a controlled touch. [S] Bot `kickoff.py`. Our times to touch: 2.1 to 2.3 s boosted, 2.5 to 3.1 s on gas. [M]
- **Boost pads:** pads that respawn before arrival count; choose the one nearest a point weighted toward own goal and self. [S] Bot `boost_management.py`. On the way, accept a detour of 10 m at most and a limited turn, and treat big pads as 0.5 s nearer. [S] Rel `BoostAdvisor.kt`
- **Recovery:** predict the landing, line wheels up with that surface and the nose with travel, keep the gas on. [S] Bot `recovery.py`
- **Unsticking:** STK calls it stuck after 1.5 s in one spot under 3 m/s, then reverses for 1 s. Three crashes in about 3 s also count. [S] `arena_ai.cpp`, `ai_base_controller.cpp`. Leave a goal by its mouth: clamp the target sideways inside the posts first. [S] Gos, Bot

### 6.7 What learned bots add

- Useful as an outside check on what matters. Necto's rewards weigh goals, ball distance to goal, being in line between ball and goals, and boost by its square root (the first 20 matter most). A share of 0.6 goes to the team. [S] https://github.com/Rolv-Arild/Necto/blob/master/training/reward.py
- Lucy-SKG got its gains by rewarding combinations, such as near the ball **and** lined up, rather than each alone. [S] https://arxiv.org/abs/2305.15801. Same lesson: score time and alignment together.
- Not a fit here: networks this size are wrong for phones, and hard to make play worse gracefully. [D]

### 6.8 Cost on phones

- The whole CPU module took about 50 to 150 microseconds a tick for all seats on an M3 Pro, in the runs below. `match.step` took about 0.1 to 0.3 ms in 3v3. **Physics costs more than AI.** [M; noisy, several jobs were running]
- Not measured on a phone. **Open.**
- Budget [D]: shared path; one eta per kart, 10 times a second, shared by both sides; stagger decisions by seat; steering every tick.

### 6.9 Tests on our own first version

Snapshot of `mudd-cpu.js` and `mudd-match.js` from 22:22 on 24 December, run headless. 3-minute matches, celebrations skipped, stopped at overtime. Small samples. Read them as hints.

| Match-up (24 matches in 1v1, 16 in 2v2, half on each side) | Goals | Wins |
|---|---|---|
| 1v1 Hard vs Normal | 50-62 | 8-10 |
| 1v1 Hard with equal-distance line-up vs Hard as is | 60-53 | 12-7 |
| 2v2 Normal with equal-distance line-up vs Normal as is | 52-48 | 5-7 |

Fewer matches, one side only: Normal beat Easy 16-6 in goals over six 1v1s; Hard beat Easy 26-8 over six 3v3s.

What stands out:

1. **Hard is not better than Normal in 1v1.** The settings differ in thinking rate, aim and flying, not in when to go or hold. Most likely gain: section 2.
2. **The aim setting barely separates them.** `strike` aims at most 10.5 x 0.45 + `miss` metres off centre. That is 8.7 m for Normal, just inside the 8.8 m where the ball still fits. So neither Normal nor Hard ever aims wide. Use an angle instead (section 4).
3. **About one goal in five (88 of 429) was last touched by the side that conceded it.** This counts own goals and failed saves together.
4. **The first man changes far too often:** 32 to 35 times a minute in 2v2 and 45 to 72 in 3v3, both sides added up. Two on the ball at once is rare (0.3% of samples), so the split works but thrashes. `sooner` rounds times to 0.2 s and has no memory. Add the 0.3 s margin and the lock (section 1).
5. **The better line-up helps a lot at an open goal (section 3) but shows no clear gain in full matches.** Take it as a cheap improvement, not a cure. Contested, moving balls matter more.
6. **Easy misjudges itself.** Its 0.78 gas only slows acceleration, and it still reaches 20 m/s. But `reach` assumes 15.6 m/s, for itself and for everyone it compares with.
7. There is no reaction delay after a touch, no save state (`bound` is only used to stop guarding), and no holding position between "strike" and "guard on the line".

Harness: a scratch script, not kept.

### 6.10 Open

- The role spots, hold distances and difficulty table are reasoned, not played.
- Flying at the ball on Hard, wall play, passing, dribbling and faked challenges are not designed.
- Phone cost not measured.
- Only the line-up was tried in full matches. Role memory, the hold rule and the aim-angle error were not.
- How the built-in Rocket League bots decide, and their weak points by level: no primary source.
- GDC material: only Reynolds (1999) was read directly. The Liden chapter West cites could not be opened.

---

## 7. Netcode and backend

Scope: an original kart-soccer mode, with its own name, arena, karts, look, sounds and tuning. Rocket League is studied
here only for networking technique; nothing of its art, names, arenas or music should be carried over.

Checked 24 December 2026. **[P]** primary source, **[S]** secondary, **[M]** measured here, **[E]** my estimate or
judgement. Most web pages were read through a summarising fetch tool, so recheck prices before paying for anything.

### 7.1 How Rocket League does it

Source for this section: Jared Cone's GDC 2018 slides [P],
<https://media.gdcvault.com/gdc2018/presentations/Cone_Jared_It_Is_Rocket.pdf> (talk page:
<https://www.gdcvault.com/play/1024972/>). I read the slide text, not the spoken talk; caption downloads failed.

- Physics runs at a fixed 120 Hz. A higher rate is more consistent but makes corrections dearer (slides 11-30).
- The server has full authority, and input delay was ruled out (slide 89).
- Predicting only your own car while interpolating the ball was rejected: car and ball then live in two different
  timelines, so contacts disagree (slide 106).
- The client sends an input for every physics frame. The server buffers them to absorb jitter. If the buffer runs dry it
  reuses that player's previous input; if it grows, latency grows (slides 135-136).
- Two ways to keep the buffer healthy: ask the client to run slightly faster or slower, or have the server use 0, 1 or 2
  inputs in a frame, which causes small desyncs (slides 137-138).
- Correction: the client records input and state per frame. The server returns the client's frame number with its physics
  state. On a large mismatch the client rewinds **all** physics actors to that frame and re-runs up to now (141-164).
- Everything is predicted, other cars included. That suits the ball and suits cars less, since drivers are unpredictable.
  There is no server-side lag compensation. A 200 ms ping at 120 Hz means 24 re-run frames (slide 177).
- Not traced: exactly how remote cars' inputs are guessed on the client, snapshot rate, and packet sizes. The slides
  don't say. Holding the last known input is the usual method (Fiedler, below).
- Psyonix's connection-quality post returned HTTP 403, so nothing here relies on it.

### 7.2 General theory

- **Fixed timestep** [P] <https://gafferongames.com/post/fix_your_timestep/>: accumulate real time, spend it in constant
  steps, cap the backlog, and draw a blend of the last two states.
- **Deterministic lockstep** [P] <https://gafferongames.com/post/deterministic_lockstep/>: sends inputs only, so it is tiny
  on the wire, but needs bit-identical results everywhere and stalls on late input. Over UDP, resend unacknowledged inputs
  in every packet.
- **Snapshot interpolation** [P] <https://gafferongames.com/post/snapshot_interpolation/>: remote objects are drawn in the
  past (about 85 ms at 60 snapshots/s, 150 ms at 30). That delay is the two-timelines problem above.
- **State synchronisation** [P] <https://gafferongames.com/post/state_synchronization/>: both sides simulate; send input plus
  position, orientation and both velocities; extrapolate from the last input; snap the simulation to the update and hide
  the jump with a decaying offset applied **only when drawing**.
- **Prediction and reconciliation** [P] <https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html>:
  number inputs, adopt the server state, drop acknowledged inputs, replay the rest.
- **Dead reckoning** [P] <https://www.gabrielgambetta.com/entity-interpolation.html>: fine for vehicles over about 100 ms,
  wrong after a crash.
- **Rollback (GGPO)** [P] <https://github.com/pond3r/ggpo/blob/master/doc/README.md>,
  <https://github.com/pond3r/ggpo/blob/master/doc/DeveloperGuide.md>: the game must save, load and advance one frame; the
  random generator belongs in saved state; sound and effects wait until the rollback ends; a sync test re-runs frames and
  compares.

### 7.3 JavaScript determinism

- ECMAScript leaves these unspecified beyond boundary cases: `sin cos tan asin acos atan atan2 exp log pow hypot cbrt`
  and relatives [P] <https://tc39.es/ecma262/multipage/numbers-and-dates.html> (21.3.2). `**` is also
  implementation-approximated [P] <https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html> (6.1.6.1.3).
  `Math.sqrt`, `abs`, `floor`, `min` and `max` are not on that list. Number rounding follows IEEE 754 ties-to-even.
- Test on this Mac, Node 25.2 (V8) against the system JavaScriptCore, 200,000 values each, hashing exact bits [M]:

| Same bits | Different bits |
|---|---|
| `+ - * /`, `Math.sqrt`, `sqrt(x*x+y*y)`, `0.98 ** x` (same here, not guaranteed) | `sin cos tan exp atan atan2 hypot` |

- So Chrome and Safari will drift apart if physics uses `Math.sin` or `Math.hypot`. Peer-to-peer lockstep or rollback would
  need replacement maths throughout. A server that corrects clients does not. [E]

### 7.4 Browser transports

| Transport | Delivery | Support | Notes |
|---|---|---|---|
| WebSocket | Reliable, ordered | Universal | One lost packet delays all behind it (TCP) |
| WebRTC data channel | Can be unordered, no resends | Safari and iOS 11+ | Needs signalling, often TURN |
| WebTransport | Streams and unreliable datagrams | Safari and iOS 26.4+, Chrome 97+, Firefox 114+; Baseline since March 2026 | Needs an HTTP/3 server |

Sources [P]: <https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel>,
<https://developer.mozilla.org/en-US/docs/Web/API/WebTransport>,
<https://webkit.org/blog/17862/webkit-features-for-safari-26-4/>, <https://webrtc.org/getting-started/turn-server>.
Version data [S]: <https://caniuse.com/webtransport>, <https://caniuse.com/mdn-api_rtcdatachannel>.
For WebRTC use `{ordered: false, maxRetransmits: 0}`. Older iPhones lack WebTransport, so it can't be the only option.

### 7.5 Hosting

| Option | Free | Paid | Fit |
|---|---|---|---|
| Cloudflare Durable Objects | 100,000 requests/day, 13,000 GB-s/day; 20 incoming WebSocket messages = 1 request; outgoing free | $5/month minimum | **Best**: one object per room, runs our JS |
| PartyServer (library on the above) | Same | Same | Handy rooms and broadcast |
| PartyKit hosted | Shut down 23 October 2026 | - | Do not use |
| Colyseus 0.18 | Open source, self-host | Cloud from $15/month per location | Good, but needs a Node server |
| Fly.io | $5 usage/month once a card is added | 256 MB machine $2.19/month; egress $0.02/GB in NA and EU | Plan B, if UDP matters |
| Supabase Realtime | 100 messages/s, 200 connections, 2M messages/month | $2.50 per extra 1M | Lobby only |
| Peer-to-peer + TURN | Direct traffic is free | Cloudflare TURN $0.05/GB | Cheapest; the host can cheat |

Sources [P]: <https://developers.cloudflare.com/durable-objects/platform/pricing/>,
<https://developers.cloudflare.com/durable-objects/platform/limits/>,
<https://developers.cloudflare.com/workers/platform/pricing/>, <https://github.com/cloudflare/partykit>,
<https://docs.partykit.io/>, <https://docs.colyseus.io/deployment>, <https://colyseus.io/pricing/>,
<https://docs.fly.io/about/pricing>, <https://supabase.com/docs/guides/realtime/limits>,
<https://supabase.com/docs/guides/realtime/pricing>, <https://developers.cloudflare.com/realtime/turn/>.

- **Free capacity on Durable Objects** [E]: six players sending 30 messages/s for 5 minutes is 54,000 messages, billed as
  2,700 requests, so about 37 full matches a day. At 60/s it is 18; at 20/s, 55. Duration allows about 338. Other Worker
  requests share the account's limits.
- **Supabase as a relay fails** [E]: a broadcast counts once sent and once per receiver
  (<https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages>), so six players at 20/s make 720
  messages/s against a free limit of 100.
- **Room location**: an object is created near the first request and doesn't move afterwards; a location hint is best effort
  (<https://developers.cloudflare.com/durable-objects/reference/data-location/>).
- **Server clock**: in deployed Workers, clocks advance only after I/O
  (<https://developers.cloudflare.com/workers/runtime-apis/performance/>). Count ticks; never time a loop from inside it.
- **Unverified, prototype first**: whether a 60 Hz `setInterval` in a Durable Object is steady enough, and whether the free
  plan's CPU limit allows it. The docs give Workers Free 10 ms per request and Durable Objects 30 s by default, without
  clearly saying which rules a free object. I also did not verify WebTransport support on Durable Objects.
- **Static site**: GitHub Pages can keep serving the game (soft limit 100 GB/month,
  <https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits>); the backend is separate.

### 7.6 Rooms and cheating [E]

- Room code: five characters from an alphabet without look-alikes (31^5 is about 28 million), used as the object's name.
  Limit join attempts. Put the code in the URL so a link joins directly. Empty slots stay bots. Quick match can come later
  as one lobby object listing open rooms.
- With a server simulating, clients can't fake position, speed, boost or goals. They can still automate their inputs, and
  delay them. The server clamps axes, takes one input per tick, ties a connection to its slot, and ignores ticks far ahead.
- With a player's browser as host, that player can change anything, and has zero ping. Browsers mostly pause
  `requestAnimationFrame` in hidden tabs (<https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame>),
  so a host switching tabs would freeze a match driven by it.

### 7.7 Recommendation

1. **Now**: a pure simulation module used by the page, with bots supplying inputs.
2. **Later**: the same module in one Cloudflare Durable Object per room code, server-authoritative, over WebSocket. Clients
   predict every kart and the ball, then rewind and replay on a mismatch.
3. Send snapshots at 30 Hz, inputs at 30 Hz with two ticks in each. If a socket backs up, skip old snapshots.
4. Hide a transport interface (`send`, `onMessage`) so WebTransport or WebRTC can replace WebSocket if loss hurts.
5. Before building the backend, spend a day proving a steady 60 Hz room on the free plan. Plan B is a small Fly.io machine.

Rejected: peer rollback (engine maths differ), snapshot interpolation of the ball (two timelines), Supabase relay (limits).

### 7.8 Rules for the simulation code now

1. **Pure module.** `createState(config, seed)`, `step(state, inputs)`, `copyState`, `hashState`. No three.js, DOM, audio,
   storage, network or clock imports. It must run in plain Node.
2. **Tick.** `TICK = 1/60`, with two physics substeps of 1/120 inside `step`. The game already runs at 1/120
   (`src/game.js:38`), so tuning carries over while inputs, history and packets halve. `step` takes no `dt`.
3. **Input, one per kart per tick, 5 bytes**: `throttle, steer, pitch, roll` as int8 (-127..127; steer doubles as yaw in the
   air) and `buttons` as bits: jump, boost, drift, reset. The tick number travels once per packet. Quantise **before**
   the local simulation uses it, so both ends get equal values.
4. **Held buttons only.** Send "is down", never "was pressed". The state keeps last tick's buttons and finds the edges, which
   covers double jumps.
5. **State is plain data.** Numbers, booleans and arrays, no class instances, closures, `Map`, or object references; refer
   by slot index. Include every timer: jump window, boost, pads, demolition, clock, kickoff, score, phase, bot memory.
6. **Randomness.** One seeded generator whose integer lives in the state. `mulberry32` in `src/rng.js` hides its counter in
   a closure, so it can't be saved; write a variant taking the state. Cosmetic effects may keep `Math.random`.
7. **Maths.** Prefer vectors, quaternions, `+ - * /` and `Math.sqrt`. Use `sqrt(x*x+y*y)`, not `Math.hypot`. Put any needed
   trig or `exp` behind one small module; precompute constants such as damping per tick.
8. **Order.** Always loop karts by slot and contacts in a fixed order. Never depend on who is the local player.
9. **Rendering reads, never writes.** Draw a blend of the previous and current states plus a decaying error offset.
10. **Events are output.** `step` returns events such as goal, hit, jump and demolition, tagged with tick and slot.
    Replayed ticks must not repeat sounds or particles. Confirm goals from the server before celebrating online.
11. **Slots and input sources.** Each slot has `getInput(state, slot, tick)`: local player, bot, or network. A bot returns the
    same five bytes and gets no other power: no speed changes, teleports or hidden access. Bots run on the server online.
12. **Slow motion and pause** change how often `step` is called, never what it does. Leave both off online.
13. **History ring** of about 64 ticks (one second) of states and inputs, even if only tests use it at first.
14. **Two tests**: the same seed and inputs give the same hash; and save at tick N, run on, restore, re-run, same hash.

#### Do not copy from the current kart code

- `src/kart.js` imports three.js, builds its mesh in the constructor and spawns particles as it moves.
- `src/ai.js` uses `Math.random` and sets `kart.power` directly, which breaks rule 11.
- `readControls` in `src/input.js` returns strings in `dirs` and a touch-only flag; convert at the edge instead.

### 7.9 Bandwidth, 6 karts and a ball [E]

- Kart, 29 bytes: position 6, orientation 4, velocity 6, angular velocity 6, boost 1, flags 2, timers 4.
- Ball 22. Latest inputs 6 x 5 = 30. Header 8. **Snapshot: 234 bytes** (about 450 with plain 32-bit floats).

| Snapshots/s, 60 Hz sim | Payload per client | With about 64 bytes overhead | Six clients |
|---|---|---|---|
| 20 | 37 kbit/s | 48 kbit/s | 286 kbit/s |
| **30** | 56 kbit/s | **72 kbit/s** | 429 kbit/s |
| 60 | 112 kbit/s | 143 kbit/s | 858 kbit/s |

- Upload: 30 packets/s with two ticks each, 17 bytes plus overhead, is about 20 kbit/s per player.
- A 5-minute match at 30 Hz sends about 16 MB in all. Start with 32-bit floats (about 123 kbit/s) and pack later.
- Replay cost: 150 ms of round trip and buffering is 9 ticks, or 18 substeps, in one frame. Aim for `step` under 0.3 ms on a
  mid-range phone; this is a target, not a measurement.

---

## 8. Arena shape and collision

**What this is for:** an original kart-soccer mode with its own name, plan shape, sizes and look. Numbers from the existing car-soccer game are measurements for comparing scale and pace. They are not a blueprint. Do not trace its arena, and do not ship or load the collision meshes that community tools extract from it.

Labels: **[P]** primary (developer, author, spec, source code, official docs). **[C]** community measurement, not published by the developer. **[S]** secondary press. **[M]** measured or calculated here. **[U]** not traced to a primary source.
Units: 1 uu = 1 cm [C] https://github.com/RLBot/RLBot/wiki/Useful-Game-Values

### 8.1 Recommendation

`src/mudd-pitch.js` appeared in the repo, uncommitted, while this was being researched. It already has an original rounded-rectangle pitch and an analytic nearest-surface function. **Keep that approach and its sizes.** They hold up against the evidence below.

| Part | Use | Why |
|---|---|---|
| Length between goal lines | 132 m | 66 kart lengths; 4.4 s at 30 m/s |
| Width | 80 m | 2.7 s to cross |
| Height | 20 m, soft net canopy | 10 kart lengths; no hard roof over an open lawn |
| Plan corners | arc, 13 m radius | exact and cheap distance; not a cut-corner octagon |
| Floor and top curve | 4.5 m radius | 2.25 kart lengths; well above the ball radius |
| Goal | 21 m wide, 7.5 m high, 7 m deep | 26% of the end wall; about 8 x 2.9 balls at 2.6 m diameter |
| Posts and bar | 0.2 m radius, rounded | gives a stable normal on the edge |
| Physics step | fixed 120 Hz | see section 5 |

Smaller option for 1v1 or a first playable: 104 x 72 m (3.5 s long), goal 18 x 6 x 6 m, height 14 m, corners 14 m, curve 5 m. This is the version stress-tested as `sdf2.mjs`.

Not settled: the ball radius (another topic owns it). 1.3 m is assumed here. Rules that must hold: floor curve radius > ball radius, and corner radius > floor curve radius. Otherwise the ball touches two places at once and jitters.

Not verified: whether 146 m (132 plus both goals) fits the real lawn. Check it against the map before fixing the size.

### 8.2 Reference dimensions in the genre

Source for the table unless noted: [C] https://github.com/RLBot/RLBot/wiki/Useful-Game-Values

| Part | uu | m |
|---|---|---|
| Goal line to goal line | 10240 | 102.4 |
| Side wall to side wall | 8192 | 81.92 |
| Ceiling | 2044 (simulator uses 2048) | 20.4 |
| Goal width x height x depth | 1785.5 x 642.8 x 880 | 17.9 x 6.4 x 8.8 |
| Corner walls | 45 degrees, planes meet the axes at 8064 | 80.64 |
| Ball radius | 92.75 (simulator collision radius 91.25) | 0.93 |
| Top speed, boosted / not | 2300 / 1410 per s | 23 / 14.1 per s |

- Simulator values: [C] https://github.com/ZealanL/RocketSim/blob/main/src/RLConst.h
- Common car hitbox: 120.5 x 86.7 x 38.7 uu. The simulator's author says the figures usually quoted are slightly too large. [C] https://github.com/ZealanL/RocketSim/blob/main/src/Sim/Car/CarConfig/CarConfig.cpp
- Side floor-to-wall curve: about 256 uu (2.56 m). Side wall-to-ceiling curve: about 512 uu (5.12 m). [M] Fitted by measuring the community field data in https://github.com/VirxEC/rl_ball_sym . The developer has not published them.
- The simulator treats floor, ceiling and side walls as infinite planes, and uses triangle meshes only for the rest. [C] https://github.com/ZealanL/RocketSim/blob/main/src/Sim/Arena/Arena.cpp

#### Ratios that matter [M]

| Ratio | Reference | 132 x 80 pitch |
|---|---|---|
| Length in car lengths | 85 | 66 |
| Length at top speed | 4.45 s | 4.4 s |
| Width at top speed | 3.56 s | 2.7 s |
| Goal width in ball diameters | 9.8 | 8.1 |
| Goal height in ball diameters | 3.5 | 2.9 |
| Goal width / pitch width | 22% | 26% |
| Floor curve in car lengths | 2.1 | 2.25 |
| Ball diameter in car lengths | 1.5 | 1.3 |

Time across the pitch sets the pace, so match seconds rather than car lengths. Matching car lengths would need about 170 m, where a far ball is tiny on a phone.

### 8.3 Arena shape: what the developer said

- From Competitive Season 6 (autumn 2017) online play moved to standard arenas only. Older layouts stayed in private and offline matches. Stated reasons: the odd layouts divided players, did not add enough strategy to repay lost predictability, and everyone should play under one rule set. [S, reporting the developer's post] https://www.pcgamer.com/rocket-league-is-dropping-non-standard-arenas-for-competitive-season-6 . Original post, which blocked direct reading: https://www.rocketleague.com/news/starbase-arc-wasteland-standard-arenas/
- Design director Corey Davis: players practise reading bounces for very long periods, and differently sloped walls and floors throw that away. [S, interview] https://www.vice.com/en/article/why-rocket-league-killed-all-its-weird-maps
- Exact dimensions of the retired layouts: not found in a primary source. [U]
- See-through surfaces: the 2017 update made goals, posts and some wall sections go transparent near the player, including the curve at the wall foot, with an off switch. [P, read through search text only] https://www.rocketleague.com/news/incoming-transparent-goalposts . Davis said the hard part was keeping the curvature readable. [S, read through search text only] https://www.destructoid.com/?p=205059
- Why the walls are curved: no developer statement found. [U] Practical reasons: a curve lets a kart drive up without a crash, and returns the ball to play instead of trapping it in a crease.

**Apply:** ship one symmetrical shape and vary only the scenery. Draw walls as faint panels with a visible line at the top and bottom of the curve, and fade whatever is between camera and kart.

### 8.4 The arena as a distance function

Background:
- Exact box and rounded-box distances, and which combinations stay exact. [P] https://iquilezles.org/articles/distfunctions/
- Combining shapes with min/max can give wrong distances on one side. Modelling the side you need is one of the fixes. [P] https://iquilezles.org/articles/interiordistance/
- The normal is the normalised gradient; a four-sample tetrahedron pattern is enough if there is no analytic form. [P] https://iquilezles.org/articles/normalsSDF/

Let `D(p)` be the clearance: distance from a point in the air to the nearest surface, negative once past it. Fold x and z with abs() so one quarter covers everything. L, W = half length and width, H = height, C = corner radius, F = floor curve radius.

1. Plan clearance to the wall: `qx = |x| - (L - C)`, `qz = |z| - (W - C)`, `w = C - length(max(q, 0)) - min(max(qx, qz), 0)`
2. Join wall and floor with a curve: `a = F - w`, `b = F - y`, `D = F - length(max(a,0), max(b,0)) - min(max(a, b), 0)`. Do the same with `H - y` for the top.
3. In the goal: `D = min(y, G - |z|, Gh - y, L + Gd - |x|)`
4. In front of the opening, ignore the end wall: `D = min(floor, distance to the post or bar edge)`
5. Everywhere: `D = min(D, distance to post and bar centre lines - post radius)`
6. Shrink F smoothly to 0 near the goal mouth so the curve does not block the opening.

Contact for a sphere: `depth = r - D(c)`, normal = gradient of D, point = `c - n * D(c)`.

**Trap found while testing [M]:** simply uniting "hall" and "goal box" with min/max under-reports clearance just in front of the mouth, by up to 0.68 m. A ball entering near a post would bounce off nothing. Step 4 fixes it: error against brute force fell to 0.002 m.

#### Test results [M] (Node, desktop; phone speed not measured)

| Test | Result |
|---|---|
| Existing `mudd-pitch.js`, 800 shots x 10 s, ball at 60 m/s, 120 Hz | 0 escapes, no leftover overlap, 1.7 microseconds per step |
| Same file, 90 m/s at 60 Hz | 0 escapes |
| Same file, steepest change of D | 1.13 (ideal is 1), where the curve shrinks near the goal |
| Same file, normal error | up to 29 degrees, in that same strip; over 10 degrees in 0.03% of sampled points |

The strip is about 5 m wide beside each post at floor level. If bounces there feel wrong, take the normal from the four-sample gradient in that strip only.

### 8.5 Contacts

Ericson's *Real-Time Collision Detection* covers each test: closest point on an oriented box 5.1.4, closest points of two segments 5.1.9, separating axis 5.2.1, sphere against oriented box 5.2.6, moving-object tests 5.5. [P, contents page only] https://realtimecollisiondetection.net/books/rtcd/toc/index.html

- **Ball and arena:** one D lookup.
- **Ball and kart:** move the ball centre into the kart's axes, clamp to the half sizes, and the difference gives normal and depth. If the centre is inside the box, push out through the nearest face. Checked against brute force: error under 0.001 m. [M]
- **Kart and arena:** each wheel asks D for ride height; eight small corner spheres stop the body. A corner sample can miss a post that meets the middle of a side, so also test the kart's centre-line capsule against posts and bar.
- **Kart and kart:** a capsule along each kart (radius 0.6 m, half segment 0.4 m), using closest points of two segments. One contact, no edge cases, and the same answer whichever kart is tested first. Full box against box needs up to 15 axes plus contact clipping, which is not worth it here. Checked: error under 0.001 m. [M]

#### Stopping a fast ball from tunnelling

- The arena is safe by construction: D is signed, so a ball that is past a wall still knows the way back. Thin posts and karts are the risk.
- Ball against kart, head-on at 90 m/s closing speed: at 30 Hz, 27% of hits were pushed out of the wrong side; at 60 and 120 Hz, none. [M] Use 120 Hz for margin.
- For anything faster, step by free distance: move at most `(D - r) / 1.15 / speed`, then test. 1.15 covers the 1.13 slope above.
- Engines do the same job by sweeping shapes to a time of impact and by sub-stepping. [P] https://box2d.org/documentation/md_simulation.html
- Run physics at a fixed step, keep leftover time, blend the last two states for drawing, and cap a long frame. [P] https://gafferongames.com/post/fix_your_timestep/
- A 120 Hz physics rate for the reference game appears only in third-party notes on a 2018 conference talk. [U] Talk: https://www.gdcvault.com/play/1024972/

#### Driving up walls

At 30 m/s on a 4.5 m curve the kart turns at 6.7 rad/s, takes 0.24 s to go from floor to wall, and is pressed on at 200 m/s^2 (v^2/r). [M] So:
- Turn the kart's up axis toward the surface normal fast enough to follow: a rate of about 15 to 20 per second.
- Average the normals under the front and rear wheels, so it starts to pitch before the middle arrives.
- Remove only the velocity going into the surface. Do not rescale speed.
- Pull toward the surface while the wheels touch, and let go below a minimum speed, so a slow kart falls off a wall.
- Smooth the camera separately.

#### Nets and canopy

Let the goal's sides, roof and back absorb nearly all the speed, and move the net only in the drawing. Same for the canopy: a gentle downward return reads better than a hard bounce off empty sky.

### 8.6 Custom solver or a library

Sizes measured from the CDN, brotli-compressed. [M] three.js 0.180 minified is 66 KB on the same measure.

| Option | Version | Download | No build step | Determinism | Fast objects |
|---|---|---|---|---|---|
| Custom | - | a few KB | yes | ours to keep, see below | section 5 |
| Rapier (`rapier3d-compat`) | 0.21.0, Sep 2026 | 1196 KB | yes; wasm is embedded, needs an async init | documented as identical across browsers and processors | swept tests built in, but the automatic one skips triangle meshes |
| Jolt JS (`wasm-compat`) | 1.1.2, Nov 2026 | 630 KB | yes; ES module | same binary and same call order; a cross-platform build option costs about 8% | swept motion option |
| cannon-es | 0.20.0, Aug 2022 | 61 KB unminified | yes; plain ES module | nothing documented | nothing documented |

Sources [P]: https://rapier.rs/docs/user_guides/javascript/determinism , https://rapier.rs/docs/user_guides/javascript/rigid_bodies , https://rapier.rs/docs/user_guides/javascript/getting_started_js , https://github.com/jrouwe/JoltPhysics.js , https://jrouwe.github.io/JoltPhysics/ , https://pmndrs.github.io/cannon-es/docs/ , https://github.com/pmndrs/cannon-es , version dates from https://registry.npmjs.org

- cannon-es lists box against triangle mesh as still to do, so karts could not touch a meshed curved arena.
- Rapier and Jolt would work, but both need the curves as triangles, which gives bumpy normals where the exact formula is smooth.
- Whether the published Jolt JS package turns on the cross-platform option was not confirmed. [U]

**Choose the custom solver.** The scene has one ball, a handful of karts and one fixed shape, and the kart physics is already hand-written. Look at Rapier again only if the mode gains stacks of loose objects or joints.

**For later multiplayer:** the JavaScript standard leaves `Math.hypot`, `sin`, `cos`, `atan2`, `exp` and `pow` not precisely specified, so browsers may differ in the last digits. `Math.sqrt` is not on that list. [P] https://tc39.es/ecma262/multipage/numbers-and-dates.html . In physics code write `Math.sqrt(a*a + b*b)` instead of `Math.hypot`, which `mudd-pitch.js` uses now. An authoritative server avoids depending on this at all.

### 8.7 Contact step

```text
every 1/120 s:
  apply forces to ball and karts
  for each body:
    time = 1/120
    repeat up to 8 times while time remains:
      free = clearance(body) - radius
      dt = min(time, max(free, radius/4) / 1.15 / speed)    # last pass uses all of time
      move by dt
      if clearance < radius:
        push out along the normal by the overlap
        if moving into the surface: reflect that part, apply friction to the rest
  for each kart near the ball: closest point on box -> push apart by mass -> impulse
  for each pair of karts: closest points of centre lines -> push apart -> impulse
  test ball and karts against the arena once more    # a push must not leave anyone in a wall
  goal if the whole ball is past the line
```

Always process karts in a fixed order (by id), so replays and any later server agree.

### 8.8 Could not confirm

- The original wording of the 2017 arena post, the transparency post and the Destructoid interview: those pages refused direct reading.
- The conference talk itself: captions were unavailable.
- Sizes of the retired arena layouts, and any developer reason for curved walls.
- Speed on a real phone.
