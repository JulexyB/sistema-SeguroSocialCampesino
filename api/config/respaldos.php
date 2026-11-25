<?php

// Copias de seguridad de la base de datos (ver App\Support\Respaldo)
return [
    // Ruta de pg_dump. Vacío: se busca en las carpetas habituales (Windows y Linux)
    'pg_dump'   => env('PG_DUMP_PATH'),

    // Cuántos respaldos automáticos se conservan (los más antiguos se borran)
    'conservar' => (int) env('RESPALDOS_CONSERVAR', 30),

    // Hora del respaldo automático diario (formato 24 h)
    'hora'      => env('RESPALDO_HORA', '23:00'),
];
