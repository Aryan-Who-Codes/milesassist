# MilesAssist

![MilesAssist. Dodge the storm, not the deadline. A truck on a 3D map, with a red block of severe weather behind it](docs/hero.jpg)

It picks a truck route by the weather you will meet on the way, not the weather outside right now.

**[Open the live app](https://milesassist-truck.vercel.app)** and press "Use an example trip". There is a [second copy on Render](https://milesassist.onrender.com), see [Why it runs in two places](#why-it-runs-in-two-places).

[![CI](https://github.com/Aryan-Who-Codes/milesassist/actions/workflows/ci.yml/badge.svg)](https://github.com/Aryan-Who-Codes/milesassist/actions/workflows/ci.yml)

A normal weather app shows a city at a time. A truck is in a different place every hour, so each point on the road needs the forecast for the hour the truck gets there.

![Three routes as coloured bars. Route A has two Severe parts, at mile 125 and mile 175. Routes B and C are Low all the way](docs/roads.jpg)

This is a real plan for Sunday, December 27, leaving Denver at 10 AM for Salt Lake City, with the forecast of the day before. Route A is the fastest and drives through 50 miles of Severe wind. Route B stays Low from start to end and takes 21 minutes longer, so the app says: take Route B.

## What you do and what you get

You give it a start, an end, a departure time and the load. You get up to three truck routes with a rating for every mile, one recommendation and the reason for it. The slider under the map shows the next 48 hours, with the truck where it will be by then:

![The truck drives Route B hour by hour, while the squares near Cheyenne turn yellow, red and purple](docs/storm.gif)

Every rating can be opened, down to the number behind it and the rule that decided:

![Mile 125 of Route A is open. Wind of 42.1 mph is High, raised to Severe because the load is over 40,000 lb](docs/checkpoint.jpg)

"Ride along" puts the camera behind the truck. Here it takes Route A, the one the app advises against. The higher the block, the worse the weather at that hour:

![The camera follows the truck on Route A into a red block at noon and out of it again](docs/ride.gif)

On a phone everything is one column, in the order you need it: the answer, the map with its slider, then the routes to compare. In the checkpoint table the wind, rain and snow move into the opened row, so nothing has to be scrolled sideways.

![Two phones. One says: take Route B, and why. The other rides along with a truck past a block of Severe weather, in dark colours](docs/phone.jpg)

And because trucks also drive at night:

![One map, half in light and half in dark colours](docs/dark.jpg)

## The brief, and where to find it

| The brief asks for | In the app | In the code |
| --- | --- | --- |
| Three truck routes | The cards and the lines on the map | `routing.py` |
| Checkpoints along each route | The dots, and "Show all checkpoints" | `sampling.py` |
| Weather at the arrival time of each checkpoint | Open a checkpoint | `weather.py`, `forecast.py` |
| Risk from Low to No Travel, with the load rules | The colours, always with a letter too | `risk.py` |
| The rules themselves | "How the weather is rated", with the wind limits of your load | `risk.py` |
| A recommendation with a reason | The big card and the "Why" below it | `recommendation.py` |
| A heatmap with a 0 to 48 hour slider | The squares and the bars under the map | `corridor.py`, `MapController.ts` |

It is a Django REST API and a React + TypeScript page with a MapLibre map. Routes, place search and truck stops come from TomTom, a list of towns from GeoNames, weather from Open-Meteo, official warnings from the US National Weather Service, the map from OpenFreeMap, and the satellite photos from Sentinel-2 cloudless by EOX. There is no login and no database, because nothing has to be stored.

## How a plan is made

```mermaid
flowchart LR
    form["Trip form"] --> planner["Django<br>planner.py"]
    planner <-->|"truck routes"| tomtom["TomTom"]
    planner <-->|"hourly forecasts"| meteo["Open-Meteo"]
    planner -->|"routes, ratings and heatmap in one answer"| page["Cards, table and map"]
```

`backend/trips/services` has one file per step, and `planner.py` calls them in this order:

1. **Routes** (`routing.py`). TomTom suggests truck routes for the chosen departure time. If there are fewer than three, the server searches for more: past a point on each side of the first route, and for the shortest road. Those get the badge "Extra option". A route that is 90% the same road as another one is left out, and so is an extra one that drives into a dead end and back for more than 5 km. If there really are only one or two ways to go, the app says so.
2. **Checkpoints** (`sampling.py`). One every 10, 25 or 50 miles, plus the start and the end. The arrival times come from TomTom's travel times along the road, not from an average speed.
3. **Weather** (`weather.py`, `forecast.py`). Each checkpoint gets the forecast for the time the truck is there. Wind is read between the two full hours around it. Rain and snow are the total of the hour it falls in.
4. **Risk** (`risk.py`, `summary.py`). The worst of wind, rain and snow counts, after the two load rules.
5. **Recommendation** (`recommendation.py`). Fewest No Travel miles, then fewest Severe miles, fewest High miles, lowest average risk and shortest time. Each point only counts when the ones before it are equal. The reason names the other routes and says where each one lost, and "How routes are ranked" shows the steps side by side and marks the one that decided.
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
| Where exactly is the forecast for? | Within about half a mile of the checkpoint. I first shared one forecast between points up to 3 miles apart, until a checkpoint with 44.7 mph was shown with 45.1 and became No Travel instead of Severe. |
| Rain of exactly 0.25 in/hr is in two rows. | A value on the line gets the higher level. |
| Is the load the cargo or the whole truck? | The cargo. "Over 30,000 lb" means more than 30,000, so exactly 30,000 is not over. |
| Where do No Travel miles rank? | First, before Severe miles. If every route has some, the app says not to go. |
| When does travel time decide? | Only when the weather risk is exactly equal, because the brief puts it last. That is common in calm weather, when every route is Low all the way. When a slower route wins, the app says how much longer it takes. |
| Can a longer route win only because it is longer? | Yes. The brief ranks by average risk, and the same risky miles on a longer road give a lower average. I kept the rule, and the app says when that is the reason. |
| How many miles does a checkpoint stand for? | The road halfway to the checkpoint before and after it. |
| Wind or gusts? | The ratings use steady wind, because the brief says wind speed. Gusts are shown, and the app warns when they reach 45 mph. |
| What if the truck is too heavy? | Over 80,000 lb with cargo, the app warns that this is above the normal US limit and may need a permit. It still plans the trip, because permits exist. |
| How fast does the truck drive? | At most 68 mph, because many fleets limit their trucks to 65 to 70. Without that TomTom let a 74,000 lb truck average 72 mph from Chicago to Dallas, and a truck that is too early also gets the weather of the wrong hour. |
| Whose clock is the departure time? | The clock at the origin. |
| How heavy is the truck? | The form starts with a typical dry van, 32,000 lb, and a heavy load of 42,000 lb. The form shows the load above the button, and a forgotten one can only make the ratings stricter. The empty weight can also be cleared. With a weight, TomTom avoids roads with weight limits, and that can change the trip: Chicago to Dallas went from 968 to 1,056 miles with a 74,000 lb truck. |

## When something goes wrong

Three outside services have to answer for one plan, so I spent time on what happens when one doesn't.

| What happens | What the driver sees |
| --- | --- |
| A service is slow or down | The server tries once more. Then the page names the service that failed and offers "Try again". The form keeps what was typed. |
| Only the heatmap can't be loaded | The routes, the ratings and the recommendation still come, with a note that the map forecast is missing. |
| Open-Meteo's limit per minute is reached | The server waits for the next minute instead of giving up. |
| Open-Meteo's limit per day is used up | The browser asks Open-Meteo for the same forecasts and sends them with the trip. The driver only waits about 2 seconds longer. |
| There are only one or two ways to go | The app says so and doesn't invent a third. |
| Every route has No Travel weather | A red card: "Do not travel at this time". The best route is called the least bad one, not a safe one. |
| The free server is asleep | A message says it is waking up, and the form can be filled in meanwhile. |
| The Weather Service doesn't answer | The plan stays as it is, without official warnings. |
| The connection is lost | The open plan stays, with a warning that it can get old. |
| The browser can't draw the map | The answer, the cards and the table work without it. |

On the live site a plan for Denver to Salt Lake City took 4.5 seconds, and a 20-hour drive 7.8 seconds (December 25, 2026, server awake).

## Why the slider is smooth

The API sends the risk of all 49 hours at once, one digit per hour and square, so moving the slider needs no request. The slider talks to the map directly instead of going through React, and only the squares whose risk changed are painted again. On a laptop with Intel Iris Xe graphics it stays at 60 frames per second, also with the 209 squares and 889 checkpoints of New York to Los Angeles.

The map can be switched to satellite photos or to dark colours. This only repaints the layers under the routes, so nothing is loaded again. Dark also turns the rest of the page dark, because a white panel next to a dark map would still dazzle at night. The dark colours are one block of variables in `frontend/src/index.css`, and each risk keeps its colour. Only No Travel gets a lighter purple there, because the dark one would disappear on a dark map. The drawn map is grey, because green, yellow and red mean weather risk here. "Hide panels" leaves only the map.

In 3D the squares above Low stand up, one step higher for every risk level. The truck is made of boxes too (`map/truckModel.ts`), and the squares right around it stay flat, because otherwise the storm would hide it. The camera follows it with a small delay, so it turns softly, and lets go as soon as somebody drags the map. On the same laptop the ride runs at about 57 frames per second. Whoever asked their device for less motion gets jumps instead of a ride.

The heatmap is made of squares because MapLibre's own heatmap layer shows how close together points are, not how bad they are. Ten calm points next to each other would glow more than one severe one.

## A better time to leave

When the recommended route has any risk, the app looks for a later start with less. The heatmap answer already holds the risk of every square for the next 48 hours, so the page follows each route through its squares, one possible departure hour at a time, and needs no extra request. It compares miles the way the ranking does, worst level first: 5 Severe miles instead of 100 is worth a tip, even though the worst level is the same. The first hour with clearly less risk wins, and the faster route when two are equal.

The squares are coarser than the checkpoints. So a later start has to beat both the ratings on screen and what the squares say about leaving now, by at least 10 miles. When the road is Low already, the app says until when it stays that way. A row of bars shows every hour the driver could leave, when that changes something. All of this is an estimate, so the tip only offers to plan that time, and the new plan gives the exact rating. The code is in `frontend/src/lib/betterDeparture.ts`.

## Official warnings and breaks

After the plan is on screen, the page asks the US National Weather Service for the warnings at up to 12 places on the chosen route, and shows those that are in force when the truck is there. They don't change the rating, because the brief defines that, but they can say more than it does: on December 25 the road out of Buffalo was Low by the table and under a Lake Effect Snow Warning. If the service doesn't answer, the plan stays as it is. Finding no warning is not a promise, so the page doesn't say "no warnings".

For more than 8 hours of driving the app adds the 30 minute break of the US rules to the arrival, and for more than 11 hours the 10-hour rests too, with the mile where each one is due. "Print trip sheet" puts them on paper with every checkpoint, for the cab. That is for one driver who starts rested. The ratings use the drive without stops.

Under the break are the last few truck stops the driver reaches before it is due, with the time and the mile. The list is folded, because the route matters more, and the line on it says when the last chance is. A click shows one on the map, with a link to Google Maps for the turn by turn directions. TomTom finds them, and the page keeps those within 2 miles of the road. They come after the plan, so they never hold it up. Restaurants and hotels are not listed, because most have no room for a trailer. TomTom's rest areas are not either: that list had a bench in a park. The code is in `truck_stops.py` and `frontend/src/lib/truckStops.ts`.

"Remind me" puts a later trip in the calendar of the driver, through a link to Google Calendar or a file for Apple Calendar and Outlook. The link in the entry plans the trip again with the weather of that moment. The file asks for one reminder, an hour before the start, while Google uses the reminder time of the driver. The calendar does the reminding, because a push message from a server would need stored trips and a server that never sleeps.

## Why it runs in two places

| | Vercel, the main link | Render, the second one |
| --- | --- | --- |
| First visit | Starts in seconds | The free server sleeps after 15 minutes and needs about a minute |
| How Django runs | On demand, in as many copies as needed | As one server that stays up while it is used |
| Caches and limits per visitor | Each copy has its own, and they are gone when it stops | One for everybody, because there is one process |
| Addresses | Page and API share one, so no CORS | One for the page and one for the API |

Vercel is the main link because nobody should wait a minute for a first answer. Render stays because it runs Django the way a normal server would, and because a demo should not depend on one free service. Both run the same code from the same commit: `vercel.json` and `render.yaml` are the only difference.

## Run it on your computer

You need Python 3.14, Node 24 and a free [TomTom key](https://developer.tomtom.com) that can use the Routing API and the Places API. The weather, the warnings, the map and the satellite photos need no key.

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

The tests never call an outside service, so they need no key. GitHub runs all of them on every push. If Vitest on Windows says it "failed to find the runner", open the folder with a capital drive letter (`D:\`, not `d:\`).

## Limits

- **Not an offline app.** Without a connection the page says so and keeps the open plan, but it can't plan a new trip or be opened again.
- **Breaks are not in the ratings.** The app says when you arrive with the breaks, but each checkpoint is rated for a drive without stops.
- **Truck stops are only places.** The app doesn't know whether one has free parking or is open, and for a drive of more than 11 hours it doesn't list any.
- **US only.** With Canada switched on, TomTom put "Cheyenne Way, Ontario" above "Cheyenne, WY". A route between two US cities can still cross Canada, like Buffalo to Detroit, and then the app says so.
- **Small places need their whole name.** TomTom's geocoder does not complete words: "Denv" gives it Dent, Missouri. So the server has its own list of the 7,512 US towns with 5,000 people or more and finds those while you type. TomTom adds the rest, addresses and ZIP codes.
- **About 13 days ahead.** The forecast covers 16 days and has to reach past the trip and the 48 hours of the heatmap.
- **Free weather calls.** Open-Meteo allows 10,000 a day and 600 a minute, and counts every point on the map as one. Dallas to Fort Worth costs about 50, Denver to Salt Lake City 125, New York to Los Angeles 370, or about 900 with a checkpoint every 10 miles. Answers are kept for an hour. When the limit per minute is reached, the server waits for the next minute instead of giving up.
- **Not for business use as it is.** Open-Meteo's free plan is for non-commercial use, so a real product needs the paid one. It also counts calls by IP address, and apps on Render and Vercel share theirs. On December 26 other apps had used up the day before this one made its first plan. So when the server gets no more weather, the visitor's browser fetches it, with an allowance of its own, and the server rates it as always. That weather is only used for that one trip.
- **No shared cache.** The caches and the limits per visitor live in the memory of the server. On Vercel, where there can be several copies, the limits are only approximate. A real product needs a shared cache such as Redis.

## More detail

<details>
<summary><b>API</b>: three endpoints and an example</summary>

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

</details>

<details>
<summary><b>Checking the input</b>: every field, twice</summary>

Every field is checked twice: in the browser, so the driver sees the problem next to the field, and again on the server, which trusts nothing.

- **Weights** are whole pounds from 0 to 200,000. "42.000" is refused, because reading it as 42 lb would turn off the wind rules for heavy loads.
- **Departure** has to be a real date and time without a time zone, not in the past and within the forecast.
- **Places** have to be picked from the search, so a route always has coordinates. They must be in range, and their names lose control and invisible characters.
- **Links** to a trip go through the same checks as the form. When the departure has passed, the form opens filled in and asks for a new time.
- **Weather from the browser** has to be complete, with numbers in a possible range, and is never kept for other visitors.
- **Requests** over 5 MB are refused, and so is JSON with NaN or endless nesting.

</details>

<details>
<summary><b>Privacy</b>: what is sent where</summary>

The TomTom key stays on the server. There are no accounts, no cookies and no tracking. The browser remembers the empty weight, the checkpoint distance and the map style, nothing else. A planned trip is also in the address of the page, after the `#`, so a reload, Back and Forward work and a link can be shared. Browsers don't send that part to any server. A trip that starts or ends at "My location" is left out of the address. TomTom gets the search text, the two places and a point on the road before the break, Open-Meteo and the National Weather Service get points along the routes, sometimes straight from the browser, Google gets the trip only when the driver picks Google Calendar or its directions, and OpenFreeMap sees which part of the map is open, as does EOX when the satellite photos are on. The server log has no visitor addresses and no search texts.

</details>

<details>
<summary><b>Deploy on Vercel</b>: one project, two services</summary>

1. Import the repository in Vercel. `vercel.json` describes the page and the API.
2. Add `TOMTOM_API_KEY`, `DJANGO_SECRET_KEY` (any long random text) and `NUM_PROXIES` with the value `1`.
3. Deploy. The page calls the API on its own address, so there is nothing else to connect.

</details>

<details>
<summary><b>Deploy on Render</b>: one Blueprint, one key</summary>

1. Push the repository to GitHub.
2. In Render, choose New → Blueprint and pick the repository. `render.yaml` describes both services.
3. Fill in `TOMTOM_API_KEY`, the only value Render asks for.
4. Compare the two addresses that Render gives with `CORS_ALLOWED_ORIGINS` (the page) and `VITE_API_URL` (the API) in `render.yaml`, because a name that is taken gets extra letters. If they differ, correct them there and push.
5. Set `NUM_PROXIES`. The limits per visitor need the visitor's own address, and Render does not say how many proxies are in front of the app. Set `GUNICORN_CMD_ARGS` to `--access-logfile - --access-logformat '%({x-forwarded-for}i)s'` for a moment, open the page, and count the addresses in the log from your own to the last one. Then remove the setting again.

The free API goes to sleep after 15 minutes without visitors and needs about a minute to wake up. The page tells you while that happens. With your own domain, add it to `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` and the Content-Security-Policy in `render.yaml`.

</details>

## What I would do next

- Rate the checkpoints after a rest for the hour the driver really gets there.
- Keep the last plan on the device, so a driver can open it without a signal.
- Use Open-Meteo's paid plan and a shared cache.
- Use a search that completes words while typing.
- Collect errors from the live app in one place, for example with Sentry.

## How I worked

I built this for the brief above and used Claude Code alongside as a coding assistant. I decided what the app does, how it looks and what to leave out, tried every screen on small and large windows, in light and dark, and kept changing what was confusing until a driver could read the answer at a glance.

The rules from the brief are the part that must not be wrong, so the ratings, the arrival times and the ranking are covered by tests.

The first commit is large because it holds the whole first version. The commits after it are the changes since then.
