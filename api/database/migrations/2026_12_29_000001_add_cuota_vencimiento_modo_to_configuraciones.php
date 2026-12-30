<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Forma de calcular el vencimiento de las cuotas:
 *  - "dia": el día fijo de cuota_dia_vencimiento (1–28), como hasta ahora.
 *  - "ultimo_sabado": el último sábado del mes (la organización cobra el primer y el último sábado).
 * Se crea en "dia" para no cambiar nada; la Directiva lo elige en Configuración.
 */
return new class extends Migration {
    public function up(): void {
        DB::table('configuraciones')->insertOrIgnore([
            'clave' => 'cuota_vencimiento_modo', 'valor' => 'dia',
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void {
        DB::table('configuraciones')->where('clave', 'cuota_vencimiento_modo')->delete();
    }
};
