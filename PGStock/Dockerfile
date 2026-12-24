# Image de production du backend Django (Gunicorn).
# Contexte de build : la racine du dépôt (requirements.txt est à la racine).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Bibliothèques système requises par WeasyPrint (export PDF)
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libpango-1.0-0 \
        libpangoft2-1.0-0 \
        libharfbuzz0b \
        libharfbuzz-subset0 \
        libjpeg62-turbo \
        shared-mime-info \
        fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt /app/requirements.txt
RUN pip install -r /app/requirements.txt

COPY PGStock/ /app/

# collectstatic au build avec une clé jetable : elle n'est jamais utilisée à l'exécution
RUN SECRET_KEY=build-only-not-used DEBUG=False python manage.py collectstatic --noinput

# Utilisateur non-root
RUN useradd --create-home --uid 10001 app \
    && mkdir -p /app/media \
    && chown -R app:app /app/media

USER app

EXPOSE 8000

# Migrations au démarrage (une seule instance web). Les workers Gunicorn lisent les logs sur stdout/stderr.
CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn PGStock.wsgi:application --bind 0.0.0.0:8000 --workers ${GUNICORN_WORKERS:-3} --timeout 60 --access-logfile - --error-logfile -"]
