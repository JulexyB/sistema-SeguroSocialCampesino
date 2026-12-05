<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('multas_sanciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_socio')->constrained('socios');
            $table->foreignId('id_periodo')->constrained('periodos');
            $table->foreignId('id_usuario_emite')->constrained('usuarios');
            $table->string('motivo', 250);
            $table->decimal('monto', 8, 2);
            $table->enum('estado_cobro', ['Pendiente', 'Cobrado', 'Anulado'])->default('Pendiente');
            $table->date('fecha_emision');
            $table->date('fecha_limite_pago')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void {
        Schema::dropIfExists('multas_sanciones');
    }
};