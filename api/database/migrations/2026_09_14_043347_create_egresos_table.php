<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('egresos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_usuario')->constrained('usuarios');
            $table->string('concepto', 200);
            $table->decimal('monto', 10, 2);
            $table->date('fecha');
            $table->string('responsable', 150)->nullable();
            $table->boolean('tiene_factura')->default(false);
            $table->string('numero_factura', 50)->nullable();
            $table->string('documento_respaldo', 300)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void {
        Schema::dropIfExists('egresos');
    }
};