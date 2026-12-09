# Flask prediction API (LightGBM model) for the US accident Severity classifier.
# Python 3.14 matches the CI workflow and backend/requirements.txt.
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
# The code lives in /app/backend so the tests find files the same way as in the repository.
WORKDIR /app/backend
COPY . .

EXPOSE 5000
CMD ["python", "app.py"]
