from django.urls import path
from .views import (
    procurement_suppliers_list_view,
    procurement_supplier_detail_view,
    procurement_grainrise_farmers_list_view,
    procurement_grainrise_farmer_detail_view,
)

urlpatterns = [
    path("", procurement_suppliers_list_view, name="procurement_suppliers_list"),
    path("grainrise/", procurement_grainrise_farmers_list_view, name="procurement_grainrise_farmers_list"),
    path("grainrise/<int:farm_profile_id>/", procurement_grainrise_farmer_detail_view, name="procurement_grainrise_farmer_detail"),
    path("<int:supplier_id>/", procurement_supplier_detail_view, name="procurement_supplier_detail"),
]

