[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/markxtime/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/markxtime/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Ashen Banner — Tactics of the Ember Vale

A complete turn-based tactics game in the browser. Five sworn blades —
Bram the knight, Sella the lancer, Wren the archer, Odric the ember mage
and Miren the bell cleric — fight the Ashen warband across three battles:
a river ford to rout, a chained shrine to seize, and the Ashen Captain
himself, who calls reinforcements to his horn. Built for the make.fun
bounty [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

No build step, no network requests, no libraries: serve `game/` with any
static server (or run `node serve.ts`) and open it in desktop Chrome.
All art is drawn in canvas code and every sound is synthesized with
WebAudio — there are no asset files at all.

## How to play

- **Select a hero** — click (blue tiles are movement, red tiles are
  weapon range; the path is previewed as you hover)
- **Move, then act** — Attack, use the hero's ability, Seize, or Wait.
  Clicking a foe in range attacks directly; Esc undoes a move
- **Combat forecast** — hover any enemy before committing: hit %,
  damage, crit chance and their counterattack, with terrain cover
  already counted. A miss tells you why ("pinewood cover!")
- **Keyboard** — arrow keys + Enter for the cursor, Tab cycles heroes,
  E ends the turn, D toggles the enemy danger overlay, H help,
  P/Esc pause, M mute, 1–4 action shortcuts

## The tactics

- **Terrain is a weapon** — pinewood gives +20 evade and +1 DEF, high
  hills +15 hit, forts and the shrine heal their holder, rivers and
  ruined walls block movement (walls also block arrows and spells).
  Movement costs make the front line real: enemies cannot be passed.
- **Five classes, five abilities** — Shield Wall (+4 DEF), Charge
  (+4 damage after riding 3+ tiles), Piercing Shot (ignores cover and
  armour), Fireball (3×3 splash, friendly fire included) and Mend
  (heal 12). Archers cannot shoot adjacent foes — screen them.
- **An enemy that thinks** — the warband scores every reachable tile:
  expected damage, kills, wounded and high-value targets (it hunts
  your cleric), minus counterattack risk and next-turn exposure,
  with a taste for defensive ground. It advances under cover when
  nobody is in reach.
- **A campaign that ends** — three missions with different objectives
  (rout / seize / defeat the boss), par turns, a score and an
  S–C tactician rank each battle, and a campaign tally at the end.
  Fallen heroes return next mission at half health, at a score cost.

## Screenshots

1. Turn 3 at the Ember Ford: Wren's movement and longbow range over
   the bridge fight, combat forecast against the Raider.
2. The title screen, with the five heroes of the banner.
3. Mission III: Odric aims a Fireball at the Captain's honour guard.
4. Victory at the ford: rank, turns, kills and score.

Screenshots are real renders of the game (staged deterministically with
`?shot=play|title|ability|victory&seed=7`, see `game/src/shots.js`).

## Layout

- `game/index.html` — the page; `game/src/` holds one module per job:
  `config` (terrain + class tables), `maps` (the three missions),
  `board` (movement ranges, pathfinding, line of sight), `units`
  (combat maths and forecasts), `ai` (the warband's brain), `render`
  (battlefield and unit silhouettes), `hud` (panel, forecast, screens),
  `input`, `audio` (synthesized sound and music), `shots`, `main`
  (turn flow).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  the output and writes `dossier.json` via `vendor/makefun-game.ts`.
- `serve.ts` — local static server for playing in Chrome.

## License

MIT — see `LICENSE`.
