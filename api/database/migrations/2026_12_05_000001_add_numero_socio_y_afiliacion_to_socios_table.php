<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nº de socio: número propio de cada persona (aparece en el recibo y en el listado físico).
 *   Es para siempre: los socios no se borran, así que un número nunca se vuelve a usar, ni si la persona fallece.
 * Nº de afiliación: número de afiliación del IESS / Seguro Social Campesino.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->unsignedInteger('numero_socio')->nullable()->unique()->after('id');
            $table->string('numero_afiliacion', 20)->nullable()->unique()->after('numero_socio');
        });
    }

    public function down(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->dropUnique(['numero_socio']);
            $table->dropUnique(['numero_afiliacion']);
            $table->dropColumn(['numero_socio', 'numero_afiliacion']);
        });
    }
};
