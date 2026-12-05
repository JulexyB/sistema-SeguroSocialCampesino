<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reuniones', function (Blueprint $table) {
            $table->id();
            $table->string('titulo', 150);
            $table->enum('tipo', ['Asamblea', 'Reunión', 'Minga'])->default('Asamblea');
            $table->date('fecha');
            $table->string('hora', 5)->nullable();          // "15:00"
            $table->string('lugar', 200)->nullable();
            $table->text('descripcion')->nullable();
            $table->enum('estado', ['Programada', 'Realizada', 'Cancelada'])->default('Programada');
            $table->decimal('monto_multa', 8, 2)->nullable(); // valor aplicado al cerrar
            $table->foreignId('id_usuario_crea')->constrained('usuarios');
            $table->timestamp('cerrada_en')->nullable();
            $table->timestamps();
            $table->index('fecha');
        });

        Schema::create('asistencias', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_reunion')->constrained('reuniones')->cascadeOnDelete();
            $table->foreignId('id_socio')->constrained('socios');
            $table->enum('estado', ['Presente', 'Ausente', 'Justificado']);
            $table->string('observacion', 200)->nullable();
            $table->timestamps();
            $table->unique(['id_reunion', 'id_socio']);
        });

        Schema::table('multas_sanciones', function (Blueprint $table) {
            $table->foreignId('id_reunion')->nullable()->after('id_periodo')->constrained('reuniones');
            $table->string('motivo_anulacion', 300)->nullable()->after('estado_cobro');
        });
    }

    public function down(): void
    {
        Schema::table('multas_sanciones', function (Blueprint $table) {
            $table->dropConstrainedForeignId('id_reunion');
            $table->dropColumn('motivo_anulacion');
        });
        Schema::dropIfExists('asistencias');
        Schema::dropIfExists('reuniones');
    }
};
