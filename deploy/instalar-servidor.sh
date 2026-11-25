#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Sistema SSC Estancia Vieja — instalación en un servidor Ubuntu 24.04
#
#  Uso (como root, en un servidor recién creado):
#     bash instalar-servidor.sh midominio.com correo@ejemplo.com
#
#  Deja funcionando:
#     https://midominio.com        → página web (Directiva, Secretaría, socios)
#     https://api.midominio.com    → servidor que usan la web y la app móvil
#  Si existe /root/ssc-datos.dump (copia de la base de tu PC), restaura esos datos.
#  Se puede volver a ejecutar sin perder nada (por ejemplo, para activar https después).
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

DOMINIO="${1:-}"
CORREO="${2:-}"
if [[ -z "$DOMINIO" || -z "$CORREO" ]]; then
  echo "Uso: bash instalar-servidor.sh midominio.com correo@ejemplo.com"
  exit 1
fi
if [[ $EUID -ne 0 ]]; then echo "Ejecuta el script como root (o con sudo)."; exit 1; fi

DOMINIO="${DOMINIO#https://}"; DOMINIO="${DOMINIO#http://}"; DOMINIO="${DOMINIO#www.}"; DOMINIO="${DOMINIO%%/*}"
API="api.$DOMINIO"
ORIGEN="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"   # carpeta que contiene api/ y frontend/
DESTINO=/var/www/ssc
DATOS="${DATOS:-/root/ssc-datos.dump}"
DB=ssc_estancia_vieja
DBUSER=ssc
PHPV=8.3
PGBIN=/usr/lib/postgresql/17/bin

paso() { echo; echo "══> $*"; }
aviso() { echo "  ⚠  $*"; }

[[ -f "$ORIGEN/api/artisan" && -f "$ORIGEN/frontend/package.json" ]] \
  || { echo "No encuentro api/ y frontend/ junto a la carpeta deploy/. Extrae el paquete completo."; exit 1; }
grep -q 'VERSION_ID="24.04"' /etc/os-release || aviso "Este script está preparado para Ubuntu 24.04."

export DEBIAN_FRONTEND=noninteractive

# ── Sistema ─────────────────────────────────────────────────────────────────
paso "Memoria de intercambio (para compilar en servidores pequeños)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

paso "Zona horaria de Ecuador"
timedatectl set-timezone America/Guayaquil

paso "Paquetes del sistema (nginx, PHP $PHPV, certificados, seguridad)"
apt-get update -y
apt-get install -y ca-certificates curl gnupg unzip git rsync openssl ufw fail2ban unattended-upgrades \
  nginx certbot python3-certbot-nginx composer \
  php$PHPV-fpm php$PHPV-cli php$PHPV-pgsql php$PHPV-mbstring php$PHPV-xml php$PHPV-zip \
  php$PHPV-gd php$PHPV-curl php$PHPV-intl php$PHPV-bcmath

paso "PostgreSQL 17 (la misma versión que en la PC de desarrollo)"
if [[ ! -x "$PGBIN/pg_dump" ]]; then
  apt-get install -y postgresql-common
  /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
  apt-get install -y postgresql-17
fi

paso "Node.js 22 (para compilar la página web)"
if ! node -v 2>/dev/null | grep -qE '^v(2[2-9]|[3-9][0-9])\.'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

paso "Actualizaciones de seguridad automáticas y cortafuegos"
echo 'APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";' > /etc/apt/apt.conf.d/20auto-upgrades
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null
systemctl enable --now fail2ban >/dev/null

# ── Base de datos ───────────────────────────────────────────────────────────
paso "Base de datos"
if [[ -f /root/.ssc-db-pass ]]; then
  DBPASS="$(cat /root/.ssc-db-pass)"
else
  DBPASS="$(openssl rand -hex 24)"
  echo "$DBPASS" > /root/.ssc-db-pass
  chmod 600 /root/.ssc-db-pass
fi
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DBUSER'" | grep -q 1; then
  sudo -u postgres psql -qc "CREATE ROLE $DBUSER LOGIN PASSWORD '$DBPASS'"
fi
BD_NUEVA=0
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB'" | grep -q 1; then
  sudo -u postgres createdb -O "$DBUSER" "$DB"
  BD_NUEVA=1
fi

# ── Código ──────────────────────────────────────────────────────────────────
paso "Copiando el sistema a $DESTINO"
mkdir -p "$DESTINO"
if [[ "$ORIGEN" != "$DESTINO" ]]; then
  rsync -a --exclude .env --exclude 'storage/' --exclude 'vendor/' --exclude 'node_modules/' --exclude 'dist/' \
    "$ORIGEN/api" "$ORIGEN/frontend" "$ORIGEN/deploy" "$DESTINO/"
  rsync -a --ignore-existing "$ORIGEN/api/storage/" "$DESTINO/api/storage/" 2>/dev/null || true
fi
mkdir -p "$DESTINO"/api/storage/{app/respaldos,framework/{cache/data,sessions,views},logs} "$DESTINO/api/bootstrap/cache"

ENVF="$DESTINO/api/.env"
if [[ ! -f "$ENVF" ]]; then
  paso "Configuración del servidor (.env)"
  cat > "$ENVF" <<EOF
APP_NAME="SSC Estancia Vieja"
APP_ENV=production
APP_KEY=
APP_DEBUG=false
APP_URL=https://$API
APP_LOCALE=es
APP_FALLBACK_LOCALE=es

LOG_CHANNEL=stack
LOG_STACK=daily
LOG_LEVEL=warning

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=$DB
DB_USERNAME=$DBUSER
DB_PASSWORD=$DBPASS

SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync
FILESYSTEM_DISK=local
BROADCAST_CONNECTION=log
MAIL_MAILER=log

# Web que puede usar la API
CORS_ORIGINS=https://$DOMINIO,https://www.$DOMINIO

# Respaldos automáticos de la base de datos
PG_DUMP_PATH=$PGBIN/pg_dump
RESPALDO_HORA=23:00
RESPALDOS_CONSERVAR=30

JWT_SECRET=
EOF
fi

paso "Librerías de PHP"
cd "$DESTINO/api"
COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --optimize-autoloader --no-interaction --no-progress

grep -q '^APP_KEY=base64:' "$ENVF" || php artisan key:generate --force
grep -qE '^JWT_SECRET=.+' "$ENVF" || php artisan jwt:secret --force

paso "Permisos"
chown -R root:root "$DESTINO"
chown -R www-data:www-data "$DESTINO/api/storage" "$DESTINO/api/bootstrap/cache"
chown root:www-data "$ENVF"
chmod 640 "$ENVF"
artisan() { sudo -u www-data php "$DESTINO/api/artisan" "$@"; }

RESTAURADA=0
if [[ $BD_NUEVA -eq 1 && -f "$DATOS" ]]; then
  paso "Restaurando los datos de tu PC ($DATOS)"
  PGPASSWORD="$DBPASS" "$PGBIN/pg_restore" -h 127.0.0.1 -U "$DBUSER" -d "$DB" \
    --no-owner --no-privileges --single-transaction --exit-on-error "$DATOS" \
    || { echo "No se pudo restaurar la copia. La base quedó vacía; revisa el archivo y vuelve a intentarlo."; \
         sudo -u postgres dropdb "$DB"; exit 1; }
  RESTAURADA=1
fi

paso "Estructura de la base de datos"
artisan migrate --force
if [[ $BD_NUEVA -eq 1 && $RESTAURADA -eq 0 ]]; then
  artisan db:seed --force
  aviso "Base nueva sin datos: se creó la cuenta directiva@ssc-estanciavieja.ec con la clave Admin123!  — CÁMBIALA al ingresar."
fi
artisan optimize

paso "PHP: tamaño de archivos (importar Excel) y seguridad"
cat > /etc/php/$PHPV/fpm/conf.d/99-ssc.ini <<EOF
upload_max_filesize = 10M
post_max_size = 12M
expose_php = Off
date.timezone = America/Guayaquil
EOF
systemctl restart php$PHPV-fpm

# ── Página web ──────────────────────────────────────────────────────────────
paso "Compilando la página web"
cd "$DESTINO/frontend"
echo "VITE_API_URL=https://$API/api" > .env.production.local
npm ci --no-audit --no-fund --loglevel=error
npm run build

# ── Nginx ───────────────────────────────────────────────────────────────────
paso "Servidor web (nginx)"
cat > /etc/nginx/snippets/ssc-seguridad.conf <<'EOF'
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "SAMEORIGIN" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
EOF
cat > /etc/nginx/conf.d/ssc-general.conf <<'EOF'
server_tokens off;
gzip_vary on;
gzip_min_length 1024;
gzip_types text/plain text/css application/javascript application/json image/svg+xml;
EOF
if [[ ! -f /etc/nginx/sites-available/ssc ]] || ! grep -q "managed by Certbot" /etc/nginx/sites-available/ssc; then
cat > /etc/nginx/sites-available/ssc <<EOF
# Página web
server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO www.$DOMINIO;
    root $DESTINO/frontend/dist;
    index index.html;
    include snippets/ssc-seguridad.conf;

    location / {
        try_files \$uri \$uri/ /index.html;
    }
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}

# API (Laravel)
server {
    listen 80;
    listen [::]:80;
    server_name $API;
    root $DESTINO/api/public;
    index index.php;
    client_max_body_size 12M;
    include snippets/ssc-seguridad.conf;

    location / {
        try_files \$uri \$uri/ /index.php?\$query_string;
    }
    location ~ \.php\$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php$PHPV-fpm.sock;
        fastcgi_hide_header X-Powered-By;
    }
    location ~ /\.(?!well-known) {
        deny all;
    }
}
EOF
fi
ln -sf /etc/nginx/sites-available/ssc /etc/nginx/sites-enabled/ssc
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

# ── Tareas automáticas ──────────────────────────────────────────────────────
paso "Tareas automáticas (ciclo de cuotas cada hora, respaldo diario)"
echo "* * * * * www-data cd $DESTINO/api && php artisan schedule:run >> /dev/null 2>&1" > /etc/cron.d/ssc
chmod 644 /etc/cron.d/ssc

# ── HTTPS ───────────────────────────────────────────────────────────────────
paso "Certificado de seguridad (https)"
IP="$(curl -4 -fsS --max-time 10 https://ifconfig.me || hostname -I | awk '{print $1}')"
apunta() { getent ahostsv4 "$1" | awk '{print $1}' | grep -qx "$IP"; }
HTTPS=0
if apunta "$DOMINIO" && apunta "www.$DOMINIO" && apunta "$API"; then
  certbot --nginx -d "$DOMINIO" -d "www.$DOMINIO" -d "$API" \
    --non-interactive --agree-tos -m "$CORREO" --redirect && HTTPS=1
else
  aviso "El dominio todavía no apunta a este servidor ($IP)."
  aviso "Revisa los registros DNS (@, www y api → $IP), espera unos minutos y vuelve a ejecutar este mismo script."
fi

# ── Comprobación ────────────────────────────────────────────────────────────
paso "Comprobación"
CODIGO="$(curl -s -o /dev/null -w '%{http_code}' -H "Host: $API" http://127.0.0.1/api/config/publica || true)"
[[ "$CODIGO" == "200" || "$CODIGO" == "301" ]] && echo "  ✓ La API responde" || aviso "La API respondió $CODIGO: revisa $DESTINO/api/storage/logs/"

echo
echo "════════════════════════════════════════════════════════════════════"
if [[ $HTTPS -eq 1 ]]; then
  echo "  ✓ Sistema instalado"
  echo "    Web:  https://$DOMINIO"
  echo "    API:  https://$API/api   (usar esta dirección al generar el APK)"
else
  echo "  ✓ Sistema instalado, falta https (ver aviso de arriba)"
fi
echo "    Clave de la base de datos: /root/.ssc-db-pass"
[[ -f "$DATOS" && $RESTAURADA -eq 1 ]] && echo "    Datos restaurados. Borra la copia: rm $DATOS"
echo "════════════════════════════════════════════════════════════════════"
