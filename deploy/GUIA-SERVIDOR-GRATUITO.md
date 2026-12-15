# Poner el sistema en internet gratis (Oracle Cloud + DuckDNS)

Guía para tener el sistema en internet **sin pagar**, mientras dura el piloto o hasta contratar un servidor propio. Usa:

| Qué | Servicio gratuito |
|---|---|
| Servidor | **Oracle Cloud "Always Free"** (máquina Ubuntu gratis de forma permanente) |
| Dirección web | **DuckDNS** (subdominio gratis, por ejemplo `sscestanciavieja.duckdns.org`) |
| Conexión segura (https) | Let's Encrypt (gratis, ya lo instala el script) |

Al terminar quedan funcionando:

| Dirección | Para qué |
|---|---|
| `https://sscestanciavieja.duckdns.org` | Página web de Directiva, Secretaría y socios |
| `https://api.sscestanciavieja.duckdns.org` | Servidor que usan la web y la app móvil |

> En esta guía se usa el nombre `sscestanciavieja` como ejemplo. Cámbialo por el que elijas en DuckDNS.

Se usa el mismo script de instalación que en la guía principal ([README.md](README.md)); aquí solo cambian los pasos para crear el servidor, la dirección web y la forma de entrar.

---

## Antes de empezar: tenlo en cuenta

- **Es una solución temporal.** Las capas gratuitas pueden cambiar sus condiciones (en 2026 Oracle redujo los recursos gratuitos de sus máquinas Ampere). Para el uso definitivo conviene un servidor pagado y un dominio propio (ver la guía principal).
- **Oracle pide una tarjeta** de crédito o débito al registrarse, solo para verificar la identidad. No cobra mientras uses recursos marcados como **"Always Free"**. No cambies la cuenta a otro plan ni crees recursos que no digan "Always Free".
- **Oracle puede recuperar máquinas gratuitas que pasan mucho tiempo sin uso.** Mientras el sistema se use, no debería pasar; aun así, descarga un respaldo cada semana (Paso 9).
- **Los datos de los socios son personales.** Crea las cuentas con un correo de la organización o pásalas a la organización al entregar el sistema. Guarda las claves y la llave del servidor en un lugar seguro.

## Lo que necesitas

1. Una cuenta en **Oracle Cloud**: <https://cloud.oracle.com/free> (elige como región de inicio una de Estados Unidos, por ejemplo *US East (Ashburn)*; **no se puede cambiar después**).
2. Una cuenta en **DuckDNS**: <https://www.duckdns.org> (se entra con una cuenta de Google o GitHub).
3. En tu PC: el proyecto con **todo guardado en git** y PostgreSQL funcionando (para copiar los datos).

---

## Paso 1. Crear el servidor en Oracle

1. Entra a la consola de Oracle Cloud y ve a **Menú ☰ → Compute → Instances → Create instance**.
2. **Name:** `ssc-servidor`.
3. **Image and shape → Edit:**
   - **Image:** *Canonical Ubuntu* **24.04**.
   - **Shape:** pestaña **Ampere** → **VM.Standard.A1.Flex** con **2 OCPU** y **12 GB** de memoria (debe decir *Always Free-eligible*).
   - Si al crear sale **"Out of capacity"**, prueba otro *Availability domain* o vuelve a intentarlo más tarde. Si sigue sin haber, usa la pestaña **Specialty and previous generation → VM.Standard.E2.1.Micro** (1 GB; funciona, pero es más lento).
4. **Networking:** deja que cree una red nueva (VCN) y marca **Assign a public IPv4 address**.
5. **Add SSH keys:** elige **Generate a key pair for me** y pulsa **Save private key**. Guarda ese archivo (`ssh-key-….key`) en una carpeta segura, por ejemplo `C:\Users\TU_USUARIO\.ssh\ssc-oracle.key`. **Sin esa llave no se puede entrar al servidor.**
6. **Boot volume:** deja el tamaño por defecto.
7. Pulsa **Create**. Cuando el estado diga **Running**, copia la **Public IP address** (por ejemplo `150.136.10.20`).

## Paso 2. Abrir los puertos de la página web en Oracle

Oracle bloquea por defecto todo menos SSH. Hay que permitir la web (puertos 80 y 443):

1. En la página de la instancia, en **Primary VNIC**, entra al enlace de la **Subnet**.
2. Entra a la **Security List** (normalmente *Default Security List for …*).
3. **Add Ingress Rules** y agrega dos reglas:

| Source CIDR | IP Protocol | Destination Port Range |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

## Paso 3. Crear la dirección en DuckDNS

1. En <https://www.duckdns.org>, escribe el nombre que quieras en **sub domain** (por ejemplo `sscestanciavieja`) y pulsa **add domain**.
2. En la casilla **current ip** de ese nombre, escribe la IP pública del Paso 1 y pulsa **update ip**.
3. Comprueba en PowerShell (en tu PC) que las tres direcciones responden con la IP del servidor:

```powershell
nslookup sscestanciavieja.duckdns.org
nslookup www.sscestanciavieja.duckdns.org
nslookup api.sscestanciavieja.duckdns.org
```

Las tres deben mostrar la misma IP del servidor. Puede tardar unos minutos.

> **Si `www.` o `api.` no responden**, no sigas: el script necesita las tres direcciones. En ese caso la alternativa es comprar un dominio (guía principal, Paso 1) y usar el resto de esta guía igual.

## Paso 4. Entrar al servidor

En Oracle el usuario es **`ubuntu`** (no `root`). Desde PowerShell en tu PC:

```powershell
ssh -i C:\Users\TU_USUARIO\.ssh\ssc-oracle.key ubuntu@150.136.10.20
```

La primera vez pregunta si confías en el servidor: escribe `yes`.

**Si dice que la llave tiene permisos demasiado abiertos** (*UNPROTECTED PRIVATE KEY FILE*), ejecuta esto una vez en PowerShell y vuelve a intentar:

```powershell
icacls C:\Users\TU_USUARIO\.ssh\ssc-oracle.key /inheritance:r /grant:r "$($env:USERNAME):R"
```

## Paso 5. Abrir los puertos dentro del servidor

La imagen de Ubuntu de Oracle trae su propio cortafuegos que también bloquea la web. Ya dentro del servidor (Paso 4), ejecuta:

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

Luego escribe `exit` para volver a tu PC.

## Paso 6. Preparar y subir los archivos

En tu PC, dentro de la carpeta del proyecto (igual que en la guía principal):

```powershell
powershell -ExecutionPolicy Bypass -File deploy\preparar-paquete.ps1
```

Se crean `deploy\salida\ssc-sistema.tar.gz` (el sistema) y `deploy\salida\ssc-datos.dump` (copia de la base de datos).

> `ssc-datos.dump` tiene datos personales de los socios. No lo envíes por correo ni lo compartas. Bórralo cuando ya esté en el servidor.

Súbelos al servidor:

```powershell
scp -i C:\Users\TU_USUARIO\.ssh\ssc-oracle.key deploy\salida\ssc-sistema.tar.gz deploy\salida\ssc-datos.dump ubuntu@150.136.10.20:/home/ubuntu/
```

## Paso 7. Instalar

Entra otra vez al servidor (Paso 4) y ejecuta (cambia el nombre de DuckDNS y el correo):

```bash
sudo mv /home/ubuntu/ssc-sistema.tar.gz /home/ubuntu/ssc-datos.dump /root/
sudo mkdir -p /root/ssc && sudo tar xzf /root/ssc-sistema.tar.gz -C /root/ssc
sudo bash /root/ssc/deploy/instalar-servidor.sh sscestanciavieja.duckdns.org correo@ejemplo.com
```

Tarda entre 5 y 15 minutos. El correo se usa solo para avisos del certificado de seguridad (Let's Encrypt).

Al final verás algo así:

```
  ✓ Sistema instalado
    Web:  https://sscestanciavieja.duckdns.org
    API:  https://api.sscestanciavieja.duckdns.org/api
```

- **Si dice "falta https"**: las direcciones de DuckDNS aún no apuntaban al servidor, o los puertos no están abiertos (Pasos 2 y 5). Revísalo y vuelve a ejecutar el mismo comando `sudo bash /root/ssc/deploy/instalar-servidor.sh …`. No se pierde nada.
- Cuando todo esté bien, borra la copia de datos: `sudo rm /root/ssc-datos.dump` (y también la de tu PC en `deploy\salida\`).

## Paso 8. Probar y preparar la app

1. Abre `https://sscestanciavieja.duckdns.org` e ingresa con tu cuenta de Directiva.
2. Revisa que estén los socios, las cuotas y los recibos.
3. En **Respaldos**, crea un respaldo manual para comprobar que funcionan.
4. **Cambia las contraseñas de prueba** desde **Usuarios**.
5. Para la app móvil, en `mobile/eas.json` usa la dirección de DuckDNS en los perfiles `apk` y `production`:

```json
"EXPO_PUBLIC_API_URL": "https://api.sscestanciavieja.duckdns.org/api"
```

y dentro de la carpeta `mobile` genera el instalador:

```powershell
eas build -p android --profile apk
```

## Paso 9. Respaldos (muy importante en un servidor gratuito)

- El servidor guarda un respaldo diario a las 23:00 y conserva los últimos 30, **pero en el mismo servidor**.
- **Una vez por semana**, descarga el último desde **Respaldos** en la web y guárdalo fuera del servidor (computadora de la organización, unidad externa o nube). Si Oracle suspende o borra la máquina gratuita, ese respaldo es lo único que queda.

---

## Actualizar el sistema más adelante

Cuando hagas cambios (y los guardes en git), desde tu PC:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\preparar-paquete.ps1 -SinDatos
scp -i C:\Users\TU_USUARIO\.ssh\ssc-oracle.key deploy\salida\ssc-sistema.tar.gz ubuntu@150.136.10.20:/home/ubuntu/
ssh -i C:\Users\TU_USUARIO\.ssh\ssc-oracle.key ubuntu@150.136.10.20 "sudo bash /var/www/ssc/deploy/actualizar.sh /home/ubuntu/ssc-sistema.tar.gz"
```

**Nunca** vuelvas a subir `ssc-datos.dump` en una actualización: los datos del servidor son los que valen desde la instalación.

## Pasar más adelante a un servidor pagado

1. Descarga el último respaldo desde **Respaldos**.
2. Sigue la guía principal ([README.md](README.md)) con el nuevo servidor y el dominio propio, usando ese respaldo como `ssc-datos.dump`.
3. Genera un APK nuevo con la nueva dirección (las instalaciones con la dirección de DuckDNS dejarán de servir cuando apagues el servidor de Oracle).

## Si algo falla

| Problema | Qué revisar |
|---|---|
| La página no abre (ni con `http://`) | Puertos 80/443 en la Security List (Paso 2) y dentro del servidor (Paso 5) |
| "falta https" al instalar | Que las tres direcciones de DuckDNS den la IP del servidor (Paso 3) |
| No se puede entrar por SSH | Que uses el usuario `ubuntu` y la llave correcta; permisos de la llave (Paso 4) |
| "Out of capacity" al crear la máquina | Otro *Availability domain*, intentar más tarde o usar la máquina **E2.1.Micro** |
| Cambió la IP del servidor | Actualiza la IP en DuckDNS (Paso 3); no hace falta reinstalar |

## Costos

| Concepto | Costo |
|---|---|
| Servidor Oracle Cloud (Always Free) | $0 |
| Dirección DuckDNS | $0 |
| Certificado https (Let's Encrypt) | $0 |
| Cuenta de Expo (app) | $0 en el plan básico |
