from django.urls import path
from . import views

urlpatterns = [
    path(
        "",
        views.suppliers_view,
        name="miller-suppliers",
    ),
    # Registered GRAINRISE Farmers (read-only)
    path(
        "grainrise/",
        views.grainrise_farmers_list_view,
        name="miller-suppliers-grainrise-list",
    ),
    path(
        "grainrise/receiving-history/<int:receiving_id>/",
        views.grainrise_farmer_receiving_detail_view,
        name="miller-suppliers-grainrise-receiving-detail",
    ),
    path(
        "grainrise/<int:farm_profile_id>/",
        views.grainrise_farmer_detail_view,
        name="miller-suppliers-grainrise-detail",
    ),
    path(
        "<int:supplier_id>/",
        views.supplier_detail_view,
        name="miller-supplier-detail",
    ),
    path(
        "<int:supplier_id>/active-orders/",
        views.supplier_active_orders_view,
        name="miller-supplier-active-orders",
    ),
    path(
        "<int:supplier_id>/purchase-history/",
        views.supplier_purchase_history_view,
        name="miller-supplier-purchase-history",
    ),
]
