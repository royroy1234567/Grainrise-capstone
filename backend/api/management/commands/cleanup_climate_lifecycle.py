import json
from django.core.management.base import BaseCommand
from api.account_admin_fnction.announcements.climate_lifecycle import cleanup_climate_lifecycle


class Command(BaseCommand):
    help = "Run safe automatic cleanup for DELETE_ELIGIBLE climate datasets, expired CDS job logs, and orphan temp files."

    def handle(self, *args, **options):
        result = cleanup_climate_lifecycle()
        self.stdout.write(json.dumps(result, default=str))
