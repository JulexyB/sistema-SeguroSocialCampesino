# Instalación desde cero del Sistema SSC Estancia Vieja

Guía para instalar y ejecutar el sistema en una computadora con **Windows 10 u 11** que no tiene nada instalado. Al terminar quedan funcionando, en la misma computadora:

| Parte | Tecnología | Dirección |
|---|---|---|
| Servidor (API REST) | PHP 8.2 + Laravel 12 | `http://localhost:8000/api` |
| Base de datos | PostgreSQL 17 | puerto `5432` |
| Aplicación web (Directiva y Secretaría) | React 19 + Vite + Ant Design | `http://localhost:5173` |
| Aplicación móvil (socios), opcional | Expo (React Native) | en el celular, con Expo Go |

El sistema trae **datos de demostración ficticios** (15 socios inventados, sus cuotas y algunos pagos), para que se pueda probar completo sin usar datos personales reales.

---

## 1. Qué se va a instalar y por qué

| # | Herramienta | Versión | Para qué sirve en el proyecto |
|---|---|---|---|
| 1 | Git | 2.x | Control de versiones del código |
| 2 | XAMPP (solo se usa su PHP) | 8.2.x | PHP es el lenguaje del servidor; Laravel 12 necesita PHP 8.2 o superior |
| 3 | Composer | 2.x | Gestor de dependencias de PHP: descarga Laravel, la librería de JWT y Dompdf (PDF) |
| 4 | PostgreSQL (incluye pgAdmin) | 17.x | Base de datos relacional con transacciones, para que cobros y anulaciones sean consistentes |
| 5 | Node.js (incluye npm) | 24 LTS | Ejecuta las herramientas de la web (Vite) y de la app móvil (Expo) |
| 6 | Visual Studio Code | última | Editor para revisar el código |
| 7 | Expo Go (en el celular), opcional | última | Abre la app móvil del socio sin instalar un APK |

> Si alguna herramienta ya está instalada, basta con comprobar su versión con el comando indicado en cada paso.

Todos los comandos de esta guía se escriben en **PowerShell** (menú Inicio → escribir *PowerShell*). Después de instalar cada herramienta hay que **cerrar y volver a abrir PowerShell**, para que reconozca los comandos nuevos.

En un Windows recién instalado, PowerShell no deja ejecutar `npm`. Se permite una sola vez con:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

> Para una versión resumida, solo con los comandos en orden (incluida la instalación de las herramientas con `winget`), ver [COMANDOS-INSTALACION.md](COMANDOS-INSTALACION.md).

---

## 2. Instalar las herramientas

### 2.1. Git

1. Descargar desde <https://git-scm.com/download/win> e instalar con las opciones por defecto.
2. Comprobar:

```powershell
git --version
```

### 2.2. PHP 8.2 con XAMPP

1. Descargar **XAMPP para Windows con PHP 8.2** desde <https://www.apachefriends.org/es/download.html> e instalarlo en `C:\xampp` (la carpeta por defecto). Del instalador solo se necesita el componente **PHP**; no hace falta iniciar Apache ni MySQL.
2. **Activar las extensiones que usa el proyecto.** Abrir con el Bloc de notas el archivo `C:\xampp\php\php.ini`, buscar estas líneas y quitarles el punto y coma `;` del inicio (si ya no lo tienen, dejarlas así):

```ini
extension=gd
extension=pdo_pgsql
extension=pgsql
extension=zip
```

| Extensión | Por qué se necesita |
|---|---|
| `pdo_pgsql` y `pgsql` | Conexión de Laravel con PostgreSQL |
| `zip` | La usa Composer para descargar paquetes, y el sistema para leer archivos de Excel |
| `gd` | Dibuja el logo en los recibos PDF |

3. **Agregar PHP al PATH** (para poder escribir `php` en cualquier carpeta): menú Inicio → *Editar las variables de entorno del sistema* → **Variables de entorno** → en *Variables del sistema* elegir **Path** → **Editar** → **Nuevo** → escribir `C:\xampp\php` → Aceptar en todas las ventanas.
4. Cerrar y abrir PowerShell, y comprobar:

```powershell
php -v
php -m
```

`php -v` debe mostrar **PHP 8.2**, y en la lista de `php -m` deben aparecer `gd`, `pdo_pgsql`, `pgsql` y `zip`.

### 2.3. Composer

1. Descargar `Composer-Setup.exe` desde <https://getcomposer.org/download/> e instalar. Cuando pregunte por PHP, elegir `C:\xampp\php\php.exe`.
2. Comprobar:

```powershell
composer -V
```

### 2.4. PostgreSQL 17

1. Descargar el instalador de **PostgreSQL 17 para Windows** desde <https://www.postgresql.org/download/windows/> (enlace al instalador de EDB).
2. Instalar con las opciones por defecto (incluye **pgAdmin 4**). Durante la instalación:
   - Escribir una **contraseña para el usuario `postgres`** y anotarla: se usará en el paso 4.
   - Dejar el puerto **5432**.
   - Al final se puede cerrar *Stack Builder* sin instalar nada.
3. **Agregar sus programas al PATH**, igual que con PHP: agregar `C:\Program Files\PostgreSQL\17\bin`.
4. Cerrar y abrir PowerShell, y comprobar:

```powershell
psql --version
```

### 2.5. Node.js

1. Descargar la versión **LTS** desde <https://nodejs.org/> e instalar con las opciones por defecto.
2. Comprobar:

```powershell
node -v
npm -v
```

### 2.6. Visual Studio Code

Descargar desde <https://code.visualstudio.com/> e instalar. Extensiones recomendadas (opcionales): *PHP Intelephense*, *Laravel Extra Intellisense* y *ES7+ React snippets*.

---

## 3. Obtener el código

1. Clonar el repositorio de GitHub (<https://github.com/JulexyB/sistema-SeguroSocialCampesino>) en **`C:\proyectos\ssc-estancia-vieja`**:

```powershell
mkdir C:\proyectos -Force
cd C:\proyectos
git clone https://github.com/JulexyB/sistema-SeguroSocialCampesino.git ssc-estancia-vieja
```

   - Si el repositorio es privado, primero hay que aceptar la invitación de colaborador; al clonar, Git abre el navegador para iniciar sesión en GitHub.
   - Evitar el Escritorio, *Descargas* u OneDrive: las rutas largas o sincronizadas pueden dar errores al instalar dependencias.
2. Abrir esa carpeta en Visual Studio Code (`code C:\proyectos\ssc-estancia-vieja`, o **Archivo → Abrir carpeta**). Tiene esta estructura:

| Carpeta | Contenido |
|---|---|
| `api` | Servidor en Laravel: API REST, reglas de negocio, base de datos, PDF y pruebas |
| `frontend` | Aplicación web en React para la Directiva y la Secretaría |
| `mobile` | Aplicación móvil en Expo (React Native) para los socios |
| `deploy` | Scripts y guías para instalar el sistema en un servidor de internet |
| `docs` | Esta guía |

> Las carpetas `vendor` (librerías de PHP) y `node_modules` (librerías de JavaScript) **no están en el repositorio**: se descargan en los pasos siguientes con Composer y npm. Así el código pesa poco y cada instalación descarga las versiones exactas indicadas en `composer.lock` y `package-lock.json`.

---

## 4. Crear la base de datos

Se crean dos bases: una para el sistema y otra que usan las pruebas automatizadas (que se borra y se vuelve a crear en cada prueba, sin tocar los datos del sistema).

**Opción A, con PowerShell** (pide la contraseña de `postgres`):

```powershell
psql -U postgres -c "CREATE DATABASE ssc_estancia_vieja;"
psql -U postgres -c "CREATE DATABASE ssc_estancia_vieja_test;"
```

**Opción B, con pgAdmin 4:** conectar al servidor *PostgreSQL 17* → clic derecho en **Databases** → **Create → Database…** → nombre `ssc_estancia_vieja` → **Save**. Repetir con `ssc_estancia_vieja_test`.

Las tablas **no se crean a mano**: las crea Laravel en el paso siguiente con sus *migraciones*.

---

## 5. Configurar e iniciar el servidor (API Laravel)

En PowerShell:

```powershell
cd C:\proyectos\ssc-estancia-vieja\api
composer install
copy .env.example .env
```

| Comando | Qué hace |
|---|---|
| `composer install` | Descarga en `vendor` las librerías indicadas en `composer.json` (Laravel 12, tymon/jwt-auth, Dompdf…) |
| `copy .env.example .env` | Crea el archivo de configuración de esta instalación a partir de la plantilla |

Abrir `api\.env` en Visual Studio Code y escribir la contraseña de PostgreSQL del paso 2.4:

```ini
DB_PASSWORD=la_contraseña_de_postgres
```

Luego:

```powershell
php artisan key:generate
php artisan jwt:secret
php artisan migrate --seed
php artisan db:seed --class=DemoSeeder
php artisan serve
```

| Comando | Qué hace |
|---|---|
| `php artisan key:generate` | Genera la clave con la que Laravel cifra datos internos (`APP_KEY` en `.env`) |
| `php artisan jwt:secret` | Genera la clave con la que se firman los tokens de inicio de sesión (`JWT_SECRET`) |
| `php artisan migrate --seed` | Ejecuta las **32 migraciones** (crean y evolucionan las tablas) y los *seeders* básicos: los roles (Directiva, Secretaría, Socio), las 3 categorías de aportación y la cuenta de la Directiva |
| `php artisan db:seed --class=DemoSeeder` | Carga los datos de demostración ficticios: una cuenta de Secretaría y una de Socio, 15 socios, sus cuotas de los últimos 3 meses y 13 pagos con recibo |
| `php artisan serve` | Inicia el servidor en `http://localhost:8000` |

Al terminar `DemoSeeder` debe aparecer:

```
Demostración lista: 15 socios, 45 cuotas, 13 recibos.
```

**Dejar esta ventana de PowerShell abierta**: es el servidor. Para comprobarlo, abrir en el navegador <http://localhost:8000/api/config/publica>: debe mostrar los datos de la organización en formato JSON.

**Tareas automáticas (opcional).** El sistema tiene tareas programadas en Laravel: el ciclo de cuotas (cada hora genera las cuotas del mes y marca las vencidas) y el respaldo diario de la base de datos (23:00). Para que se ejecuten mientras se usa el sistema, abrir otra ventana de PowerShell:

```powershell
cd C:\proyectos\ssc-estancia-vieja\api
php artisan schedule:work
```

Para ver la lista de tareas y su próxima ejecución: `php artisan schedule:list`. En un servidor de internet esto queda configurado solo (ver `deploy/README.md`).

---

## 6. Configurar e iniciar la aplicación web

Abrir **otra** ventana de PowerShell:

```powershell
cd C:\proyectos\ssc-estancia-vieja\frontend
npm install
copy .env.example .env
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm install` | Descarga en `node_modules` las librerías de `package.json` (React 19, React Router, Ant Design, Axios, Vite) |
| `copy .env.example .env` | Configura la dirección del servidor: `VITE_API_URL=http://localhost:8000/api` |
| `npm run dev` | Inicia Vite, el servidor de desarrollo de la web, en `http://localhost:5173` |

Abrir <http://localhost:5173> e ingresar con una de estas cuentas de demostración:

| Rol | Correo | Contraseña | Qué puede hacer |
|---|---|---|---|
| Directiva | `directiva@ssc-estanciavieja.ec` | `Admin123!` | Todo: panel, balance, anulaciones, configuración, bitácora, usuarios |
| Secretaría | `secretaria@ssc-estanciavieja.ec` | `Secre123!` | Trabajo diario: socios, cobros, recibos, reuniones, morosos |
| Socio | `socio@ssc-estanciavieja.ec` | `Socio123!` | Solo su propia información (en la web o en la app) |

---

## 7. Ejecutar las pruebas automatizadas

Con el servidor detenido o en otra ventana de PowerShell:

```powershell
cd C:\proyectos\ssc-estancia-vieja\api
php artisan test
```

Resultado esperado: **63 pruebas aprobadas (513 verificaciones)**. Las pruebas usan la base `ssc_estancia_vieja_test` (configurada en `api\phpunit.xml`), así que no modifican los datos del sistema.

---

## 8. Aplicación móvil (opcional)

La app del socio se abre en un celular Android con **Expo Go**. El celular y la computadora deben estar **en la misma red WiFi**.

1. En el celular, instalar **Expo Go** desde Google Play.
2. Averiguar la IP de la computadora en PowerShell con `ipconfig` (línea *Dirección IPv4*, por ejemplo `192.168.1.50`).
3. Detener el servidor del paso 5 (`Ctrl + C`) e iniciarlo de nuevo **abierto a la red**:

```powershell
cd C:\proyectos\ssc-estancia-vieja\api
php artisan serve --host=0.0.0.0 --port=8000
```

   Si Windows pregunta por el **Firewall**, permitir el acceso en redes privadas.

4. En otra ventana de PowerShell (cambiar la IP por la del paso 2):

```powershell
cd C:\proyectos\ssc-estancia-vieja\mobile
npm install
"EXPO_PUBLIC_API_URL=http://192.168.1.50:8000/api" | Out-File -Encoding ascii .env
npx expo start
```

5. Escanear el código QR que aparece con la app **Expo Go** e ingresar con la cuenta de **Socio**.

---

## 9. Recorrido sugerido para comprobar que funciona

1. **Secretaría** → *Mi día*: recibos de hoy y cuotas por vencer.
2. **Socios**: lista ordenada por N° de socio → abrir una ficha y revisar su estado de cuenta mes por mes.
3. **Cuotas** → *Cobrar* en un socio con deuda → elegir las cuotas → **Confirmar pago** → se abre el **comprobante en PDF**.
4. **Morosos**: socios con cuotas vencidas.
5. Cerrar sesión e ingresar como **Directiva** → *Panel de control*, *Balance* (ingresos del período) y *Bitácora* (cada acción con usuario, fecha y hora).
6. Desde **Comprobantes**, anular un recibo indicando el motivo: la cuota vuelve a quedar pendiente y el balance se actualiza.
7. (Opcional) En la app móvil, con la cuenta de **Socio**: deuda, cuotas, recibos y avisos.

---

## 10. Problemas frecuentes

| Mensaje o síntoma | Causa y solución |
|---|---|
| `npm.ps1 no se puede cargar… la ejecución de scripts está deshabilitada` | Ejecutar `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (sección 1) |
| `php` / `composer` / `psql` no se reconoce como comando | Falta agregarlo al PATH (pasos 2.2 y 2.4) o no se reabrió PowerShell |
| `could not find driver` al migrar | Falta activar `pdo_pgsql` y `pgsql` en `C:\xampp\php\php.ini` (paso 2.2) |
| `composer install` pide la extensión `zip` | Falta activar `extension=zip` en `php.ini` |
| `password authentication failed for user "postgres"` | La contraseña de `DB_PASSWORD` en `api\.env` no es la del paso 2.4 |
| `database "ssc_estancia_vieja" does not exist` | Falta crear la base (paso 4) |
| La web muestra error de conexión al iniciar sesión | El servidor del paso 5 no está abierto, o `VITE_API_URL` en `frontend\.env` no apunta a `http://localhost:8000/api` |
| `Failed to listen on 127.0.0.1:8000` | El puerto está ocupado: usar `php artisan serve --port=8001` y cambiar `VITE_API_URL` a ese puerto |
| Las pruebas fallan al conectar | Falta crear la base `ssc_estancia_vieja_test` (paso 4) |
| La app móvil no carga datos | Celular y PC en redes distintas, firewall bloqueando PHP o IP incorrecta en `mobile\.env` |
| `La base ya tiene socios: los datos de demostración solo se cargan en una instalación vacía` | Es una protección: `DemoSeeder` no se mezcla con datos reales. Para empezar de cero: `php artisan migrate:fresh --seed` y luego `php artisan db:seed --class=DemoSeeder` (**borra todas las tablas**) |
