"""Pick the best route, in the order the PDF asks for: fewest Severe miles, fewest High miles, lowest
average risk, shortest time. Each point only counts when the ones before it are equal. The PDF doesn't
rank No Travel miles, so those are compared first.
"""
import math
from collections.abc import Callable
from dataclasses import dataclass

from .risk import Risk
from .summary import RouteRisk
from .timeutil import format_duration, whole_minutes


@dataclass(frozen=True)
class RouteScore:
    label: str            # "Route A"
    risk: RouteRisk
    duration_s: float


@dataclass(frozen=True)
class Recommendation:
    order: list[int]      # positions in the list of routes, best first
    fastest: int
    reason: str
    trade_off: str        # empty when the best route is also the fastest
    do_not_travel: bool


@dataclass(frozen=True)
class Step:
    advantage: str                            # what the winner has over the routes that lose here
    value: Callable[[RouteScore], float]      # lower is better
    decimals: int = 0                         # how many the page shows


def _exact(number: float) -> float:
    """Removes only the noise of adding decimals, so 0.1 + 0.2 equals 0.3. It is far too small to hide a real difference."""
    return round(number, 9)


def _miles_of(risk: Risk) -> Step:
    return Step(f"has fewer {risk.label} miles", lambda route: _exact(route.risk.miles[risk]))


AVERAGE = Step("has a lower average risk", lambda route: _exact(route.risk.average), decimals=2)
WEATHER_STEPS = [
    _miles_of(Risk.NO_TRAVEL),
    _miles_of(Risk.SEVERE),
    _miles_of(Risk.HIGH),
    AVERAGE,
]


def _rank(route: RouteScore) -> tuple[float, ...]:
    """Python compares tuples from left to right, so the time only counts when all the weather values are equal."""
    return *(step.value(route) for step in WEATHER_STEPS), route.duration_s


def _join(parts: list[str]) -> str:
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]


def _round(number: float, decimals: int) -> float:
    """Rounds a half up, like the page does."""
    return math.floor(number * 10**decimals + 0.5) / 10**decimals


def _less_risk(step: Step, winner: RouteScore, losers: list[RouteScore]) -> str:
    """'has fewer High miles (0) than Route C (5 more) and Route B (20 more)'"""
    best, others = step.value(winner), [step.value(route) for route in losers]
    decimals = step.decimals
    # 10.2 and 10.4 both read as 10, so show more decimals until the difference can be seen
    while decimals < 9 and _round(min(others), decimals) == _round(best, decimals):
        decimals += 1
    shown = _round(best, decimals)
    than = [
        f"{route.label} ({_round(other, decimals) - shown:.{decimals}f} more)"
        for route, other in zip(losers, others, strict=True)
    ]
    return f"{step.advantage} ({shown:.{decimals}f}) than {_join(than)}"


def _all_low(losers: list[RouteScore]) -> str:
    """'is Low all the way, unlike Route C (75 Moderate miles)'. Easier to read than two averages.

    Only for a winner with average 0. Its rivals tied with it on High miles and worse, so all they have is Moderate.
    """
    miles = [max(1, round(_round(route.risk.miles[Risk.MODERATE], 0))) for route in losers]
    than = [f"{route.label} ({m} Moderate mile{'' if m == 1 else 's'})" for route, m in zip(losers, miles, strict=True)]
    return f"is Low all the way, unlike {_join(than)}"


def _same_risky_miles(a: RouteScore, b: RouteScore) -> bool:
    return all(_round(a.risk.miles[risk], 1) == _round(b.risk.miles[risk], 1) for risk in Risk if risk > Risk.LOW)


def _why(winner: RouteScore, others: list[RouteScore], do_not_travel: bool) -> str:
    """Says where each of the other routes lost. `others` is sorted, best first."""
    parts, left, diluted = [], others, ""
    for step in WEATHER_STEPS:
        losers = sorted((route for route in left if step.value(route) > step.value(winner)), key=step.value)
        left = [route for route in left if route not in losers]
        if losers:
            all_low = step is AVERAGE and step.value(winner) == 0
            parts.append(_all_low(losers) if all_low else _less_risk(step, winner, losers))

            if step is AVERAGE and not all_low and all(_same_risky_miles(winner, route) for route in losers):
                # The rule still decides, but a driver should know that the longer road is not a calmer one.
                diluted = f" The risky miles are the same, the average is only lower because {winner.label} is longer."

    slower = [route for route in left if route.duration_s > winner.duration_s]
    if slower and parts and AVERAGE.value(winner) == 0:
        # they tie with a winner that is Low all the way, so they are too
        names = _join([route.label for route in slower])
        times = _join([format_duration(route.duration_s) for route in slower])
        also = f" {names} {'is' if len(slower) == 1 else 'are'} Low too, but slower ({times})."
        return f"{winner.label} {_join(parts)}.{also}"
    if slower:
        # nothing is safe in No Travel weather, so don't use that word there
        tie = "has the same weather risk but is faster" if do_not_travel else "is equally safe but faster"
        against = _join([f"{format_duration(route.duration_s)} on {route.label}" for route in slower])
        parts.append(f"{tie} ({format_duration(winner.duration_s)}, against {against})")
    return f"{winner.label} {_join(parts)}.{diluted}" if parts else "The routes are equal on weather and time."


def recommend(routes: list[RouteScore]) -> Recommendation:
    ranked = sorted(routes, key=_rank)
    winner = ranked[0]
    fastest = min(routes, key=lambda route: route.duration_s)
    do_not_travel = winner.risk.miles[Risk.NO_TRAVEL] > 0
    reason = _why(winner, ranked[1:], do_not_travel) if len(routes) > 1 else "It is the only route we found."
    if do_not_travel:
        reason = f"Every route has No Travel weather. {reason}"
    # from the rounded times, so it matches the two drive times on the cards
    extra = whole_minutes(winner.duration_s) - whole_minutes(fastest.duration_s)
    return Recommendation(
        order=[routes.index(r) for r in ranked],
        fastest=routes.index(fastest),
        reason=reason,
        trade_off=f"It takes {format_duration(extra * 60)} longer than the fastest route ({fastest.label})." if extra else "",
        do_not_travel=do_not_travel,
    )
