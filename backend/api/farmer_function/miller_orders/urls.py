from django.urls import path
from . import views

urlpatterns = [
    path("", views.list_miller_orders, name="farmer_miller_orders_list"),
    path("history/", views.list_miller_orders_history, name="farmer_miller_orders_history"),
    path("<int:inbound_order_id>/", views.get_miller_order_detail_view, name="farmer_miller_order_detail"),
    path("<int:inbound_order_id>/confirm/", views.confirm_miller_order_view, name="farmer_miller_order_confirm"),
    path("<int:inbound_order_id>/reject/", views.reject_miller_order_view, name="farmer_miller_order_reject"),
]
