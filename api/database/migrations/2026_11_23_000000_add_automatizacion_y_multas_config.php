<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private array $claves = [
        'auto_generar_cuotas'    => '1',  // el día 1 crea el período y genera las cuotas
        'auto_recordatorio_dias' => '3',  // recordatorio N días antes del vencimiento (0 = desactivado)
        'auto_marcar_mora'       => '1',  // marca como mora las cuotas vencidas y avisa al socio
        'multa_inasistencia'     => '0',  // valor de la multa por faltar a una reunión (lo define la Directiva)
    ];

    public function up(): void
    {
        $ahora = now();
        foreach ($this->claves as $clave => $valor) {
            DB::table('configuraciones')->insertOrIgnore([
                'clave' => $clave, 'valor' => $valor, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
        }
    }

    public function down(): void
    {
        DB::table('configuraciones')->whereIn('clave', array_keys($this->claves))->delete();
    }
};
