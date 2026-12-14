from django.urls import path

from .views import (
    warehouse_encoder_mark_notification_seen_view,
    warehouse_encoder_notifications_list_view,
)

urlpatterns = [
    path("", warehouse_encoder_notifications_list_view, name="warehouse_encoder_notifications_list"),
    path(
        "<int:notification_id>/seen/",
        warehouse_encoder_mark_notification_seen_view,
        name="warehouse_encoder_notification_mark_seen",
    ),
    path(
        "<int:notification_id>/seen",
        warehouse_encoder_mark_notification_seen_view,
    ),
]
