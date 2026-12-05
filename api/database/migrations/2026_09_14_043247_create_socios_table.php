<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('socios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_categoria_actual')->constrained('categoria_socios');
            $table->string('cedula', 10)->unique();
            $table->string('nombres_completos', 150);
            $table->string('telefono', 15)->nullable();
            $table->string('direccion', 250)->nullable();
            $table->string('correo_personal', 150)->nullable();
            $table->date('fecha_nacimiento')->nullable();
            $table->date('fecha_ingreso');
            $table->enum('estado_actividad', ['Activo', 'Inactivo', 'Retirado'])->default('Activo');
            $table->timestamps();
        });
    }

    public function down(): void {
        Schema::dropIfExists('socios');
    }
};