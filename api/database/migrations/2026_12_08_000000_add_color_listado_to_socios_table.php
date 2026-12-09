<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Color con que el socio aparece en el listado físico de la organización (amarillo o rojo).
 * La Directiva pidió conservarlo en el sistema tal como está en su listado.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->string('color_listado', 10)->nullable()->after('observacion');
        });
        DB::statement("ALTER TABLE socios ADD CONSTRAINT socios_color_listado_check CHECK (color_listado IN ('amarillo', 'rojo'))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE socios DROP CONSTRAINT IF EXISTS socios_color_listado_check');
        Schema::table('socios', function (Blueprint $table) {
            $table->dropColumn('color_listado');
        });
    }
};
