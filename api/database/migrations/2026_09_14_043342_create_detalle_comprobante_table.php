<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('detalle_comprobantes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_comprobante')->constrained('comprobantes_ingreso');
            $table->foreignId('id_cuota')->nullable()->constrained('cuotas_mensuales');
            $table->foreignId('id_multa')->nullable()->constrained('multas_sanciones');
            $table->enum('tipo_rubro', ['Cuota', 'Multa', 'Sancion', 'Otro']);
            $table->string('descripcion_rubro', 200);
            $table->decimal('monto_cobrado', 8, 2);
            $table->enum('estado_linea', ['Pendiente', 'Parcial', 'Pagado'])->default('Pagado');
            $table->string('observaciones', 300)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void {
        Schema::dropIfExists('detalle_comprobantes');
    }
};