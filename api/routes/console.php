<?php

use App\Support\Auditoria;
use App\Support\Respaldo;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Copia de seguridad de la base de datos
Artisan::command('respaldo:crear {--automatico}', function () {
    $origen = $this->option('automatico') ? 'automatico' : 'manual';
    try {
        $info = Respaldo::crear($origen);
    } catch (\Throwable $e) {
        Auditoria::registrar('Respaldos', 'Error al crear respaldo', $e->getMessage());
        $this->error($e->getMessage());
        return 1;
    }
    Auditoria::registrar('Respaldos', $origen === 'automatico' ? 'Respaldo automático' : 'Respaldo manual',
        "Se creó {$info['nombre']} (" . round($info['bytes'] / 1024) . ' KB)');
    $this->info("Respaldo creado: {$info['nombre']}");
    return 0;
})->purpose('Crea una copia de seguridad de la base de datos');

// Ciclo mensual de cuotas: generar el mes, recordatorios y mora
Artisan::command('cuotas:ciclo', function () {
    $resumen = \App\Support\CicloCuotas::ejecutar();
    $this->info($resumen ? implode("\n", $resumen) : 'Sin cambios: todo está al día.');
    return 0;
})->purpose('Genera las cuotas del mes, envía recordatorios y marca la mora');

// Cada hora (es idempotente: si la PC estuvo apagada, se pone al día en la siguiente ejecución)
Schedule::command('cuotas:ciclo')->hourly()->withoutOverlapping();

// Respaldo diario automático (requiere que corra el programador de tareas de Laravel)
Schedule::command('respaldo:crear --automatico')
    ->dailyAt(env('RESPALDO_HORA', '23:00'))
    ->withoutOverlapping();
