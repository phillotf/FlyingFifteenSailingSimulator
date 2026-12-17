# FlyingFifteenSailingSimulator
Sail FF15

A 3D race lesson for the Flying Fifteen on an inland lake. Sail as helm, crew or both against three rival boats, with live comments, a leg window and a level indicator.

## Play

Download `index.html` and open it in Chrome or Edge. It is one file and needs nothing installed. Without internet it still works, only with a plainer font.

## Controls

| Action | Flight stick (T.Flight Hotas X) | Keyboard |
|---|---|---|
| Steer | Stick left and right | Left and right arrows |
| Your weight | Stick back sits out, forward comes in | A and D |
| Main sheet | Throttle forward lets out, back pulls in | W out, S in |
| Fok sheet | Throttle rocker or stick twist | Up out, down in |
| Tack or gybe | Trigger | T |
| Fok to windward | L1 | B |
| Change view | R3 | V |
| Pause | ST | P |
| Look around | Hat | |

Touch and mouse controls are on the screen when no flight stick is connected. Set the switch on the stick's base to PC before plugging it in. Open **Flight stick** in the simulator to test, swap or change any control.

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
