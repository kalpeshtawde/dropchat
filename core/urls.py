from django.urls import path
from . import views

urlpatterns = [
    path("", views.landing_page, name="landing_page"),
    path("assets/<path:path>", views.site_asset, name="site_asset"),
    path("preview", views.demo_page, name="demo_page"),
    path("api/v1/contact/", views.contact_endpoint, name="contact_endpoint"),
    path(
        "api/v1/widget/<str:site_id>/config/",
        views.widget_config,
        name="widget_config",
    ),
    path(
        "api/v1/widget/<str:site_id>/chat/",
        views.chat_endpoint,
        name="chat_endpoint",
    ),
]
