<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('categoria_socios', function (Blueprint $table) {
            $table->id();
            $table->string('nombre_categoria', 100);
            $table->string('descripcion', 200)->nullable();
            $table->decimal('cuota_mensual', 8, 2)->default(0);
            $table->boolean('estado_activo')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void {
        Schema::dropIfExists('categoria_socios');
    }
};