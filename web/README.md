# Blink

A booth game about reading your opponent. You get one look at a squad, the lights go out, and you trap them where you think they will be. Every squad has a habit. Learn it before the match ends.

Prototype for the Event Mini Game category of the Cloud9 x JetBrains Sky's the Limit Hackathon 2026. "Blink" is a working title. This project is not endorsed by Cloud9 or JetBrains.

## Run it

```
npm install
npm run dev
```

In WebStorm, open the repository folder and run **Play Blink**. **Check everything** runs the tests, lint and build together.

`npm run build` makes a static site in `dist`. After loading, the game needs no connection: fonts are bundled, sound is synthesised and scores stay on the machine.

## How a match works

1. **Glimpse.** The map lights up for about a second.
2. **Dark.** The squad keeps moving. You hear and see one or two footsteps.
3. **Trap.** You have three. Press to place; hold to make a trap smaller and worth up to five times more.
4. **Lights on.** The round replays with trails, then your traps close. Catch three of five to win the round.

First-time players get a short hands-on practice, which they can skip. There are six rounds, with a side switch at half time. In the last round the squad may break its habit.

Saved scores keep the whole run. Press **Duel** beside a score to face the same match, with that player's traps shown after each round.

## At a booth

Open `/?screen=board` in a second window of the same browser and drag it to another monitor. It shows the best scores for every squad and updates by itself, offline. The game returns to the start, and offers the practice again, after 45 seconds without input.

## Code

| File | What it does |
|---|---|
| `src/game/squads.ts` | The nine squads and their habits. Add content here. |
| `src/game/maps.ts` | Maps and routes. |
| `src/game/sim.ts` | Movement and scoring. Positions depend only on the seed and the time. |
| `src/game/bots.ts` | Scripted players for balancing, and the sample ghost. |
| `src/game/match.ts` | The phases of a match. |
| `src/game/lesson.ts` | The practice rounds. |
| `src/game/shapes.ts`, `buddy.ts` | The characters. |
| `src/game/render.ts`, `sound.ts` | Drawing and sound. |
| `src/ui/` | Menu, match, results and scoreboard screens. |

## Check it

```
npm test
node tests/balance.report.ts hookshot
```

The report compares a player who believes the glimpse with one who has learned the habit.
