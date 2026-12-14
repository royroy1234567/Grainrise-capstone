from django.urls import path

from . import views

urlpatterns = [
    path(
        "eligible-products/",
        views.eligible_products_view,
        name="warehouse_encoder_request_order_eligible_products",
    ),
    path(
        "eligible-products",
        views.eligible_products_view,
        name="warehouse_encoder_request_order_eligible_products_no_slash",
    ),
    path(
        "forecast/",
        views.generate_forecast_view,
        name="warehouse_encoder_request_order_forecast",
    ),
    path(
        "forecast",
        views.generate_forecast_view,
        name="warehouse_encoder_request_order_forecast_no_slash",
    ),
    path(
        "create/",
        views.create_request_order_view,
        name="warehouse_encoder_request_order_create",
    ),
    path(
        "create",
        views.create_request_order_view,
        name="warehouse_encoder_request_order_create_no_slash",
    ),
    path(
        "",
        views.create_request_order_view,
        name="warehouse_encoder_request_order_root",
    ),
]
