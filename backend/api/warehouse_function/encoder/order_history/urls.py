from django.urls import path

from .views import (
    warehouse_order_history_detail_view,
    warehouse_order_history_list_view,
)

urlpatterns = [
    path(
        "",
        warehouse_order_history_list_view,
        name="warehouse_encoder_order_history_list",
    ),
    path(
        "<str:order_ref>/",
        warehouse_order_history_detail_view,
        name="warehouse_encoder_order_history_detail",
    ),
    path(
        "<str:order_ref>",
        warehouse_order_history_detail_view,
        name="warehouse_encoder_order_history_detail_noslash",
    ),
]
