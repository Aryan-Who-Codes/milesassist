# Clearhaul

**Dodge the storm, not the deadline.** Weather-aware truck routing.

**[Open the live app](https://clearhaul-05tu.onrender.com)** and choose "Use an example trip". The free server sleeps when nobody uses it, so the first plan can take a minute.

Enter a trip, a departure time and the load. The app finds three truck routes, looks up the forecast along each one for the hour the truck gets there, rates the risk from Low to No Travel, and recommends a route. The map also shows how the weather around the routes changes over the next 48 hours.

It is a Django REST API and a React + TypeScript page with a MapLibre map. Routes and place search come from TomTom, weather from Open-Meteo, the map from OpenFreeMap, and the satellite photos from the USGS. There is no login and no database.

![A plan from Denver to Salt Lake City: the recommended route, how long it stays calm, and the map with three routes, checkpoints, heatmap and slider](docs/screenshot.png)

## Run it on your computer

You need Python 3.14, Node 24 and a free [TomTom key](https://developer.tomtom.com) that can use the Routing API and the Places API. The weather, the map and the satellite photos need no key.

**1. The API**, in a first terminal.

Windows:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env
# put your TomTom key into .env, then:
.venv\Scripts\python manage.py runserver
```

macOS or Linux:

```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
cp .env.example .env
# put your TomTom key into .env, then:
.venv/bin/python manage.py runserver
```

**2. The page**, in a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:5180 and press "Use an example trip".

### Tests

```bash
cd backend
.venv/bin/python -m pytest         # Windows: .venv\Scripts\python -m pytest
.venv/bin/python -m ruff check .   # Windows: .venv\Scripts\python -m ruff check .

cd ../frontend
npm test
npm run lint
```

The tests never call TomTom or Open-Meteo, so they need no key. GitHub runs all of them on every push. If Vitest on Windows says it "failed to find the runner", open the folder with a capital drive letter (`D:\`, not `d:\`).

## How a plan is made

```mermaid
flowchart LR
    form["Trip form"] --> planner["Django<br>planner.py"]
    planner <-->|"truck routes"| tomtom["TomTom"]
    planner <-->|"hourly forecasts"| meteo["Open-Meteo"]
    planner -->|"routes, ratings and heatmap in one answer"| page["Cards, table and map"]
```

`backend/trips/services` has one file per step, and `planner.py` calls them in this order:

1. **Routes** (`routing.py`). TomTom suggests truck routes for the chosen departure time. If there are fewer than three, the server searches for more: past a point on each side of the first route, and for the shortest road. Those get the badge "Extra option". A route that is 90% the same road as another one is left out. If there really are only one or two ways to go, the app says so.
2. **Checkpoints** (`sampling.py`). One every 10, 25 or 50 miles, plus the start and the end. The arrival times come from TomTom's travel times along the road, not from an average speed.
3. **Weather** (`weather.py`, `forecast.py`). Each checkpoint gets the forecast for the time the truck is there. Wind is read between the two full hours around it. Rain and snow are the total of the hour it falls in.
4. **Risk** (`risk.py`, `summary.py`). The worst of wind, rain and snow counts, after the two load rules.
5. **Recommendation** (`recommendation.py`). Fewest No Travel miles, then fewest Severe miles, fewest High miles, lowest average risk and shortest time. Each point only counts when the ones before it are equal. The reason is written in one sentence.
6. **Heatmap** (`corridor.py`). A grid of squares around the routes, each with its risk for every hour from 0 to 48.

In the frontend, `App.tsx` holds the page, `map/MapController.ts` has everything that touches the map, and `lib/` has small functions without React.

## Risk levels

| | Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- | --- |
| Wind, mph | under 25 | from 25 | from 35 | from 45 | from 55 |
| Rain, in/hr | under 0.10 | from 0.10 | from 0.25 | 0.50 to 1.00 | over 1.00 |
| Snow, in/hr | under 0.5 | from 0.5 | from 1 | 2 to 3 | over 3 |

With more than 40,000 lb, High wind counts as Severe. With more than 30,000 lb, Severe wind counts as No Travel.

## Where the brief left room

| Question | What I did |
| --- | --- |
| What is 34.6 mph, between "25–34" and "35–44"? | The ranges have no gaps. A level starts at its first number, so 34.6 is still Moderate. |
| Rain of exactly 0.25 in/hr is in two rows. | A value on the line gets the higher level. |
| Is the load the cargo or the whole truck? | The cargo. "Over 30,000 lb" means more than 30,000, so exactly 30,000 is not over. |
| Where do No Travel miles rank? | First, before Severe miles. If every route has some, the app says not to go. |
| When does travel time decide? | Only when the weather risk is exactly equal, because the brief puts it last. That is common in calm weather, when every route is Low all the way. When a slower route wins, the app says how much longer it takes. |
| How many miles does a checkpoint stand for? | The road halfway to the checkpoint before and after it. |
| Wind or gusts? | The ratings use steady wind, because the brief says wind speed. Gusts are shown, and the app warns when they reach 45 mph. |
| What if the truck is too heavy? | Over 80,000 lb with cargo, the app warns that this is above the normal US limit and may need a permit. It still plans the trip, because permits exist. |
| Whose clock is the departure time? | The clock at the origin. |
| How heavy is the truck? | The form starts with a typical dry van, 32,000 lb, and a heavy load of 42,000 lb. Everybody passes that step before the first plan, and a forgotten load can only make the ratings stricter. The empty weight can also be cleared. With a weight, TomTom avoids roads with weight limits, and that can change the trip: Chicago to Dallas went from 968 to 1,130 miles with a 74,000 lb truck. |

## Why the slider is smooth

The API sends the risk of all 49 hours at once, one digit per hour and square, so moving the slider needs no request. The slider talks to the map directly instead of going through React, and only the squares whose risk changed are painted again. On a laptop with Intel Iris Xe graphics it stays at 60 frames per second, also with the 209 squares and 889 checkpoints of New York to Los Angeles.

The map can be switched to satellite photos or to dark colours. This only repaints the layers under the routes, so nothing is loaded again. Dark also turns the rest of the page dark, because a white panel next to a dark map would still dazzle at night. The dark colours are one block of variables in `frontend/src/index.css`, and the colours of the risks and the routes stay the same. The base map has no green, orange or red, because those colours mean weather risk here.

The heatmap is made of squares because MapLibre's own heatmap layer shows how close together points are, not how bad they are. Ten calm points next to each other would glow more than one severe one.

## A better time to leave

When the recommended route has any risk, the app looks for a later start with less. The heatmap answer already holds the risk of every square for the next 48 hours, so the page follows each route through its squares, one possible departure hour at a time, and needs no extra request. The first hour with the lowest risk wins, and the faster route when two are equal. When the road is Low already, the app says until when it stays that way. Both are estimates from whole hours, so the tip only offers to plan that time, and the new plan gives the exact rating. The code is in `frontend/src/lib/betterDeparture.ts`.

## Limits

- **Not an offline app.** Without a connection the page says so and keeps the open plan, but it can't plan a new trip or be opened again.
- **No breaks.** Arrival times are driving time only. For more than 11 hours of driving, the app says that the 10-hour break is missing.
- **US only.** With Canada switched on, TomTom put "Cheyenne Way, Ontario" above "Cheyenne, WY".
- **Whole words in the search.** TomTom's geocoder does not complete words: "Chicago" works, "Chica" does not.
- **About 13 days ahead.** The forecast covers 16 days and has to reach past the trip and the 48 hours of the heatmap.
- **Free weather calls.** Open-Meteo allows 10,000 a day and 600 a minute, and counts every point on the map as one. Dallas to Fort Worth costs about 50, Denver to Salt Lake City 125, New York to Los Angeles 380, or 870 with a checkpoint every 10 miles. Answers are kept for an hour. When the limit per minute is reached, the server waits for the next minute instead of giving up.
- **Not for business use as it is.** Open-Meteo's free plan is for non-commercial use, so a real product needs the paid one. It also counts calls by IP address, and apps on Render share theirs, so the limit can come earlier there.
- **One server process.** The caches and the limits per visitor live in its memory. A second one would need a shared cache such as Redis.

## API

| | |
| --- | --- |
| `POST /api/trips/plan/` | Plans a trip. At most 10 a minute and 60 an hour per visitor. |
| `GET /api/places/?q=denver` | Finds up to 5 places. At most 60 a minute and 300 an hour per visitor. |
| `GET /api/health/` | Answers `{"status": "ok"}`. The page calls it to wake a sleeping server. |

```json
{
  "origin": { "label": "Denver, CO", "lat": 39.7385, "lon": -104.9849 },
  "destination": { "label": "Salt Lake City, UT", "lat": 40.7585, "lon": -111.8881 },
  "departure": "2026-12-27T08:00",
  "load_lb": 42000,
  "empty_weight_lb": 32000,
  "interval_miles": 25
}
```

`departure` is the clock time at the origin. `empty_weight_lb` is optional. The answer is described in `frontend/src/api/types.ts`, and a test checks those names against a real answer of the API. An error always looks like `{"error": {"code": "no_route", "message": "..."}}`, with a message that can be shown to the driver.

## Checking the input

Every field is checked twice: in the browser, so the driver sees the problem next to the field, and again on the server, which trusts nothing.

- **Weights** are whole pounds from 0 to 200,000. "42.000" is refused, because reading it as 42 lb would turn off the wind rules for heavy loads.
- **Departure** has to be a real date and time without a time zone, not in the past and within the forecast.
- **Places** have to be picked from the search, so a route always has coordinates. They must be in range, and their names lose control and invisible characters.
- **Links** to a trip go through the same checks as the form. When the departure has passed, the form opens filled in and asks for a new time.
- **Requests** over 10 KB are refused, and so is JSON with NaN or endless nesting.

## Privacy

The TomTom key stays on the server. There are no accounts, no cookies and no tracking. The browser remembers the empty weight, the checkpoint distance and the map style, nothing else. A planned trip is also in the address of the page, after the `#`, so a reload, Back and Forward work and a link can be shared. Browsers don't send that part to any server. A trip that starts at "My location" is left out of the address. TomTom gets the search text and the two places, Open-Meteo gets points along the routes, and OpenFreeMap sees which part of the map is open, as does the USGS when the satellite photos are on. The server log has no visitor addresses and no search texts.

## Deploy on Render

1. Push the repository to GitHub.
2. In Render, choose New → Blueprint and pick the repository. `render.yaml` describes both services.
3. Fill in the three values Render asks for:
   - `TOMTOM_API_KEY`: your key
   - `VITE_API_URL`: the address of the API, for example `https://clearhaul-api.onrender.com`
   - `CORS_ALLOWED_ORIGINS`: the address of the page, for example `https://clearhaul-05tu.onrender.com`
4. Compare both addresses with the ones Render really gave, because a name that is taken gets extra letters. If they differ, correct the two values and deploy both services again.
5. Set `NUM_PROXIES`. The limits per visitor need the visitor's own address, and Render does not say how many proxies are in front of the app. Set `GUNICORN_CMD_ARGS` to `--access-logfile - --access-logformat '%({x-forwarded-for}i)s'` for a moment, open the page, and count the addresses in the log from your own to the last one. Then remove the setting again.

The free API goes to sleep after 15 minutes without visitors and needs about a minute to wake up. The page tells you while that happens. With your own domain, add it to `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` and the Content-Security-Policy in `render.yaml`.

## What I would do next

- Put rest breaks into the arrival times, because they change the weather a driver meets.
- Keep the last plan on the device, so a driver can open it without a signal.
- Use Open-Meteo's paid plan and a shared cache.
- Use a search that completes words while typing.
- Collect errors from the live app in one place, for example with Sentry.

## Use of AI

I built this with Claude Code. I gave it the brief and my rules, and made the product decisions, such as starting the form with typical values, and using only free services. Claude wrote most of the code, the tests and this README, and tried the app in a browser. More AI reviewers then looked for problems in the code, the design and the wording, and their findings were worked in.
