# Comandos de instalación – Sistema SSC Estancia Vieja

Lista de comandos, en orden, para instalar el sistema desde cero en **Windows 10/11**. Todos se escriben en **PowerShell**. La explicación de cada paso está en [INSTALACION-DESDE-CERO.md](INSTALACION-DESDE-CERO.md).

> Cuando un instalador pida permisos de administrador, aceptar.
> Lo que está entre `< >` se reemplaza por el valor propio (sin los signos `< >`).

---

## 0. Permitir que PowerShell ejecute npm

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

---

## 1. Instalar las herramientas

```powershell
winget install --id Git.Git -e --accept-package-agreements --accept-source-agreements
winget install --id ApacheFriends.Xampp.8.2 -e --accept-package-agreements
winget install --id PostgreSQL.PostgreSQL.17 -e --interactive --accept-package-agreements
winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements
winget install --id Microsoft.VisualStudioCode -e --accept-package-agreements
```

> En el instalador de PostgreSQL: escribir y **anotar la contraseña del usuario `postgres`**, dejar el puerto **5432** y cerrar *Stack Builder* al final.

### 1.1. Agregar PHP y PostgreSQL al PATH

```powershell
[Environment]::SetEnvironmentVariable("Path", [Environment]::GetEnvironmentVariable("Path","User") + ";C:\xampp\php;C:\Program Files\PostgreSQL\17\bin", "User")
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
```

### 1.2. Activar las extensiones de PHP (gd, pdo_pgsql, pgsql, zip)

```powershell
(Get-Content C:\xampp\php\php.ini) -replace '^;(extension=(gd|pdo_pgsql|pgsql|zip))\s*$', '$1' | Set-Content C:\xampp\php\php.ini
```

### 1.3. Instalar Composer

```powershell
cd C:\xampp\php
php -r "copy('https://getcomposer.org/installer', 'composer-setup.php');"
php composer-setup.php
php -r "unlink('composer-setup.php');"
Set-Content composer.bat '@php "%~dp0composer.phar" %*'
```

### 1.4. Comprobar

```powershell
git --version
php -v
php -m
composer -V
psql --version
node -v
npm -v
```

> `php -v` debe decir **8.2** y en `php -m` deben aparecer `gd`, `pdo_pgsql`, `pgsql` y `zip`.

---

## 2. Descargar el proyecto desde GitHub

```powershell
mkdir C:\proyectos -Force
cd C:\proyectos
git clone https://github.com/JulexyB/sistema-SeguroSocialCampesino.git ssc-estancia-vieja
cd ssc-estancia-vieja
code .
```

> El último nombre (`ssc-estancia-vieja`) es la carpeta donde queda el proyecto; todas las rutas de esta guía la usan. Si el repositorio es privado, primero hay que aceptar la invitación de colaborador; al clonar, Git abre el navegador para iniciar sesión en GitHub.

---

## 3. Crear las bases de datos

```powershell
psql -U postgres -c "CREATE DATABASE ssc_estancia_vieja;"
psql -U postgres -c "CREATE DATABASE ssc_estancia_vieja_test;"
```

> Cada comando pide la contraseña de `postgres` del paso 1 (al escribirla no se ve nada; es normal).

---

## 4. Servidor (API Laravel) – ventana de PowerShell 1

```powershell
cd C:\proyectos\ssc-estancia-vieja\api
composer install
copy .env.example .env
notepad .env
```

> En el Bloc de notas, escribir la contraseña en la línea `DB_PASSWORD=` y guardar.

```powershell
php artisan key:generate
php artisan jwt:secret
php artisan migrate --seed
php artisan db:seed --class=DemoSeeder
php artisan serve
```

> Debe aparecer `Demostración lista: 15 socios, 45 cuotas, 13 recibos.` Comprobar en el navegador: <http://localhost:8000/api/config/publica>. **No cerrar esta ventana.**

---

## 5. Aplicación web – ventana de PowerShell 2

```powershell
cd C:\proyectos\ssc-estancia-vieja\frontend
npm install
copy .env.example .env
npm run dev
```

> Abrir <http://localhost:5173>.

| Rol | Correo | Contraseña |
|---|---|---|
| Directiva | `directiva@ssc-estanciavieja.ec` | `Admin123!` |
| Secretaría | `secretaria@ssc-estanciavieja.ec` | `Secre123!` |
| Socio | `socio@ssc-estanciavieja.ec` | `Socio123!` |

---

## 6. Pruebas automatizadas – ventana de PowerShell 3

```powershell
cd C:\proyectos\ssc-estancia-vieja\api
php artisan test
```

> Resultado esperado: **63 pruebas aprobadas (513 verificaciones)**.

### Tareas automáticas (opcional): ciclo de cuotas y respaldo diario

```powershell
php artisan schedule:list
php artisan schedule:work
```

---

## 7. Aplicación móvil (opcional)

Celular con **Expo Go** (Google Play) y conectado al **mismo WiFi** que la computadora.

```powershell
ipconfig
```

> Anotar la *Dirección IPv4* (por ejemplo `192.168.1.50`).

En la ventana 1, detener el servidor con `Ctrl + C` y volver a iniciarlo abierto a la red:

```powershell
php artisan serve --host=0.0.0.0 --port=8000
```

En la ventana 3:

```powershell
cd C:\proyectos\ssc-estancia-vieja\mobile
npm install
"EXPO_PUBLIC_API_URL=http://<IPv4>:8000/api" | Out-File -Encoding ascii .env
npx expo start
```

> Escanear el código QR con Expo Go e ingresar con la cuenta de **Socio**. Si Windows pregunta por el Firewall, permitir en redes privadas.

---

## Si algo falla

| Error | Comando que lo arregla |
|---|---|
| `npm.ps1 no se puede cargar… la ejecución de scripts está deshabilitada` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `php`, `psql`, `composer` o `git` no se reconoce | Cerrar y abrir PowerShell, o: `$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")` |
| `could not find driver` o Composer pide `zip` | Repetir el paso 1.2 y comprobar con `php -m` |
| `password authentication failed` | `notepad C:\proyectos\ssc-estancia-vieja\api\.env` y corregir `DB_PASSWORD` |
| `Failed to listen on 127.0.0.1:8000` | `php artisan serve --port=8001` y en `frontend\.env` usar `VITE_API_URL=http://localhost:8001/api` |
| `La base ya tiene socios…` al cargar la demostración | `php artisan migrate:fresh --seed` y luego `php artisan db:seed --class=DemoSeeder` (**borra todas las tablas**) |
