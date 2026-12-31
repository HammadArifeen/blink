# How Blink was built

One person directed Blink, and an AI agent wrote the code. This page explains who did what, which tools were used, and what we learned. [DECISIONS.md](web/DECISIONS.md) records each decision as it happened.

## Tools and what each one did

| Tool | Used for |
|---|---|
| **WebStorm 2026.3.2** | Opening and running the project, playing the game, and running the tests, lint and build together |
| **Claude Code** | Writing the code, tests and documents, suggesting features, and making the video |

Shared run configurations in [`.run`](.run) give WebStorm one button for each job. **Play Blink** starts the game. **Play Blink with phones** also lets phones on the same Wi-Fi join. **Check everything** runs the tests, lint and build side by side.

## How we worked

1. **The entrant set the direction.** They turned down the first concept as too simple, chose the "squad with habits" version, and asked for polish, real content, a tutorial and more sound.
2. **The agent proposed and built.** Suggestions were logged as the agent's, not the entrant's.
3. **The entrant played the prototype and decided what came next.** The crowd view stayed after we weighed up the risk that people shout out the answer. The squad maker was approved before it was built.

## Problems worth sharing

**Is a habit fair?** A habit has to be learnable, and it has to beat simply trusting your eyes. Two scripted players check this. One believes the glimpse. The other knows the habit from round three. Over 60 matches against each of our nine squads, the first wins 1.1 of 6 rounds on average and the second wins 3.5. The same test covers all 15 habits that players can build.

**Two habits that looked the same.** A test measures how far apart the squads end up under every pair of habits. It failed on two that ended only 40 units apart on average, on a map 1,000 units wide. That is too close to tell apart in play. Changing when they turn back fixed it.

**A second screen with no network.** The crowd's window doesn't receive positions. It receives the match's seed, the round and the time, and works out the same movement itself. A test plays a match with every kind of squad and confirms that both screens agree.

**A scoreboard that only worked when empty.** It looked fine in early checks. Filled with scores for every squad, it ran off the bottom of the screen, where nobody at a booth could scroll. We now test it full.

**A runner who can always dodge.** In the two-player mode, a runner who sees a trap appear can simply turn around. So their keys lock shortly before the lights come on, and both players see that moment marked on the timer. To set the trap sizes, a scripted hunter played against random steering. Wide traps won 81% of rounds, and small ones worth three times as much won 50%.

**Phones that must not know too much.** In a duel with phones, the hunter's phone could give the runner away if it received the squad's position, even without drawing it. So the shared screen removes that before sending, along with which footstep was faked. A test plays a whole duel from two simulated phones and checks every message the hunter gets.

**One server at a time.** WebStorm's **Play Blink** button failed at first because the agent had left its own server running on the same project. The fix was to share the one that WebStorm starts.

**A video on a slow computer.** The agent recorded the real game one frame at a time, so the video stays smooth however long each frame takes. A script plays the matches, the phones are simulated, and the voice is computer-made. In the first take, two rounds had no traps in them. Recording the crowd's window had taken focus from the player's, and the game lets go of a held trap when that happens.

## What the AI could not do

It could not tell us whether the game is fun, or what happens when two real people try to fool each other. Scripted players know the answers, so they prove that the game is fair and nothing more.
