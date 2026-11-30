import json
from django.core.management.base import BaseCommand
from api.account_admin_fnction.announcements.climate_lifecycle import sync_climate_dataset


class Command(BaseCommand):
    help = "Idempotently submit, poll, reconcile, and promote the shared Philippines monthly Copernicus climate dataset."

    def add_arguments(self, parser):
        parser.add_argument(
            "--with-daily-cleanup",
            action="store_true",
            help="Also run safe daily climate lifecycle cleanup during the 03:00 Asia/Manila window.",
        )

    def handle(self, *args, **options):
        result = sync_climate_dataset(
            trigger_source="management_command",
            with_daily_cleanup=bool(options.get("with_daily_cleanup")),
        )
        self.stdout.write(json.dumps(result, default=str))
