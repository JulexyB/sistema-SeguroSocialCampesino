<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * La Directiva no tiene la fecha de ingreso de los socios: la secretaria la completará con cada uno.
 * Los socios importados desde Excel sin esa columna recibieron como fecha de ingreso el día de la importación,
 * que no es real: se deja en blanco. Las fechas escritas a mano o que venían en el archivo se conservan.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("
            UPDATE socios SET fecha_ingreso = NULL
            WHERE fecha_ingreso = created_at::date
              AND id IN (SELECT id_socio FROM historial_categorias WHERE motivo_cambio LIKE '%importado desde Excel%')
        ");
    }

    public function down(): void
    {
        // No se puede saber qué fecha tenía cada uno; tampoco era real
    }
};
