<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Estado "Fallecido" para los socios, con la fecha de fallecimiento (opcional) */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE socios DROP CONSTRAINT IF EXISTS socios_estado_actividad_check');
        DB::statement("ALTER TABLE socios ADD CONSTRAINT socios_estado_actividad_check CHECK (estado_actividad IN ('Activo', 'Inactivo', 'Retirado', 'Fallecido'))");

        Schema::table('socios', function (Blueprint $table) {
            $table->date('fecha_fallecimiento')->nullable()->after('estado_actividad');
        });
    }

    public function down(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->dropColumn('fecha_fallecimiento');
        });
        DB::statement("UPDATE socios SET estado_actividad = 'Retirado' WHERE estado_actividad = 'Fallecido'");
        DB::statement('ALTER TABLE socios DROP CONSTRAINT IF EXISTS socios_estado_actividad_check');
        DB::statement("ALTER TABLE socios ADD CONSTRAINT socios_estado_actividad_check CHECK (estado_actividad IN ('Activo', 'Inactivo', 'Retirado'))");
    }
};
