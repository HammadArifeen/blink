# Blink

A booth game about reading your opponent. You get one look at a squad, the lights go out, and you trap them where you think they will be. Every squad has a habit. Learn it before the match ends.

This is the detailed guide. For an overview, see the [main README](../README.md).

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
3. **Act.** There is one gesture for each move:
   - **Hold** to set a trap. You have three. A trap shrinks as you hold, and small ones pay up to five times more.
   - **Swipe** across a bridge to shut it, once a round, from round two. Whoever runs into the gate knocks, turns back and takes the shortest way round.
   - **Tap** to light a flare, once a round, from round three. You see whoever is there, but they bolt ahead.
4. **Lights on.** The round replays with trails, then your traps close. Catch three of five to win the round.

First-time players get a short hands-on practice, which they can skip. There are six rounds, with a side switch at half time. In the last round the squad may break its habit.

Small maps of earlier rounds stay on screen, so players can look for the pattern as they would when reviewing a recorded match. The results show when they had the habit, and how many runners they would have caught by trusting the glimpse.

Saved scores keep the whole run. Press **Duel** beside a score to face the same match, with that player's traps shown after each round.

**Two players** starts *Duel in the dark*. One person steers the squad with the keyboard and the other sets traps with the mouse. They swap after three rounds. It needs both a keyboard and a mouse, and duel scores don't go on the scoreboard.

On your own, you can play with a mouse, a touch screen or a keyboard: arrow keys or WASD to aim, hold Space or Enter to trap, tap it for a flare, and G to shut the bridge under the cursor. On a phone held upright, the map turns so the squad runs up the screen, and a magnifier shows what your finger covers.

## Make a squad

After a match, players can build a squad for the next person to read. They choose where it goes and what it does in the dark, which gives 15 habits, then how it looks. Names come from a word list, so nothing rude reaches a public screen.

The squad joins the menu and counts how many players it fools. A player is fooled when they win fewer than three of the six rounds. Only a first meeting counts, because after that the player knows the habit. The menu holds nine; when it is full, the squad that fooled the fewest makes room.

## At a booth

Open `/?screen=board` in a second window of the same browser and drag it to another monitor. It shows the best scores for every squad and the players' squads that fooled the most people. It announces new scores and squads, offline.

While somebody plays, that screen becomes a live view for the crowd, who can see the squad in the dark. Turn it so the player cannot see it. In a two-player duel, neither player should. After 30 seconds without input on the menu, the game plays itself, silently, until somebody presses the screen. Results and practice return to the menu after 45 seconds. Either way the next player starts fresh, with the practice offered again. If somebody is already waiting, press **New player** on the menu.

## Code

| File | What it does |
|---|---|
| `src/game/squads.ts` | The nine squads and their habits. Add content here. |
| `src/game/custom.ts` | Turns a player's choices into a squad. |
| `src/game/maps.ts` | Maps and routes. |
| `src/game/sim.ts` | Movement and scoring. Positions depend only on the seed and the time. |
| `src/game/bots.ts` | Scripted players for balancing, and the sample ghost. |
| `src/game/match.ts` | The phases of a match. |
| `src/game/steer.ts` | Movement of a squad that a person steers, and the duel's rounds. |
| `src/game/upright.ts` | Turns the picture for phones. The match itself doesn't change. |
| `src/game/lesson.ts` | The practice rounds. |
| `src/game/tools.ts` | What a gate and a flare do to a round. |
| `src/game/read.ts` | Works out how well the player read the squad. |
| `src/game/autoplay.ts` | Plays the demo. |
| `src/game/live.ts` | Sends the match to the crowd's screen and rebuilds it there. |
| `src/game/shapes.ts`, `buddy.ts` | The characters. |
| `src/game/render.ts`, `sky.ts`, `sound.ts` | Drawing and sound. |
| `src/ui/` | Menu, match, results and scoreboard screens. |

## Check it

```
npm test
node tests/balance.report.ts hookshot
```

The report compares a player who believes the glimpse with one who has learned the habit.
