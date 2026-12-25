"""Settings of the production server. gunicorn reads this file by itself and listens on $PORT.

There is no access log, because Render's health check would add a line every few seconds. Django logs
every request that fails, and planner.py logs every plan.
"""

# One process, because the caches and the limits per visitor live in its memory.
# Threads, because a plan mostly waits for TomTom and Open-Meteo.
workers = 1
worker_class = "gthread"
threads = 16

timeout = 120   # a small free server can need more than the default 30 s to start
