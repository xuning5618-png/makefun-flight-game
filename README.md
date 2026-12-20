# SKYLANCE 3D: Aurora Squadron — Pseudo-3D Flight Shooter
[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/xuning5618-png/makefun-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/xuning5618-png/makefun-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Three skies. Five hunters. One lance against the storm.**

> **v3 — 3D Aurora Overdrive:** a real-time pseudo-3D projection layer
> (pinhole camera, `game/src/three.js`) under the dogfights — a
> perspective terrain deck streaming toward the viewer with runway
> edge lights, faceted two-tone mountain ranges with snow caps and
> aurora rim light flanking the corridor, glowing light gates with
> orbiting beacons to thread through, radial star streaks for FOV
> speed feel, and projected aircraft shadows with altitude tethers.
> The camera sways against your ship as you bank. Still zero
> libraries, zero assets — every vertex is projected in code.
>
> **v2 — Aurora Overdrive update:** a cinematic title screen (gradient
> masthead, aurora curtains with hanging light rays, hero-ship close-up
> with light-ray halo and contrails), layered explosions (flash core,
> spark streaks, tumbling debris, smoke, double shockwaves, hit-stop on
> big kills), detailed aircraft (hard outlines, panel lines, twin
> afterburners with mach diamonds, enemy exhaust flames and glowing
> cores), pop-in score floaters with chain callouts, a pulsing
> step-by-step flight coach, and deeper synthesized audio (explosion
> crack/body/sub layers, debris crackle, chain arpeggios, kick-and-hat
> drive under the soundtrack).
SKYLANCE is a complete vertical flight shooter that runs offline in a
desktop or mobile browser. You pilot the last Aurora Squadron
interceptor up through the Dawn Coast, the Storm Stratosphere and the
Aurora Core. Your guns fire on their own — your job is the flying:
threading bullet patterns with a hit core far smaller than your wings,
barrel-rolling through walls of fire, grazing shots for bonus points,
and keeping the kill chain alive up to a ×8 multiplier. Everything is
drawn procedurally with Canvas (three parallax sky layers, aurora
ribbons, vector aircraft, particles and shockwaves) and every sound is
synthesized with WebAudio. No libraries, no network calls, no image or
audio files.

![SKYLANCE title screen](screenshots/1-title.jpg)
![Dogfight over the Dawn Coast](screenshots/2-battle.jpg)
![The Aurora Sovereign, phase two](screenshots/3-boss.jpg)
![Aurora restored](screenshots/4-victory.jpg)

## The signature mechanic: roll, graze, chain

Three systems feed each other. **Barrel roll** (Shift or tap) gives a
burst of speed with invincibility frames, so the correct answer to a
bullet wall is often *through* it. **Grazing** — letting enemy bullets
shave past your tiny white hit core — pays bonus points for flying
dangerously. And every kill refreshes the **chain timer**: keep killing
and the score multiplier climbs ×1 → ×2 → ×3 … → ×8, but take a hit
and it collapses to nothing. Aggressive flying is literally worth
eight times more than safe flying.

## How to play

- **Fly**: WASD / arrow keys, or drag with mouse or finger (the ship
  rides above your finger so it is never hidden). Guns auto-fire.
  Hold **Z** for precision slow-flight.
- **Barrel roll**: **Shift** or tap — i-frames included, short cooldown
  shown bottom-right.
- **Nova bomb**: **Space / X** — clears every bullet on screen (each
  one pays points) and mauls everything alive.
- **Pause** with P / Esc, **mute** with M.
- **Pickups**: **P** weapon up (five levels, from single bolt to a
  seven-way lance fan), **S** aegis shield, **W** wingman (up to two),
  **B** bomb, **+** extra ship. Pickups drift toward you.
- **Stages**: three scripted skies of wave formations, each ending in
  a dreadnought boss with a health bar and a **phase-2 pattern swap at
  half health**. Clear a stage and draft one of three permanent
  upgrades (cannons, thrusters, tractor array, chain capacitor…)
  before climbing to the next sky.
- **Enemies**: sine-weaving Weavers, telegraphed diving Lancers,
  armoured Bulwark turrets, homing Ember kamikazes, and elite Aces
  that strafe and fire three-way spreads.
- You have **3 ships**; a hit costs one, drops your weapon a level and
  resets the chain, but respawn clears the sky so recovery is fair.
  Best score and unlocked stages persist in `localStorage`.

## Under the hood

Pure Canvas 2D + WebAudio, zero dependencies, zero network. The code
is layered `data → engine → render/audio → main` under `game/src/`:
declarative stage/wave/boss data, a fixed-step simulation (identical
bullet patterns at any refresh rate), a procedural renderer with
three-layer parallax (starfield, cloud sea, ridge silhouettes), speed
lines, engine flames, damage floaters and screen shake, and a
synthesized soundtrack that intensifies during boss fights. A
`window.__game` surface and `?scene=showcase&kind=battle|boss|victory`
deep links expose live scenes for automated playtests and screenshots.

## Run it

```sh
node serve.ts          # http://localhost:8102/
node main.ts           # build the make.fun dossier into ./out
```

MIT licensed. Original code, art and sound — built for the make.fun
flight-game bounty. First flight includes a three-step on-screen
flight coach (move → roll → bomb, with key caps and step dots) that
retires itself once you have done each move; stage select, help, pause
and results screens are all reachable by mouse, touch and keyboard.
