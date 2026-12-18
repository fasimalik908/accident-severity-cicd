# Flask prediction API (LightGBM model) for the US accident Severity classifier.
# Python 3.14 matches the CI workflow and ml-service/requirements.txt.
FROM python:3.14-slim

# LightGBM's Linux wheel needs the OpenMP runtime (libgomp).
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FLASK_HOST=0.0.0.0

WORKDIR /app
COPY requirements.txt .
# Retries/timeout make the install robust to short network drops; the cache mount speeds up rebuilds.
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --retries 10 --timeout 60 -r requirements.txt

# App code, input schema, model bundle and tests (tests let CI run pytest in the image).
# The code lives in /app/ml-service so the tests find files the same way as in the
# repository (ROOT/ml-service/...).
WORKDIR /app/ml-service
COPY . .

EXPOSE 5000

# Healthy once Flask answers GET /health (python urllib: the slim image has no curl).
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
    CMD ["python", "-c", "import sys, urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:5000/health', timeout=4).status == 200 else 1)"]

CMD ["python", "app.py"]
