# Programa el respaldo automático diario en Windows (Programador de tareas).
# Ejecutar UNA vez, en PowerShell, desde la carpeta "api":
#     powershell -ExecutionPolicy Bypass -File .\programar-respaldos.ps1
#
# Crea la tarea "SSC - Tareas programadas", que cada minuto ejecuta "php artisan schedule:run".
# Laravel decide qué hacer: por ejemplo, el respaldo diario a las 23:00 (RESPALDO_HORA en .env).
# Para quitarla:  Unregister-ScheduledTask -TaskName "SSC - Tareas programadas" -Confirm:$false

$ErrorActionPreference = 'Stop'
$api = $PSScriptRoot
$php = (Get-Command php -ErrorAction SilentlyContinue).Source
if (-not $php) { $php = 'C:\xampp\php\php.exe' }
if (-not (Test-Path $php)) { throw "No se encontró php.exe. Edita la variable `$php en este script." }

$nombre = 'SSC - Tareas programadas'
$accion = New-ScheduledTaskAction -Execute $php -Argument 'artisan schedule:run' -WorkingDirectory $api
$disparador = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 1)
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador -Settings $ajustes `
  -Description 'Respaldo diario de la base de datos del sistema SSC Estancia Vieja' -Force | Out-Null

Write-Host "Listo: la tarea '$nombre' quedó programada." -ForegroundColor Green
Write-Host "PHP: $php"
Write-Host "Carpeta: $api"
Write-Host "Los respaldos se guardan en: $api\storage\app\respaldos"
