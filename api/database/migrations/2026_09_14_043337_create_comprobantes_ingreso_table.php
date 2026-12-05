<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('comprobantes_ingreso', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_socio')->constrained('socios');
            $table->foreignId('id_usuario_secretaria')->constrained('usuarios');
            $table->string('numero_comprobante', 30)->unique();
            $table->date('fecha_pago');
            $table->decimal('monto_total', 10, 2);
            $table->string('forma_pago', 30)->default('Efectivo');
            $table->enum('estado', ['Activo', 'Anulado'])->default('Activo');
            $table->timestamps();
        });
    }

    public function down(): void {
        Schema::dropIfExists('comprobantes_ingreso');
    }
};