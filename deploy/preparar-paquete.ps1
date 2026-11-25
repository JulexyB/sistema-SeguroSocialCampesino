# ─────────────────────────────────────────────────────────────────────────────
#  Sistema SSC Estancia Vieja — preparar los archivos para subir al servidor
#
#  Primera instalación (sistema + copia de los datos de esta PC):
#     powershell -ExecutionPolicy Bypass -File deploy\preparar-paquete.ps1
#
#  Actualización (solo el sistema; los datos ya están en el servidor):
#     powershell -ExecutionPolicy Bypass -File deploy\preparar-paquete.ps1 -SinDatos
#
#  Deja los archivos en deploy\salida\ (esa carpeta no se guarda en git).
# ─────────────────────────────────────────────────────────────────────────────
param([switch]$SinDatos)
$ErrorActionPreference = 'Stop'

$raiz   = Split-Path -Parent $PSScriptRoot
$salida = Join-Path $PSScriptRoot 'salida'
New-Item -ItemType Directory -Force $salida | Out-Null

# El paquete se arma con la última versión guardada en git
$pendientes = git -C $raiz status --porcelain -- api frontend deploy
if ($pendientes) {
    Write-Warning 'Hay cambios que todavía no están guardados en git. El paquete usará la última versión guardada (commit).'
}

$paquete = Join-Path $salida 'ssc-sistema.tar.gz'
git -C $raiz archive --format=tar.gz -o $paquete HEAD api frontend deploy
Write-Host "✓ Sistema: $paquete" -ForegroundColor Green

if (-not $SinDatos) {
    # Datos de conexión de la base local (api\.env)
    $envf = Get-Content (Join-Path $raiz 'api\.env')
    function Leer([string]$clave) {
        $linea = $envf | Where-Object { $_ -match "^$clave=" } | Select-Object -First 1
        return ($linea -replace "^$clave=", '').Trim().Trim('"')
    }
    $pgdump = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_dump.exe' -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if (-not $pgdump) { throw 'No se encontró pg_dump (PostgreSQL) en esta PC.' }

    $datos = Join-Path $salida 'ssc-datos.dump'
    $env:PGPASSWORD = Leer 'DB_PASSWORD'
    try {
        & $pgdump.FullName -h (Leer 'DB_HOST') -p (Leer 'DB_PORT') -U (Leer 'DB_USERNAME') `
            -Fc --no-owner --no-privileges -f $datos (Leer 'DB_DATABASE')
        if ($LASTEXITCODE -ne 0) { throw 'pg_dump no pudo copiar la base de datos.' }
    } finally {
        Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    }
    Write-Host "✓ Datos:   $datos" -ForegroundColor Green
    Write-Warning 'La copia de datos tiene información personal de los socios: no la compartas y bórrala cuando ya esté en el servidor.'
}

Write-Host ''
Write-Host 'Siguiente paso: subir los archivos al servidor (cambia 203.0.113.10 por la IP de tu servidor):' -ForegroundColor Cyan
if ($SinDatos) {
    Write-Host "  scp `"$paquete`" root@203.0.113.10:/root/"
} else {
    Write-Host "  scp `"$paquete`" `"$(Join-Path $salida 'ssc-datos.dump')`" root@203.0.113.10:/root/"
}
