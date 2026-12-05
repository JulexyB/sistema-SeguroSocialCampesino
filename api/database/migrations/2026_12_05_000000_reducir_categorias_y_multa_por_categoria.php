<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * La Directiva redujo las categorías a 3 (diciembre 2026):
 *   Comuneros $2.00 · Comuneros y Seguridad Social $5.75 (multa $2 por inasistencia) · Jubilado - Seguro Social Campesino $1.75
 * La multa por inasistencia pasa a definirse en cada categoría.
 */
return new class extends Migration
{
    private const QUITAR = ['Seguridad Social Campesina', 'Jubilado - Comuneros', 'Jubilado - Con Cargas Familiares'];

    public function up(): void
    {
        Schema::table('categoria_socios', function (Blueprint $table) {
            $table->decimal('multa_inasistencia', 8, 2)->default(0)->after('cuota_mensual');
        });

        foreach (self::QUITAR as $nombre) {
            $id = DB::table('categoria_socios')->where('nombre_categoria', $nombre)->value('id');
            if (!$id) continue;
            $enUso = DB::table('socios')->where('id_categoria_actual', $id)->exists()
                || DB::table('historial_categorias')->where('id_categoria', $id)->exists()
                || DB::table('cuotas_mensuales')->where('id_categoria', $id)->exists();
            // Si alguien la usa se oculta (no se pierde su historial); si no, se elimina
            $enUso
                ? DB::table('categoria_socios')->where('id', $id)->update(['estado_activo' => false])
                : DB::table('categoria_socios')->where('id', $id)->delete();
        }

        DB::table('categoria_socios')->where('nombre_categoria', 'Comuneros y Seguridad Social')->update([
            'multa_inasistencia' => 2.00,
            'descripcion'        => 'Comunero afiliado al Seguro Social Campesino. Multa de $2 si falta a una reunión convocada.',
        ]);
        DB::table('categoria_socios')->where('nombre_categoria', 'Comuneros')
            ->update(['descripcion' => 'Socio comunero']);
        DB::table('categoria_socios')->where('nombre_categoria', 'Jubilado - Seguro Social Campesino')
            ->update(['descripcion' => 'Jubilado del Seguro Social Campesino']);
    }

    public function down(): void
    {
        Schema::table('categoria_socios', function (Blueprint $table) {
            $table->dropColumn('multa_inasistencia');
        });
    }
};
