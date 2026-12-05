<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Textos del comprobante de pago con el formato que usa la Directiva (editables en Configuración) */
return new class extends Migration
{
    public function up(): void
    {
        $tel = (string) DB::table('configuraciones')->where('clave', 'org_telefono')->value('valor');
        $tel = preg_replace('/^\+?593/', '0', preg_replace('/\D/', '', $tel) ?: '');

        $claves = [
            'recibo_unidad'       => 'SEGURO SOCIAL CAMPESINO ESTANCIA VIEJA', // 2ª línea del encabezado
            'recibo_organizacion' => 'Estancia Vieja',                         // punto "Organización"
            'recibo_comuna'       => 'COMUNA ESTANCIA VIEJA',                  // 1ª línea del recibo de jubilados
            'recibo_agendamiento' => $tel ? "Cel.: {$tel}" : '',               // punto "Agendamiento"
        ];
        $ahora = now();
        foreach ($claves as $clave => $valor) {
            DB::table('configuraciones')->insertOrIgnore(['clave' => $clave, 'valor' => $valor, 'created_at' => $ahora, 'updated_at' => $ahora]);
        }
    }

    public function down(): void
    {
        DB::table('configuraciones')->whereIn('clave', ['recibo_unidad', 'recibo_organizacion', 'recibo_comuna', 'recibo_agendamiento'])->delete();
    }
};
