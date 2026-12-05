<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('periodos', function (Blueprint $table) {
            $table->id();
            $table->tinyInteger('mes');
            $table->smallInteger('anio');
            $table->date('fecha_inicio');
            $table->date('fecha_fin');
            $table->boolean('cerrado')->default(false);
            $table->timestamps();
            $table->unique(['mes', 'anio']);
        });
    }

    public function down(): void {
        Schema::dropIfExists('periodos');
    }
};