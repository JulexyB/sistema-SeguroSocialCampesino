# Poner el sistema en internet

Guía para instalar el Sistema SSC Estancia Vieja en un servidor propio (VPS) con dominio y conexión segura (https).

Al terminar quedan funcionando:

| Dirección | Para qué |
|---|---|
| `https://midominio.com` | Página web de Directiva, Secretaría y socios |
| `https://api.midominio.com` | Servidor que usan la web y la app móvil |

Además quedan configurados el ciclo automático de cuotas (cada hora), el respaldo diario de la base de datos (23:00), las actualizaciones de seguridad del servidor y el cortafuegos.

---

## Lo que necesitas

1. **Un dominio `.com`** (aprox. $10–15 al año). Se compra en cualquier registrador: Cloudflare, Namecheap, Porkbun, GoDaddy…
2. **Un servidor VPS** (aprox. $5–12 al mes) con:
   - Sistema: **Ubuntu 24.04 LTS**
   - Memoria: **2 GB** recomendado (1 GB funciona, más lento al instalar)
   - Disco: 25 GB o más
   - Proveedores: DigitalOcean, Hetzner, Vultr, Contabo, Linode… Elige una región cercana (por ejemplo, Estados Unidos este).
3. En tu PC: el proyecto con **todo guardado en git** y PostgreSQL funcionando (para copiar los datos).

> Crea las cuentas del dominio y del servidor con un correo de la organización (o pásalas a la organización al entregar el sistema). Guarda las claves en un lugar seguro.

---

## Paso 1. Apuntar el dominio al servidor

Cuando crees el servidor, el proveedor te da su **dirección IP** (por ejemplo `203.0.113.10`).

En el panel del dominio, sección **DNS**, crea tres registros de tipo **A**:

| Tipo | Nombre | Valor |
|---|---|---|
| A | `@` | IP del servidor |
| A | `www` | IP del servidor |
| A | `api` | IP del servidor |

Los cambios pueden tardar de unos minutos a unas horas. Si usas Cloudflare, deja la nube en **gris** (solo DNS) para estos tres registros.

## Paso 2. Preparar los archivos en tu PC

En la carpeta del proyecto, abre PowerShell y ejecuta:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\preparar-paquete.ps1
```

Se crean dos archivos en `deploy\salida\`:

- `ssc-sistema.tar.gz`: el sistema (última versión guardada en git).
- `ssc-datos.dump`: copia de la base de datos de tu PC (socios, cuotas, recibos, configuración…).

> `ssc-datos.dump` tiene datos personales de los socios. No lo envíes por correo ni lo compartas. Bórralo cuando ya esté en el servidor.

## Paso 3. Subirlos al servidor

En la misma ventana (cambia la IP por la de tu servidor):

```powershell
scp deploy\salida\ssc-sistema.tar.gz deploy\salida\ssc-datos.dump root@203.0.113.10:/root/
```

Te pedirá la clave del servidor (o usará tu llave SSH).

## Paso 4. Instalar

Entra al servidor:

```powershell
ssh root@203.0.113.10
```

Y dentro del servidor (cambia el dominio y el correo):

```bash
mkdir -p /root/ssc && tar xzf /root/ssc-sistema.tar.gz -C /root/ssc
bash /root/ssc/deploy/instalar-servidor.sh midominio.com correo@ejemplo.com
```

Tarda entre 5 y 15 minutos. El correo se usa solo para avisos del certificado de seguridad (Let's Encrypt).

Al final verás algo así:

```
  ✓ Sistema instalado
    Web:  https://midominio.com
    API:  https://api.midominio.com/api
```

- **Si dice "falta https"**: el dominio aún no apuntaba al servidor. Espera unos minutos y vuelve a ejecutar el mismo comando `bash /root/ssc/deploy/instalar-servidor.sh …`. No se pierde nada.
- Cuando todo esté bien, borra la copia de datos: `rm /root/ssc-datos.dump` (y también la de tu PC en `deploy\salida\`).

## Paso 5. Probar

1. Abre `https://midominio.com` e ingresa con tu cuenta de Directiva.
2. Revisa que estén los socios, las cuotas y los recibos.
3. En **Respaldos**, crea un respaldo manual para comprobar que funcionan.
4. **Cambia las contraseñas de prueba** (por ejemplo, la cuenta de Secretaría de prueba) desde **Usuarios**.

## Paso 6. App móvil con la dirección del servidor

En `mobile/eas.json`, cambia `TU-DOMINIO.com` por tu dominio en los perfiles `apk` y `production`:

```json
"EXPO_PUBLIC_API_URL": "https://api.midominio.com/api"
```

Luego, dentro de la carpeta `mobile`:

```powershell
eas build -p android --profile apk
```

Ese APK se instala directamente en los celulares. (El perfil `production` genera el formato para publicar en Google Play.) Las versiones de prueba que apuntaban a tu PC dejarán de servir: hay que instalar la nueva.

---

## Actualizar el sistema más adelante

Cuando hagas cambios (y los guardes en git):

```powershell
powershell -ExecutionPolicy Bypass -File deploy\preparar-paquete.ps1 -SinDatos
scp deploy\salida\ssc-sistema.tar.gz root@203.0.113.10:/root/
ssh root@203.0.113.10 "bash /var/www/ssc/deploy/actualizar.sh /root/ssc-sistema.tar.gz"
```

La actualización hace primero un respaldo de la base de datos, pone el sistema en mantenimiento unos segundos, aplica los cambios y lo vuelve a abrir. **Nunca** vuelvas a subir `ssc-datos.dump` en una actualización: los datos del servidor son los que valen desde la instalación.

## Respaldos

- El servidor guarda un respaldo diario a las 23:00 y conserva los últimos 30.
- **Importante:** esos respaldos están en el mismo servidor. Si el servidor se pierde, se pierden con él. Una vez por semana, descarga el último desde **Respaldos** en la web y guárdalo en otro lugar (computadora de la organización, unidad externa o nube).
- Muchos proveedores ofrecen "backups" o "snapshots" automáticos del servidor por un costo adicional pequeño; vale la pena activarlos.

## Dónde está cada cosa en el servidor

| Qué | Dónde |
|---|---|
| Sistema | `/var/www/ssc` |
| Configuración | `/var/www/ssc/api/.env` |
| Clave de la base de datos | `/root/.ssc-db-pass` |
| Respaldos | `/var/www/ssc/api/storage/app/respaldos` |
| Registro de errores | `/var/www/ssc/api/storage/logs` |
| Tareas automáticas | `/etc/cron.d/ssc` |
| Configuración web (nginx) | `/etc/nginx/sites-available/ssc` |

## Costos aproximados

| Concepto | Costo |
|---|---|
| Dominio `.com` | $10–15 al año |
| Servidor VPS | $5–12 al mes |
| Certificado https | Gratis (Let's Encrypt, se renueva solo) |
| Cuenta de Expo (app) | Gratis en el plan básico |
| Google Play (opcional, para publicar la app) | $25 una sola vez |
