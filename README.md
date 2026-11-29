# Location Tracer

[https://mr-tron.github.io/location-tracer/](https://mr-tron.github.io/location-tracer/)

With macOS Appearance set to **Auto**, the timing of light and dark mode can reveal where dawn and dusk occur. Location Tracer compares those times with the Sun’s position to estimate your location.

## Observations

The page reads `prefers-color-scheme` when opened and once per minute while running. It stores the theme and timestamp in `localStorage` and records each observed switch immediately. Revisiting adds a sample even if the theme stayed the same. A visit after sunset establishes that the theme was dark when you returned. Keeping the page open through sunset can also capture when it switched.

## Solar geometry

For each timestamp, the model estimates the **subsolar point**, where the Sun is directly overhead. Its latitude δ is the Sun’s declination. Its east longitude λₛ is the Sun’s right ascension minus Greenwich sidereal time. At a candidate latitude φ and east longitude λ, solar altitude *h* satisfies

```text
sin h = sin φ sin δ + cos φ cos δ cos(λ − λₛ)
```

The model assumes macOS switches appearance at **h = −3°**. A light sample favors locations above that threshold and a dark sample favors locations below it. A switch to dark mode picks out the evening side of the twilight curve. A switch to light mode picks out the morning side.

Earth rotates about 1° in four minutes, so switch timing helps constrain longitude. The interval from dawn to dusk also helps constrain latitude because day length varies with latitude and season. Near an equinox, many latitudes have similar day lengths. At high latitudes, the Sun can stay on one side of the threshold all day.

## Map score

Each sample allows a **±10 km** margin around the twilight curve. Beyond the margin on the inconsistent side, its penalty rises from 0 to 1 over the next 100 km. Sample penalties combine as `2^(−sum of penalties)`: each full mismatch halves the score.

For an observed switch, the model also compares its time with the predicted dawn or dusk. A timing error of *m* minutes outside the margin multiplies the score by `0.5 + 0.5 / (1 + (m / 10)²)`. A ten-minute miss gives a factor of 0.75.

Stronger shading means closer agreement. The outline marks a score of 0.5. These scores have no calibrated probability interpretation. Consecutive samples are correlated, and the model assumes one stationary observer. Travel, manual switches, or delayed theme changes can shift the estimate.

## Privacy

Theme timing is visible without geolocation permission and remains visible through a VPN. A site could log switches over several days and associate the inferred region with an account.

This demo computes the map in your browser and keeps observations on your device. The host receives ordinary page requests, including your connecting IP address. Scripts on the same origin or someone with access to your browser profile could read the stored history.

Close the page to stop recording. Clear its site data to erase the history. Choosing a fixed Light or Dark appearance removes the automatic twilight signal across sites.
