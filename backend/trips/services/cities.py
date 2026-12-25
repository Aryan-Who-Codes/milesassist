"""US towns with 5,000 people or more, so a name can be found while it is still being typed.

TomTom's geocoder has no as-you-type mode: "Denv" gives it Dent, Missouri. The list is from GeoNames (CC BY 4.0), with the
largest town first, and it costs no call.
"""
import re
import unicodedata
from functools import cache
from pathlib import Path

LIST = Path(__file__).resolve().parent.parent / "data" / "us_cities.tsv"
SHORT = {"saint": "st", "fort": "ft", "mount": "mt"}   # people write either


def _key(text: str) -> str:
    """ "Saint Louis, MO" and "St. Louis MO" are both "st louis mo" """
    plain = "".join(c for c in unicodedata.normalize("NFD", text.lower()) if not unicodedata.combining(c))
    words = re.sub(r"[^a-z0-9]+", " ", plain.replace("'", "").replace("\u2019", "")).split()
    return " ".join(SHORT.get(word, word) for word in words)


@cache
def _cities() -> list[tuple[str, str, float, float]]:
    rows = (line.split("\t") for line in LIST.read_text(encoding="utf-8").splitlines())
    return [(_key(title), title, float(lat), float(lon)) for title, lat, lon in rows]


def cities_starting_with(text: str, limit: int) -> list[tuple[str, float, float]]:
    """(title, lat, lon) of the largest towns whose name starts like this. An address starts like none of them."""
    start = _key(text)
    if not start:
        return []
    found = []
    for key, title, lat, lon in _cities():
        if key.startswith(start):
            found.append((title, lat, lon))
            if len(found) == limit:
                break
    return found
