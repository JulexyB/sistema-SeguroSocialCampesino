<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Datos del padrón físico de la organización ("Cuadro de control de aportes"):
 *  - La cédula pasa a ser opcional: el padrón no la trae y el socio se identifica por su Nº.
 *  - numero_jubilado / numero_carpeta: los jubilados tienen su propia numeración y su Nº de carpeta.
 *  - observacion: lo que dice la columna OBSERVACIÓN del padrón (E, J.P., A…), tal cual.
 *  - categoria_por_confirmar: el padrón de activos mezcla comuneros y comuneros con seguro;
 *    mientras la categoría no se confirme, al socio no se le generan cuotas.
 *  - fecha_ingreso opcional: el padrón no la trae.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->string('cedula', 10)->nullable()->change();
            $table->date('fecha_ingreso')->nullable()->change();
            $table->unsignedInteger('numero_jubilado')->nullable()->unique()->after('numero_afiliacion');
            $table->string('numero_carpeta', 20)->nullable()->after('numero_jubilado');
            $table->string('observacion', 255)->nullable()->after('fecha_fallecimiento');
            $table->boolean('categoria_por_confirmar')->default(false)->after('id_categoria_actual');
        });
    }

    public function down(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->dropUnique(['numero_jubilado']);
            $table->dropColumn(['numero_jubilado', 'numero_carpeta', 'observacion', 'categoria_por_confirmar']);
        });
    }
};
