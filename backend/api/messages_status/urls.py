from django.urls import path

from . import views

urlpatterns = [
    path("", views.conversation_status_view, name="messages-status-detail"),
    path("mute/", views.mute_conversation_view, name="messages-status-mute"),
    path("mute", views.mute_conversation_view, name="messages-status-mute-no-slash"),
    path("unmute/", views.unmute_conversation_view, name="messages-status-unmute"),
    path("unmute", views.unmute_conversation_view, name="messages-status-unmute-no-slash"),
    path("block/", views.block_conversation_view, name="messages-status-block"),
    path("block", views.block_conversation_view, name="messages-status-block-no-slash"),
    path("unblock/", views.unblock_conversation_view, name="messages-status-unblock"),
    path("unblock", views.unblock_conversation_view, name="messages-status-unblock-no-slash"),
]
