from dataclasses import asdict

from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import PlanRequestSerializer, PointSerializer
from .services.geocoding import search_places
from .services.planner import plan_trip
from .services.truck_stops import truck_stops_near
from .throttles import PlansPerHour, PlansPerMinute, SearchesPerHour, SearchesPerMinute


class PlanView(APIView):
    throttle_classes = [PlansPerMinute, PlansPerHour]

    def post(self, request):
        serializer = PlanRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(plan_trip(serializer.to_plan_request()))


class PlacesView(APIView):
    throttle_classes = [SearchesPerMinute, SearchesPerHour]

    def get(self, request):
        places = search_places(request.query_params.get("q", ""))
        return Response({"results": [asdict(p) for p in places]})


class TruckStopsView(APIView):
    throttle_classes = [SearchesPerMinute, SearchesPerHour]

    def get(self, request):
        serializer = PointSerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        return Response({"results": [asdict(s) for s in truck_stops_near(**serializer.validated_data)]})


class HealthView(APIView):
    """The frontend calls this on page load to wake the free server."""

    def get(self, request):
        return Response({"status": "ok"})
