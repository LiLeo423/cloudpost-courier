# cloudpost-courier

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/LiLeo423/cloudpost-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/LiLeo423/cloudpost-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Cloudpost Courier is a little mail-plane flight game that runs in the browser with no build step and no libraries — one valley, one aeroplane, and the post must get through. Fly a line of golden rings in order, then land back on the home strip and have the arrival judged. Three sorties: Valley Circuit (six rings, calm air, learn the valley), Storm Post (eight rings in a crosswind against a tight fuel gauge), and Dusk Delivery (five rings at last light, one of them low over the river). The flight model is honest about the things that matter: throttle discipline, the stall, banked turns, fuel that burns faster the harder the engine works, damage that is remembered, and landings that bounce if you arrive too fast or too steep. Instruments are all live: compass, altitude, airspeed, vertical speed, artificial horizon, throttle, fuel, damage and warning lamps, with PAPI lights on the final approach.

To play: `node serve.ts`, then open http://localhost:8080 in a desktop browser — or just open `game/index.html`. Controls: W/S throttle, ArrowDown climb, ArrowUp descend, ArrowLeft/ArrowRight bank, A/D rudder, B brake, P pause, M mute; the mouse steers while held down.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=37aky547&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
