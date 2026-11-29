from django.urls import path

from activities.views import CategoryListView

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="categories"),
]
