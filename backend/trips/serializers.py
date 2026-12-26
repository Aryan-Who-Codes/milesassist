import re
from datetime import datetime

from rest_framework import serializers

from .services.planner import PlanRequest, Stop
from .services.sampling import ALLOWED_INTERVALS, DEFAULT_INTERVAL
from .services.text import clean_text
from .services.weather import read_browser_weather

MAX_WEIGHT_LB = 200_000   # same limit as in frontend/src/lib/validate.ts
MAX_PLACES = 1_500        # New York to Los Angeles with a checkpoint every 10 miles needs 870
CLOCK_TIME = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?", re.ASCII)   # what a datetime-local input sends


class NumberField(serializers.FloatField):
    """FloatField takes true for 1, which would hide a mistake."""

    def to_internal_value(self, data):
        if isinstance(data, bool):
            self.fail("invalid")
        return super().to_internal_value(data)


class PointSerializer(serializers.Serializer):
    lat = NumberField(min_value=-90, max_value=90)
    lon = NumberField(min_value=-180, max_value=180)


class StopSerializer(PointSerializer):
    label = serializers.CharField(max_length=200)

    def validate_label(self, value: str) -> str:
        label = clean_text(value)
        if not label:
            raise serializers.ValidationError("This field may not be blank.")
        return label


class PlanRequestSerializer(serializers.Serializer):
    origin = StopSerializer()
    destination = StopSerializer()
    departure = serializers.CharField(max_length=19)
    load_lb = NumberField(min_value=0, max_value=MAX_WEIGHT_LB)
    empty_weight_lb = NumberField(required=False, allow_null=True, min_value=0, max_value=MAX_WEIGHT_LB)
    interval_miles = serializers.ChoiceField(choices=ALLOWED_INTERVALS, default=DEFAULT_INTERVAL)
    weather = serializers.ListField(child=serializers.JSONField(), required=False, max_length=MAX_PLACES)

    def validate_departure(self, value: str) -> datetime:
        problem = serializers.ValidationError("Use the local time at the origin, like 2026-12-26T08:00, without a UTC offset.")
        if not CLOCK_TIME.fullmatch(value):
            raise problem
        try:
            departure = datetime.fromisoformat(value)
        except ValueError:   # for example February 30
            raise problem from None
        if not 2000 <= departure.year <= 2100:   # the planner checks the real limits, this keeps the date math in range
            raise problem
        return departure

    def to_plan_request(self) -> PlanRequest:
        data = self.validated_data
        return PlanRequest(
            origin=Stop(**data["origin"]),
            destination=Stop(**data["destination"]),
            departure_local=data["departure"],
            load_lb=data["load_lb"],
            interval_miles=data["interval_miles"],
            empty_weight_lb=data.get("empty_weight_lb"),
            weather=read_browser_weather(data.get("weather", [])),
        )
