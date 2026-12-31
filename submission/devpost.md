# Devpost form, ready to paste

Category: **Category 3, Event Mini Game**

## Name

Blink

## Tagline

One look, then the lights go out. Trap them where they'll be.

## Links

- Repository: https://github.com/HammadArifeen/blink
- Demo: https://hammadarifeen.github.io/blink/
- Video: https://youtu.be/m0u8cMY3hEY
- Bonus prize: https://github.com/HammadArifeen/blink/blob/main/AI_SHOWCASE.md

## Description

**A booth game about reading your opponent.**

You see a squad for about a second. Then the lights go out and they keep moving. You have three traps and about five seconds to put them where the squad will be when the lights come back.

Your eyes won't save you, because every squad has a habit. Redline sprints the moment it goes dark. Hookshot shows you one side and swings to the other. Longshadow sends two runners as bait while the captain slips away. Work out the habit and you start catching them. In the last round, they might break it.

**For the player**

- Six rounds in about 70 seconds, with one gesture for each move and no buttons to learn:
  - **Hold** to set a trap. It shrinks as you hold, and small traps pay up to five times more.
  - **Swipe** across a bridge to shut it. The squad runs into the gate, knocks, and has to go another way.
  - **Tap** to light a flare. You see whoever is there for a moment, but the light makes them bolt.
- A short hands-on practice the first time, which you can skip.
- Notes from earlier rounds stay on screen, so you can look for the pattern.
- The results show when you cracked the habit, and how many you would have caught by trusting the glimpse.
- Mouse, touch or keyboard.

**For the crowd**

- A second screen shows the match live, and the crowd can see the squad in the dark. The player can't. The screen just says "Don't give it away".
- Between matches it is a scoreboard that announces new scores.

**For the next player**

- Build your own squad: choose where it goes and what it does in the dark, then hand over. The scoreboard shows how many people it has fooled.
- Take on any saved run on the same match.

**For two players: Duel in the dark**

- One person steers a squad in the dark. The other hunts it.
- Scan a code and your phones become secret controllers. Only the runner's phone shows the squad, and they can fake a footstep once a round.
- No phones? Share a keyboard and mouse. Neither player can see the squad, and every key makes the same sound, so the runner can bluff.
- Near the end the runner's controls lock, so the hunter gets a fair chance to strike.
- They swap after three rounds. At the end, the game tells each player if they had a habit of their own.

**For the people running the booth**

- Once both screens are open, it needs no internet connection. Phones can join over the booth's own Wi-Fi.
- It resets for the next player when left alone, and plays a silent demo to draw people in.

Nine squads, five maps and 15 player-made habits. All characters, maps and sounds are original.

## Methodology

**The problem.** A booth game has two audiences. The player needs something they understand at once and finish quickly. Everybody in the line needs a reason to stay. Most quick games only serve the first group, and most train one thing: aim or reaction time.

**The approach.** Competitive players also win by reading people: noticing what an opponent always does, then being there first. Teams study recorded matches for exactly this. Blink turns that skill into a 70-second loop: see, predict, check, adjust. Notes from earlier rounds play the part of the recorded match.

**Making sure it teaches the skill.** Two scripted players test every squad over 60 matches. One trusts the glimpse and wins 1.1 of 6 rounds on average. The other uses the habit from round three and wins 3.5. Learning the habit is what wins, not luck or fast hands.

**Making it work for a line of people.** The crowd's screen gives spectators a secret to keep. Player-made squads give people a reason to come back and see who they fooled.

**Making it reliable.** All movement depends only on a seed and the time, so replays, saved runs and the second screen always match. In the two-player mode it also depends on what the runner presses, and the other screens receive that. The hunter's phone is never sent where the squad went until the lights come on, so there is nothing to peek at. A tiny relay passes messages between the screen and the phones, and stores nothing. If a phone drops out, the round waits for it. 52 automated tests cover the rules, the fairness of every habit, the two-player mode, whole duels played from two phones, the demo and the second screen.

## JetBrains tools

**WebStorm 2026.3.2** was used to open and run the project, play the game, and check it. Shared run configurations in the repository start the game (**Play Blink**) and run the tests, lint and build together (**Check everything**).

The code was written with an AI agent, Claude Code, under the entrant's direction. `AI_SHOWCASE.md` and `web/DECISIONS.md` in the repository record who did what.

The agent also made the video. It shows the real game with its own sound, played by a script, with simulated phones and a computer-made voice.

## How to test it

1. Open the demo in a desktop browser with the sound on.
2. Press **Play Redline**. The practice takes about a minute, or choose **Skip practice**.
3. For the crowd's screen, choose **Open the scoreboard screen** on the menu. Keep that window visible in the same browser while you play.
4. After a match, choose **Make your own squad**.
5. With somebody next to you, choose **Two players** on the menu. It takes about two and a half minutes. If a code appears, scan it with two phones. Otherwise, share the keyboard and mouse.

## Built with

TypeScript, React, Canvas, Web Audio, Vite, WebStorm
