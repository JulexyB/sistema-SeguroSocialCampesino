<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * La Secretaría paga servicios (luz, agua, internet) con el efectivo cobrado en el día
 * y entrega al tesorero solo lo que sobra. Este campo marca esos gastos para que el
 * cierre de caja los descuente. Los egresos anteriores quedan en false (no se sabe).
 */
return new class extends Migration {
    public function up(): void {
        Schema::table('egresos', function (Blueprint $table) {
            $table->boolean('pagado_de_caja')->default(false)->after('monto');
        });
    }

    public function down(): void {
        Schema::table('egresos', function (Blueprint $table) {
            $table->dropColumn('pagado_de_caja');
        });
    }
};
