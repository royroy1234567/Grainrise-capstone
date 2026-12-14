from django.urls import path

from .views import (
    warehouse_encoder_climate_snapshot_view,
    warehouse_encoder_dashboard_overview_view,
)

urlpatterns = [
    path("", warehouse_encoder_dashboard_overview_view, name="warehouse_encoder_dashboard_overview"),
    path(
        "climate-snapshot/",
        warehouse_encoder_climate_snapshot_view,
        name="warehouse_encoder_dashboard_climate_snapshot",
    ),
]
