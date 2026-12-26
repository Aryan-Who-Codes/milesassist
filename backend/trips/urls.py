from django.urls import path

from . import views

urlpatterns = [
    path("trips/plan/", views.PlanView.as_view()),
    path("places/", views.PlacesView.as_view()),
    path("truck-stops/", views.TruckStopsView.as_view()),
    path("health/", views.HealthView.as_view()),
]
