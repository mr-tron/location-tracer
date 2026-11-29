# Location Tracer

A browser can learn something about your location from a single preference exposed to websites: whether you use light or dark mode. On a Mac with **Appearance** set to **Auto**, a switch near dawn or dusk gives the page a timestamp it can compare with twilight around the world. This static demo plots how well each location agrees with the observations made in your browser.

## What the browser records

On opening the page and once per minute while it runs, the browser reads `prefers-color-scheme`. Each sample pairs a Unix timestamp in milliseconds with the light or dark state. A change notification records the new state immediately and marks the observation as a switch. An ordinary sample still contributes evidence if the theme has stayed the same.

Records persist in `localStorage` between visits. If you close the page during twilight and return in dark mode, the new observation says it was dark when you returned. Only a switch witnessed by the page supplies a transition time. Sleep and background-tab throttling can leave gaps.

## From a timestamp to a region

At any instant there is a **subsolar point**, the place on Earth where the Sun is directly overhead. The code estimates its latitude from the Sun’s declination and its east longitude from the Sun’s right ascension minus Greenwich sidereal time. It uses UTC timestamps, so changing the time zone used to display a timestamp leaves the geometry unchanged.

For a candidate latitude φ and east longitude λ, let δ and λₛ be the latitude and longitude of the subsolar point. On a spherical Earth, the angular distance *z* between those two points gives the solar altitude *h*:

```text
cos z = sin φ sin δ + cos φ cos δ cos(λ − λₛ)
h = 90° − z
```

The geometric day–night boundary has h = 0°. The demo models the appearance switch at **h = −3°**, when the Sun is just below the horizon. This is an assumption about automatic appearance timing. The corresponding curve is a small circle 93° from the subsolar point. A light sample favors its sunward side, a dark sample its other side.

**Why several visits help.** A dark sample at 20:00 UTC leaves a large region consistent with the observation. A switch to dark mode at that same instant adds a narrower constraint: the location should be near the *evening* part of the twilight curve. A later switch to light mode selects a *morning* curve. Their overlap can narrow the estimate. Earth turns roughly 15° per hour, so four minutes of timing offset correspond to about one degree of longitude at a fixed latitude. That degree spans about 111 km at the equator and 56 km at 60° latitude.

Latitude affects the length of daylight. Away from the equinoxes, the interval between morning and evening twilight can help distinguish latitudes. Near an equinox that interval is similar across many latitudes. At high latitudes the Sun can stay above or below the modeled threshold all day, leaving no daily crossing to time.

## How the map weighs the evidence

- **Theme samples.** The model allows a 10 km margin on either side of the twilight curve. It converts surface distance to an angle using Earth’s mean radius of 6,371.0088 km. A consistent sample has penalty 0. Beyond the margin on the inconsistent side, the penalty increases linearly in cos *z* across the next 100 km and saturates at 1. The combined sample weight is **2 raised to the negative sum of the penalties**. One fully inconsistent minute halves the weight.
- **Observed switches.** At each latitude, the code solves the altitude equation for the longitude of the morning or evening crossing. It converts longitude offset outside the ±10 km band into minutes and wraps it to the nearest daily crossing. For an absolute timing error of *m* minutes outside the band, the switch multiplies the weight by **0.5 + 0.5 / (1 + (m / 10)²)**. An in-band switch gives a factor of 1, a ten-minute miss gives 0.75, and a latitude with no crossing gets 0.5.
- **Reading the result.** Stronger shading means better agreement across observations. The outline marks a weight of 0.5 on a scale whose best possible score is 1. The weights are heuristic and unnormalized. A 0.5 contour carries no claim of 50% probability, and the 10 km margin describes the model boundary rather than the accuracy of a position fix.

Adjacent minute samples are highly correlated. A long run can suppress a region sharply even though every sample reflects the same theme setting. Manual switches, a fixed schedule, browser overrides, delayed appearance changes, or travel during collection can all produce a convincing-looking estimate in the wrong place. The model evaluates the entire history against a single stationary location. See the [observation collector](web/observations.js) and [solar and map calculations](web/map.js).

## Privacy implications

**A location permission prompt is unnecessary for this inference.** A page can observe the preferred color scheme to style its interface. If that preference follows local daylight, its timing also carries geographic information. A page that witnesses several dawns or dusks can learn more than one that sees a single dark-mode visit. A VPN changes the IP address visible to a site but leaves this browser signal intact.

**What leaves the device here.** The shipped page loads its static files and calculates the map locally. It contains no observation upload or analytics code and makes no geolocation request. The hosting provider still receives ordinary requests for the site, including the connecting IP address. A different implementation could send the same observations to a server and associate them with an account or browsing history.

**What persists.** Someone with access to your browser profile, or code running on the same web origin, may be able to read the timestamps and theme states and reconstruct the map. GitHub Pages projects under the same scheme and hostname share an origin even when their URL paths differ. A screenshot of the map can also disclose the inferred region.

**How to limit exposure.** Close the page to stop collection. To remove the stored history, close its tabs and clear site data for its origin in your browser settings. To remove the twilight timing signal on other sites as well, choose a fixed Light or Dark appearance instead of Auto.

## Run locally

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory web`, then open [localhost:8000](http://localhost:8000/). Python only serves the static files. All observations and calculations stay in the browser.

## Publish on GitHub Pages

1. In the repository, open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the source.
2. Open **Actions → Publish site → Run workflow**, select **main**, and run it. Subsequent pushes to main trigger publication automatically.
3. After the workflow succeeds, open the site link under **Settings → Pages**. The default project URL is [mr-tron.github.io/location-tracer/](https://mr-tron.github.io/location-tracer/).

The [publishing workflow](.github/workflows/pages.yml) uploads the contents of `web/` as the site root. See [GitHub’s publishing-source instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
