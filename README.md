# Blink

**One look, then the lights go out. Trap them where they'll be.**

**[Play it in your browser](https://hammadarifeen.github.io/blink/)**, with the sound on.

Blink is a booth game about reading your opponent. You see a squad for about a second. Then it goes dark, they keep moving, and you have to trap them where you think they will be. You can also shut a bridge to turn them back, or light a flare to find them. Every squad has a habit. Learn it before the match ends.

![A round in the dark: a flare shows the squad for a moment, next to a shut bridge and a trap being set. Notes from earlier rounds are on the left](docs/match.jpg)

Made for the Event Mini Game category of the Cloud9 x JetBrains Sky's the Limit Hackathon 2026. This project is not endorsed by Cloud9 or JetBrains. All names, characters, maps and sounds are original.

## Why it works at a booth

- **Quick.** A match takes about 70 seconds. First-time players get a short hands-on practice, which they can skip.
- **Fun to watch.** A second screen shows the crowd where the squad is in the dark. The player can't see it.
- **Runs itself.** It plays a demo when nobody is there, resets between players and needs no internet connection once loaded.
- **Two can play.** In *Duel in the dark*, one person steers a squad that neither player can see, and the other hunts it. After three rounds they swap. Their phones can be the controllers, so the runner sees the squad and nobody else does.
- **Keeps growing.** Players build their own squads for the next person to read, and the scoreboard counts who they fooled.

![A duel with phones: the squad shows only on the phone of the player steering it, not on the big screen or the hunter's phone](docs/duel.jpg)

![The crowd's screen: they can see the squad, the player cannot](docs/crowd.jpg)

## Run it

You need [Node.js](https://nodejs.org). It was built and tested with version 26.

```
cd web
npm install
npm run dev
```

In WebStorm, open this folder and run **Play Blink**. **Check everything** runs the tests, lint and build together. Both are in [`.run`](.run).

To play a duel with two phones, [open the game](https://hammadarifeen.github.io/blink/) on a computer, choose **Two players** and scan the code. To do it without internet, put the computer and both phones on the same Wi-Fi and run **Play Blink with phones** in WebStorm, or `npm run booth`.

For the second screen, choose **Open the scoreboard screen** on the menu and drag that window to another monitor.

## Read more

- [How the game works, booth setup and code guide](web/README.md)
- [How it was built, including the AI's part](AI_SHOWCASE.md)
- [Who decided what](web/DECISIONS.md)

## Licence

The code is under the [MIT licence](LICENSE). The bundled Archivo font is under the [SIL Open Font License](web/public/archivo-font-license.txt).
