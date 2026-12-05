<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Saldo anterior: lo que cada socio debía antes de empezar a usar el sistema
 * (según el cuaderno de la organización). Se cobra como cualquier deuda, completo o por partes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('saldos_anteriores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_socio')->constrained('socios');
            $table->decimal('monto_original', 10, 2);
            $table->decimal('saldo_pendiente', 10, 2);
            $table->string('descripcion', 250);
            $table->date('fecha_corte');                       // deuda acumulada hasta esta fecha
            $table->enum('estado', ['Pendiente', 'Parcial', 'Pagado', 'Anulado'])->default('Pendiente');
            $table->foreignId('id_usuario_registra')->constrained('usuarios');
            $table->string('motivo_anulacion', 300)->nullable();
            $table->timestamps();
            $table->index(['id_socio', 'estado']);
        });

        Schema::table('detalle_comprobantes', function (Blueprint $table) {
            $table->foreignId('id_saldo_anterior')->nullable()->after('id_multa')->constrained('saldos_anteriores');
        });
    }

    public function down(): void
    {
        Schema::table('detalle_comprobantes', function (Blueprint $table) {
            $table->dropConstrainedForeignId('id_saldo_anterior');
        });
        Schema::dropIfExists('saldos_anteriores');
    }
};
