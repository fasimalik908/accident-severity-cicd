# PHP REST API (Apache + mod_php) for the US-Accidents severity research platform.
# Stage 1 installs production Composer dependencies; stage 2 is the runtime image.
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress --prefer-dist --optimize-autoloader --no-scripts --ignore-platform-reqs
COPY src ./src
RUN composer dump-autoload --no-dev --optimize

FROM php:8.4-apache

# pdo_sqlite and curl are already compiled into the official image.
RUN a2enmod rewrite headers \
    && sed -ri 's#/var/www/html#/var/www/html/public#g' /etc/apache2/sites-available/000-default.conf \
    && printf '<Directory /var/www/html/public>\n    AllowOverride All\n    Require all granted\n</Directory>\nServerName localhost\n' \
       > /etc/apache2/conf-available/app.conf \
    && a2enconf app \
    && mkdir -p /var/www/data \
    && chown www-data:www-data /var/www/data

ENV DB_PATH=/var/www/data/app.sqlite \
    ML_SERVICE_URL=http://ml-service:5000 \
    ALLOWED_ORIGINS=http://localhost:4200 \
    TOKEN_TTL_HOURS=24

WORKDIR /var/www/html
COPY --from=vendor /app/vendor ./vendor
COPY public ./public
COPY src ./src

VOLUME ["/var/www/data"]
EXPOSE 80

HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=6 \
    CMD curl -fsS http://127.0.0.1/api/health || exit 1
