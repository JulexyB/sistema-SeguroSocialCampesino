#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Sistema SSC Estancia Vieja — actualizar el servidor con una versión nueva
#
#  Uso (como root):
#     bash actualizar.sh /root/ssc-sistema.tar.gz
#
#  Antes de tocar nada hace un respaldo de la base de datos.
#  No modifica la configuración (.env), los respaldos ni los datos.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

PAQUETE="${1:-/root/ssc-sistema.tar.gz}"
DESTINO=/var/www/ssc
PHPV=8.3

if [[ $EUID -ne 0 ]]; then echo "Ejecuta el script como root (o con sudo)."; exit 1; fi
[[ -f "$PAQUETE" ]] || { echo "No encuentro el paquete $PAQUETE"; exit 1; }
[[ -f "$DESTINO/api/.env" ]] || { echo "El sistema no está instalado. Usa primero instalar-servidor.sh"; exit 1; }

paso() { echo; echo "══> $*"; }
artisan() { sudo -u www-data php "$DESTINO/api/artisan" "$@"; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"; artisan up >/dev/null 2>&1 || true' EXIT
tar xzf "$PAQUETE" -C "$TMP"
[[ -f "$TMP/api/artisan" ]] || { echo "El paquete no contiene el sistema (falta api/)."; exit 1; }

paso "Respaldo de la base de datos antes de actualizar"
artisan respaldo:crear

paso "Modo mantenimiento"
artisan down --retry=30 || true

paso "Copiando la versión nueva"
rsync -a --delete --exclude .env --exclude 'storage/' --exclude 'vendor/' --exclude 'bootstrap/cache/' \
  "$TMP/api/" "$DESTINO/api/"
rsync -a --delete --exclude 'node_modules/' --exclude 'dist/' --exclude .env.production.local \
  "$TMP/frontend/" "$DESTINO/frontend/"
rsync -a --delete "$TMP/deploy/" "$DESTINO/deploy/"

paso "Librerías de PHP"
cd "$DESTINO/api"
COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --optimize-autoloader --no-interaction --no-progress
chown -R root:root "$DESTINO/api/app" "$DESTINO/api/vendor"
chown -R www-data:www-data "$DESTINO/api/storage" "$DESTINO/api/bootstrap/cache"

paso "Cambios en la base de datos"
artisan migrate --force
artisan optimize:clear >/dev/null
artisan optimize
systemctl reload php$PHPV-fpm

paso "Compilando la página web"
cd "$DESTINO/frontend"
npm ci --no-audit --no-fund --loglevel=error
npm run build

artisan up
echo
echo "  ✓ Sistema actualizado. Puedes borrar el paquete: rm $PAQUETE"
