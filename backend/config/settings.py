"""Settings. No database or login. Secrets come from the environment (locally: backend/.env)."""
import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_list(name: str, default: str = "") -> list:
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


DEBUG = os.environ.get("DJANGO_DEBUG", "0") == "1"
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured("Set DJANGO_SECRET_KEY (or DJANGO_DEBUG=1 for local development).")
    SECRET_KEY = "local-development-only"

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
if os.environ.get("RENDER_EXTERNAL_HOSTNAME"):   # set by Render
    ALLOWED_HOSTS.append(os.environ["RENDER_EXTERNAL_HOSTNAME"])
# Set by Vercel: the address of the site, and the one of this deployment.
ALLOWED_HOSTS += [os.environ[name] for name in ("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL") if os.environ.get(name)]
# Render and Vercel end HTTPS in front of the app and redirect http:// themselves.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_HSTS_SECONDS = 0 if DEBUG else 365 * 24 * 3600
SILENCED_SYSTEM_CHECKS = [
    "security.W002", "security.W003", "security.W005", "security.W008", "security.W021",   # no pages or cookies here
]

INSTALLED_APPS = [
    "corsheaders",
    "rest_framework",
    "trips",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.gzip.GZipMiddleware",   # a plan is about 135 KB of JSON
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DATABASES = {}
USE_TZ = True
TIME_ZONE = "UTC"

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5180")

DATA_UPLOAD_MAX_MEMORY_SIZE = 5_000_000   # bytes. A trip is about 300, and up to 3 MB with its weather (services/weather.py).

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": [],
    "UNAUTHENTICATED_USER": None,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "EXCEPTION_HANDLER": "trips.api_errors.handle_exception",
    # Proxies in front of the app, for the limits per visitor (trips/throttles.py).
    # With 0 the X-Forwarded-For header is ignored, so it can't be faked.
    "NUM_PROXIES": int(os.environ.get("NUM_PROXIES", "0")),
}

# In-process caches: the app runs as one process with threads, so they are shared by all requests.
_LOCMEM = "django.core.cache.backends.locmem.LocMemCache"
CACHES = {
    "default": {"BACKEND": _LOCMEM, "LOCATION": "default", "OPTIONS": {"MAX_ENTRIES": 4000}},
    # Full-detail routes are around 1 MB each, so keep only a few.
    "routes": {"BACKEND": _LOCMEM, "LOCATION": "routes", "OPTIONS": {"MAX_ENTRIES": 40}},
}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"line": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "line"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
    "loggers": {"trips": {"level": "INFO"}},
}

TOMTOM_API_KEY = os.environ.get("TOMTOM_API_KEY", "")
# US only: with "US,CA" TomTom ranked "Cheyenne Way, Ontario" above "Cheyenne, WY".
GEOCODE_COUNTRIES = os.environ.get("GEOCODE_COUNTRIES", "US")
