# FlyingFifteenSailingSimulator
Sail FF15

A 3D race lesson for the Flying Fifteen on an inland lake. Sail as helm, crew or both against three rival boats, with live comments, a leg window and a level indicator.

Version 4, 17 December 2026. The version is also shown at the bottom of the start screen.

## Play

Open https://phillotf.github.io/FlyingFifteenSailingSimulator/ in Chrome or Edge.

To sail without internet, download `index.html` and open that instead. It is one file and needs nothing installed. Only the font looks plainer offline.

## Controls

| Action | Flight stick, standard setup (T.Flight Hotas X) | Keyboard |
|---|---|---|
| Steer | Stick left and right | Left and right arrows |
| Your weight | Little top stick left and right, or stick back to sit out and forward to come in | A and D |
| Main sheet | Throttle, full range: forward lets out, back pulls in | W out, S in |
| Fok sheet | Button 6 in, button 8 out. It stays where you leave it | Up out, down in |
| Tack or gybe | Button 1 (trigger) | T |
| Fok to windward | Button 2 | B |
| Change view | Button 3 | V |
| Crew trims the fok | Button 4 | |
| Light, clean or full view | Button 5 | H |
| Menu | Button 11 | |
| Pause | Button 12 | P |

Touch and mouse controls are on the screen when no flight stick is connected.

### Set up your flight stick

Set the switch on the stick's base to PC before plugging it in. The first time it connects, the simulator asks you to move each control once and learns the full range of the throttle. Open **Menu**, then **Flight stick**, to change any control or how sensitive it is.

Your setup is saved in the browser for this web address. It stays after you close the page, and after the simulator is updated. Another browser or computer needs its own setup, or you can copy the settings across from the **Flight stick** page.

## Change the simulator

`index.html` is built from the `src` folder. Edit the files there, then run:

    python src/build.py

| File | What is in it |
|---|---|
| `src/sim.js` | Boat physics, wind and the lake |
| `src/race.js` | Course, rival boats and race rules |
| `src/gfx.js` | Water, sky, trees, boats and cameras |
| `src/app.js` | Controls, lesson, comments, sound and instruments |
| `src/page.html` | Layout and styles |
| `src/assets` | Pictures and the sailors |

The lake and course are made up. This is not a chart of a real lake.

Other people's work used here is listed in `THIRD_PARTY_LICENSES.md`.
