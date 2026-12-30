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

**Two players** starts *Duel in the dark*. One person steers the squad with the keyboard and the other sets traps with the mouse. They swap after three rounds. Duel scores don't go on the scoreboard.

### Duel with phones

When phones can connect, **Two players** shows a QR code instead. Each player scans it, or opens the address and types the four letters. The shared screen stays dark and each phone becomes a secret controller:

- **The runner's phone** shows their squad in the dark, with buttons to steer. Once a round, they can tap the map to fake a footstep.
- **The hunter's phone** shows the dark map. The gestures are the same as on your own: hold, swipe and tap.

If a phone drops out, the round waits and the code comes back on screen. Scanning again, or just reopening the page, returns the player to their seat. After 25 seconds without them, the game goes back to the menu. **Use a keyboard and mouse instead** is always there as a backup.

Phones can connect in two ways:

- **On the same Wi-Fi, with no internet.** Run `npm run booth`, or **Play Blink with phones** in WebStorm. This computer connects the phones itself. Windows may ask whether Node.js may use the network: allow it on private networks. Some public Wi-Fi keeps devices apart, so bring your own router or a phone's hotspot to an event.
- **From the website.** This needs the small online relay in `relay/worker.ts`, on a free Cloudflare account:
  1. Set `PAGES` in `relay/wrangler.toml` to the website that hosts the game.
  2. Run `npx wrangler deploy --config relay/wrangler.toml` in `web`, and sign in when asked.
  3. In the GitHub repository's settings, add an Actions variable called `VITE_RELAY` with the relay's address, starting with `wss://`. Then run the publish workflow again.

Without either, the game doesn't mention phones. The relay only passes messages between one shared screen and two phones. It stores nothing and asks for no names.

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
| `src/game/hand.ts` | Reads the hunter's gestures on a phone. |
| `src/net/room.ts` | The relay: one shared screen and two phones. The same code runs on Wi-Fi and online. |
| `src/net/host.ts`, `wire.ts`, `link.ts` | Runs a duel from phones, and decides what each phone may know. |
| `relay/` | The relay on this computer and on Cloudflare. |
| `src/ui/` | Menu, match, results and scoreboard screens. |

## Check it

```
npm test
node tests/balance.report.ts hookshot
```

The report compares a player who believes the glimpse with one who has learned the habit.
