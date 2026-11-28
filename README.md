# Folio — Book Discovery, Reading & Community Platform (Django + PostgreSQL)

Folio is a book catalog, reading tracker, community review, and recommendation platform migrated from an ASP.NET Core 8 backend to a clean **Django + PostgreSQL** API serving the existing `FolioApp` React frontend.

## Architecture

```text
├── manage.py
├── requirements.txt
├── .env.example
├── folio/              # Django settings, JWT helpers, root URLs & SPA catch-all
├── accounts/           # Custom User model, JWT + HttpOnly refresh cookie auth, profile, preferences
├── catalog/            # Genres, Books, StoryTags, file/cover uploads, free-books catalog & seed_books
├── reading/            # Shelf progress, daily reading events, bookmarks, marginal notes, highlights, journals
├── community/          # Reviews, spoiler shield, voting, flagging, moderation & recommendations
├── administration/     # Overview metrics, user/role management, session revocation, audit logs
├── frontend/           # React + Vite frontend source
├── static/spa/         # Built SPA assets served by Django
└── templates/          # SPA index.html
```

## Setup

1. **Install Python dependencies**
   ```bash
   pip install -r requirements.txt
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your PostgreSQL settings:
   ```env
   SECRET_KEY=your-secret-key
   JWT_SECRET=your-32-byte-jwt-secret
   DEBUG=True
   DB_NAME=folio_db
   DB_USER=folio_user
   DB_PASSWORD=your_postgres_password
   DB_HOST=127.0.0.1
   DB_PORT=5434
   ```

3. **Run migrations and seed the catalog**
   ```bash
   python manage.py migrate
   python manage.py seed_books
   python manage.py createsuperuser
   ```

4. **Run the application**
   ```bash
   python manage.py runserver 8001
   ```

## Running Tests

Run all unit, integration, and end-to-end functional tests against PostgreSQL:
```bash
python manage.py test -v 2
```
