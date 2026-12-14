from django.urls import path

from .views import (
    approve_warehouse_order_view,
    decline_warehouse_order_view,
    detail_warehouse_order_view,
    edit_warehouse_order_view,
    list_warehouse_orders_view,
)

urlpatterns = [
    path("", list_warehouse_orders_view, name="warehouse_manager_order_approval_list"),
    path(
        "<str:order_ref>/",
        detail_warehouse_order_view,
        name="warehouse_manager_order_approval_detail",
    ),
    path("<str:order_ref>", detail_warehouse_order_view),
    path(
        "<str:order_ref>/edit/",
        edit_warehouse_order_view,
        name="warehouse_manager_order_approval_edit",
    ),
    path("<str:order_ref>/edit", edit_warehouse_order_view),
    path(
        "<str:order_ref>/decline/",
        decline_warehouse_order_view,
        name="warehouse_manager_order_approval_decline",
    ),
    path("<str:order_ref>/decline", decline_warehouse_order_view),
    path(
        "<str:order_ref>/approve/",
        approve_warehouse_order_view,
        name="warehouse_manager_order_approval_approve",
    ),
    path("<str:order_ref>/approve", approve_warehouse_order_view),
]
