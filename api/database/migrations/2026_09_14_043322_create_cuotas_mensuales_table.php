<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('cuotas_mensuales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_socio')->constrained('socios');
            $table->foreignId('id_periodo')->constrained('periodos');
            $table->foreignId('id_categoria')->constrained('categoria_socios');
            $table->decimal('monto_generado', 8, 2);
            $table->decimal('saldo_pendiente', 8, 2);
            $table->enum('estado_cobro', ['Pendiente', 'Parcial', 'Pagado', 'Mora'])->default('Pendiente');
            $table->date('fecha_vencimiento');
            $table->timestamps();
            $table->unique(['id_socio', 'id_periodo']);
        });
    }

    public function down(): void {
        Schema::dropIfExists('cuotas_mensuales');
    }
};