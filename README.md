# Force of Freedom

A Flying Fifteen sailing game.

A 3D race lesson for the Flying Fifteen on Lake 16 at South Cerney, on board Force of Freedom, 3366. Sail as helm, crew or both against three rival boats, with live comments, a leg window and a level indicator.

Version 16, 17 December 2026. The version is also shown at the bottom of the start screen.

## Play

Open https://phillotf.github.io/FlyingFifteenSailingSimulator/ in Chrome or Edge.

To sail without internet, download `index.html` and open that instead. It is one file and needs nothing installed. Only the font looks plainer offline.

## Evening on the Avon

A second, relaxed scenario: a solo evening sail on the River Avon by Eckington Bridge at sunset, in a gaff-rigged Skipper 14 with a blue hull and a red sail. There is only the main sail and no crew, and there is no race. Narrowboats, a motor cruiser, kayaks, a canoe and paddleboarders keep to their side of the river. Swans, ducks, a heron, swallows and passing geese are on the water and in the sky.

Press **River Avon** on the start screen to go there, and **Lake 16, racing** to come back. The game remembers the last place you sailed. You can also open the river directly with `?world=river` at the end of the address.

The bridge is too low for the mast, so the river is open from the bridge up to the boom above Eckington Weir, about 1.3 km. Against the 8 knot wind it takes about 12 minutes to reach the weir, and far less to drift back down. The river is slow, flowing west at about 0.2 metres per second, fastest in the middle. The shape of the river is drawn to look like the real place, not traced from a map.

## Controls

| Action | Flight stick, standard setup (T.Flight Hotas X) | Keyboard |
|---|---|---|
| Steer | Stick left and right | Left and right arrows |
| Your weight left or right | Little top stick left or right | A and D |
| Your weight to the middle | Little top stick down | X |
| Main sheet | Throttle, full range: forward lets out, back pulls in | W out, S in |
| Fok sheet | Buttons 5, 6 and 9 in, buttons 7, 8 and 10 out. It stops and stays in the green | Up out, down in |
| Tack or gybe | Button 1 (trigger) | T |
| Talk to the crew, or call to another boat | Button 4 | C |
| Fok to windward | Button 2 | B |
| Change camera | Button 3. Hold it to go back to the first camera | V, or 1 to 9 and 0 for one camera |
| Telltale window: fok, main, mast arrow, hidden | Little top stick up | I |
| Light, clean or full view | Not set | H |
| Menu | Button 11 | |
| Pause | Button 12 | P |
| Look around | Twist the stick | Q and E, or drag the picture |

Touch and mouse controls are on the screen when no flight stick is connected.

### Set up your flight stick

Set the switch on the stick's base to PC before plugging it in, then press the trigger. It works straight away. Move the throttle fully forward and fully back once, and the simulator learns its range.

To change a control, open **Flight stick** from the start screen or the menu, press **Change** beside it, then press the button or move the control you want. **Swap** turns it the other way round.

Changes are saved in the browser for this web address, and they stay after the simulator is updated. Your last choices on the start screen are kept too, and the big button starts what you played last.

### Balance and steering

- There are three places on each side: sitting, leaning out and hanging. Each push on the little stick moves both men one place, and they stay there until you move them. Hold it to go all the way out. Push down for the middle. The green frame under the balance gauge shows the best place.
- In automatic tacks and gybes you both cross over by yourselves, also when you steer through the turn with the stick.
- Let go of the stick and the boat stops turning and holds its course. Let go half way through a tack and it finishes the tack.
- Stopped head to wind? Steer left or right. The crew holds the fok out to windward and trims the sails until you are moving.

**Easy handling** can be switched off in the menu under **Help**.

### The way to the next buoy

The orange sign at the top tells you what to do now, such as **Tack in 40 m**, **Turn left 25°** or **Go round it**. Its big arrow is the course to steer and the small dot is the buoy. Orange arrows on the water show the same way, with the place to tack marked. The next buoy glows and has its number above it. Leave it on your left. You can switch the arrows on the water off in the menu under **Help**.

### Telltales (icki)

A window shows the telltales on your sails close up and says what they mean. Red threads are on the left side of the sail, green on the right, and the far one shows faintly through the cloth.

| You see | Do this |
|---|---|
| Both stream back | Nothing, the fok is right |
| The near one jumps | Pull the fok in, or turn away from the wind |
| The far one flutters | Let the fok out, or turn towards the wind |
| The threads on the back edge of the main hide behind it | Let the main out |

**Telltales (icki)** on the start screen opens a short lesson. You see each case, put it right yourself, then do a test of five without help.

### Tack and gybe

Choose on the start screen or in the menu:

- **Automatic:** press the trigger. You call it, the crew answers, then the boat turns and you both cross over. Press twice to turn at once.
- **By hand:** press the trigger to call it, steer through the turn yourself and move your weight across.

### Penalty turns

Touch a buoy and you take one turn. Break a right-of-way rule and hit another boat and you take two. A turn is one full circle. Press the tack button and the boat does it, or steer round yourself, always the same way. If you finish without taking your turns you are scored last. Rivals take penalties too. You can switch this off in the menu under **Help**.

### Free sailing

Other boats sail around the lake and yellow buoys are spread over it. Choose how many in the menu under **Free sailing**: none, 2, 5 or 10 boats, and none, 5, 10 or 20 buoys.

### Replay

After each race, press **Watch the replay**. It compares every leg with the best rival and lists the moments that cost you time. Press one to jump to it. On the map your track is green where you gained time and red where you lost it.

### Season

Six races, each with its own wind. First place is 1 point and the fewest points win. From race 4 the worst race of each boat does not count. Points and best times are saved in the browser.

### Cameras

See more or less with the mouse wheel, the + and - keys, or **How much you see** in the menu.

**Camera** goes through eleven views: behind the boat, tiller close up, helm's eyes, crew's eyes, telltales, from the side, from the front, top of the mast, from above, drone, and from the next buoy. In the menu you can pick one directly, or choose which ones the button goes through.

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
| `src/assets` | Pictures, sounds and the sailors |

The outline of the lake was traced from a map picture, so its size and banks are approximate, and there are no depths. Do not use it to find your way. The race course is made up.

Other people's work used here is listed in `THIRD_PARTY_LICENSES.md`.
