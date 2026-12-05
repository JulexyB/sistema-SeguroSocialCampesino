<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('comprobantes_ingreso', function (Blueprint $table) {
            // Registro de anulación (quién, cuándo y por qué)
            $table->string('motivo_anulacion', 300)->nullable()->after('estado');
            $table->foreignId('id_usuario_anula')->nullable()->after('motivo_anulacion')->constrained('usuarios');
            $table->timestamp('fecha_anulacion')->nullable()->after('id_usuario_anula');
        });
    }

    public function down(): void
    {
        Schema::table('comprobantes_ingreso', function (Blueprint $table) {
            $table->dropConstrainedForeignId('id_usuario_anula');
            $table->dropColumn(['motivo_anulacion', 'fecha_anulacion']);
        });
    }
};
