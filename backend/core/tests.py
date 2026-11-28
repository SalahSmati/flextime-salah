from django.test import SimpleTestCase
from django.urls import get_resolver


class ApiScaffoldTests(SimpleTestCase):
    def test_api_v1_prefix_is_wired(self):
        patterns = {str(pattern.pattern) for pattern in get_resolver().url_patterns}
        self.assertIn("api/v1/", patterns)
