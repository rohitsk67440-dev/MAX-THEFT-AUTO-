# MAX THEFT AUTO — Indian City Open-World (BMW M4)

A 100% offline 3D open-world **GTA-style** driving + on-foot game built with vendored Three.js (`vendor/three.min.js`).
The old Horizon Drive island map is replaced by a **5.0 km × 5.0 km Indian city world**: a 6 × 6 city block grid with
Mumbai/Delhi-style buildings, a 8.2 km Ring Road bypass, the NH-48 highway, a village with fields and huts, and an
Arabian-Sea coastline. Cars, car models, camera, HUD, audio and the BMW M4 GT3 EVO are kept from the previous build.

## How to Run
```bash
python3 -m http.server 5173 --bind 127.0.0.1
```
Open `http://127.0.0.1:5173` (landscape recommended on mobile).

## The New Map
| Area | Where | What's there |
|---|---|---|
| City grid | centre, x/z −840…840 | 7 avenues × 7 streets, 6×6 blocks, ~760 buildings, footpaths, street lamps, 64+ pedestrians |
| Downtown | centre blocks | tall towers, India-Gate style arch in the central park |
| Chandni Bazaar | block (0…280, −560…−280) | dense rows of small colourful shops |
| Safehouse | (−150, 150) | job hub / busted respawn point |
| Police HQ | (420, −420) | police station (busted respawn) |
| City Temple | (−420, 420) | stepped shikhara temple |
| Ring Road | 8.2 km loop at ±1000 | the sprint race circuit, 4 speed traps, 3 drift zones |
| NH-48 Highway | x = 0, z −840 → −1350 | city gate arch, speed trap, fast lane to the village |
| Village | centre (0, −1620) | dirt loop + 2 lanes, 58 huts, 7 fields, well, water tank, pond, village temple |
| Coast | z > 1230 and x > 1700 | beach, sea, swimming = reset |

## GTA-Style Gameplay
- **On foot** — press `G` (or the **EXIT** button) to step out of the car. Walk with `WASD` / arrows, hold `Shift` to run,
  press `G` again near the car to get back in. On foot you collide with buildings, lamps and trees.
- **Pedestrians** — 96 instanced NPCs walk the footpaths; they scatter when a car comes at them, and a hit knocks them down
  and raises your **wanted level**.
- **Wanted level** — ★☆☆☆☆ → ★★★★★ (top right). Police cars spawn and chase you; stay still next to them and you are
  **BUSTED** (fine + respawn at the Police HQ). Lose them for 14 s to drop a star; a 1-star heat cools off after 45 s.
- **Jobs** — press `J` (or Menu → Job). Jobs rotate: **Chai Delivery** (₹2500), **Bank Heist** (₹8000, 2 stars, escape to
  the Safehouse) and **Ring Road Sprint** (₹5000, 16 checkpoints). Cash is saved in localStorage.
- **Ring Road Sprint** — `F` or Menu → Sprint Race (same 16-checkpoint race as before).
- **Traffic** — 22 AI cars on the ring road, city avenues/streets, the highway and the village lanes.

## Controls
- **Engine Ignition:** glowing `START` / `STOP` button (or `E`) — the car stays parked until started.
- **Drive:** `WASD` / arrows, or the mobile controls (steer chevrons, `DRIFT`, `NOS`, `BRK`/`GAS` pedals, `EXIT`).
- **Look around:** drag anywhere on the screen (360° orbit camera, auto-recenters while moving).
- **Keys:** `E` ignition · `G` exit / enter car · `J` job · `F` sprint race · `C` camera · `T` sky · `V` car · `R` reset ·
  `L` lights · `M` mute · `P`/`Esc` menu · `H` horn.
- **Top-right bar:** fullscreen, `Cam`, `☰` menu (Sprint Race, Job, Switch Car, Sky, Lights, Sound, Reset Car, Quality, Motion).

## City-driving physics tuning (`js/physics.js`)
Compared with the old highway build the car now turns tighter at low speed, brakes harder and slides less:
- steering: `maxSteer 0.64 → 0.27 rad`, yaw rate `3.05 → 1.55`
- brakes `13.2 m/s²` (was 11.5), lateral grip `12.4` (was 10.4), drift slip clamp `0.30 rad` (was 0.35)
- top speed is geared 10 % shorter for city streets (Nitro still adds 18 %)

## Files
```
index.html            HUD, menus, script tags
style.css             HUD / menu / wanted-stars / mission styles
js/worldData.js       city grid, roads, buildings, colliders, village, terrain, ground queries
js/worldBuilder.js    sky, terrain mesh, ocean, roads, buildings, landmarks, lamps, trees, traffic
js/peds.js            pedestrian NPC system (instanced) + on-foot humanoid
js/police.js          wanted level + police pursuit
js/missions.js        jobs (delivery / heist / sprint) + job marker
js/main.js            game loop, on-foot mode, camera, HUD, radar minimap, save data
js/physics.js         car physics (city tuning)
js/carModel.js        BMW M4 / traffic car meshes (unchanged)
js/textures.js        procedural textures (+ city facade, field textures)
js/audio.js, js/math.js, js/glbLoader.js   unchanged
assets/               bmw_m4_gt3.glb, gangster_2255_driver.glb
vendor/three.min.js   Three.js r160.1 (MIT)
```

## Assets & Credits
- `vendor/three.min.js`: Three.js r160.1 — MIT License.
- `assets/bmw_m4_gt3.glb`, `assets/gangster_2255_driver.glb`: the user-provided models from the previous build.
- Everything else (world, city, pedestrians, police, jobs, textures, audio synth) is original procedural code.
