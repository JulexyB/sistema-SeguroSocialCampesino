<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Datos de la organización editables desde la web (clave → valor)
        Schema::create('configuraciones', function (Blueprint $table) {
            $table->string('clave', 60)->primary();
            $table->text('valor')->nullable();
            $table->timestamps();
        });

        // Valores iniciales (los mismos que estaban fijos en el código)
        $ahora = now();
        $iniciales = [
            'org_nombre'         => 'Seguro Social Campesino',
            'org_sector'         => 'Sector Estancia Vieja',
            'org_parroquia'      => 'Parroquia Colón',
            'org_direccion'      => 'Oficina del Seguro Social Campesino, Sector Estancia Vieja, Parroquia Colón',
            'org_telefono'       => '+593960228007',
            'org_whatsapp'       => '593960228007',
            'org_correo'         => '',
            'org_horario'        => 'Lunes a viernes, de 08:00 a 16:00',
            'pago_banco'         => 'Banco Pichincha',
            'pago_tipo_cuenta'   => 'Cuenta de Ahorros',
            'pago_numero_cuenta' => '2200123456789',
            'pago_beneficiario'  => 'SSC Sector Estancia Vieja',
            'cuota_dia_vencimiento' => '28',
            'recibo_mensaje'     => '¡Gracias por su puntualidad!',
        ];
        DB::table('configuraciones')->insert(array_map(
            fn($k, $v) => ['clave' => $k, 'valor' => $v, 'created_at' => $ahora, 'updated_at' => $ahora],
            array_keys($iniciales), $iniciales
        ));

        // Registro de actividad: quién hizo qué y cuándo
        Schema::create('bitacora', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_usuario')->nullable()->constrained('usuarios')->nullOnDelete();
            $table->string('usuario_correo', 150)->nullable(); // copia, por si el usuario se elimina
            $table->string('modulo', 40);                      // Cobros, Socios, Egresos, Usuarios…
            $table->string('accion', 60);                      // Pago registrado, Socio editado…
            $table->string('descripcion', 500);
            $table->unsignedBigInteger('id_referencia')->nullable();
            $table->json('datos')->nullable();                 // detalle (por ejemplo, valores antes/después)
            $table->string('ip', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index('created_at');
            $table->index('modulo');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bitacora');
        Schema::dropIfExists('configuraciones');
    }
};
