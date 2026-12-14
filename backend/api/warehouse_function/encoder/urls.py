from django.urls import include, path

urlpatterns = [
    path(
        "dashboard/",
        include("api.warehouse_function.encoder.dashboard.urls"),
    ),
    path(
        "notifications/",
        include("api.warehouse_function.encoder.notifications.urls"),
    ),
    path(
        "stock-management/",
        include("api.warehouse_function.encoder.stock_management.urls"),
    ),
    path(
        "request-orders/",
        include("api.warehouse_function.encoder.request_order.urls"),
    ),
    path(
        "order-history/",
        include("api.warehouse_function.encoder.order_history.urls"),
    ),
]
