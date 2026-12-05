<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Datos que la organización registra en su formato de socios
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->string('genero', 10)->nullable()->after('fecha_nacimiento');           // Masculino / Femenino
            $table->string('lugar_nacimiento', 100)->nullable()->after('genero');
        });
    }

    public function down(): void
    {
        Schema::table('socios', function (Blueprint $table) {
            $table->dropColumn(['genero', 'lugar_nacimiento']);
        });
    }
};
