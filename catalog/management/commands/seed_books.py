from django.core.management.base import BaseCommand

from catalog.seed import seed_catalog


class Command(BaseCommand):
    help = 'Seed initial genres, books, and story structure tags.'

    def handle(self, *args, **options):
        genres_added, books_added = seed_catalog()
        self.stdout.write(
            self.style.SUCCESS(
                f'Seed complete: {genres_added} genres and {books_added} books added.'
            )
        )
