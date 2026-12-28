<?php

namespace Database\Seeders;

use App\Models\CategoriaSocio;
use App\Models\CuotaMensual;
use App\Models\HistorialCategoria;
use App\Models\Rol;
use App\Models\Socio;
use App\Models\Usuario;
use App\Support\CicloCuotas;
use Illuminate\Database\Seeder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Datos de DEMOSTRACIÓN para una instalación desde cero (todos ficticios, sin datos personales reales).
 *
 *   php artisan db:seed --class=DemoSeeder
 *
 * Crea una cuenta de Secretaría y una de Socio, 15 socios inventados en las tres categorías,
 * las cuotas de los últimos tres meses y algunos pagos con su recibo. Los pagos se registran a
 * través de la misma API que usa la web (POST /api/cuotas/pagar-varias), así que los recibos,
 * saldos y la bitácora quedan exactamente como si los hubiera cobrado la secretaría.
 *
 * Solo funciona en una base sin socios, para no mezclarse nunca con datos reales.
 */
class DemoSeeder extends Seeder
{
    private const SOCIOS = [
        // [nombre ficticio, categoría, género]
        ['PÉREZ MACÍAS JUAN CARLOS',          'Comuneros y Seguridad Social', 'Masculino'],
        ['LÓPEZ ZAMBRANO MARÍA FERNANDA',     'Comuneros y Seguridad Social', 'Femenino'],
        ['GARCÍA MOREIRA LUIS ALBERTO',       'Comuneros y Seguridad Social', 'Masculino'],
        ['TORRES CEDEÑO ANA LUCÍA',           'Comuneros y Seguridad Social', 'Femenino'],
        ['RAMÍREZ PINARGOTE JOSÉ MIGUEL',     'Comuneros y Seguridad Social', 'Masculino'],
        ['VERA ALCÍVAR ROSA ELENA',           'Comuneros y Seguridad Social', 'Femenino'],
        ['MENDOZA BRIONES CARLOS ANDRÉS',     'Comuneros y Seguridad Social', 'Masculino'],
        ['CASTRO QUIROZ GLORIA MARINA',       'Comuneros y Seguridad Social', 'Femenino'],
        ['ZAMBRANO PICO PEDRO ANTONIO',       'Comuneros y Seguridad Social', 'Masculino'],
        ['MORA SORNOZA LAURA PATRICIA',       'Comuneros',                    'Femenino'],
        ['PARRAGA MERA MIGUEL ÁNGEL',         'Comuneros',                    'Masculino'],
        ['CEVALLOS NAVARRETE TERESA MARÍA',   'Comuneros',                    'Femenino'],
        ['ARTEAGA PALMA SEGUNDO RAMÓN',       'Jubilado - Seguro Social Campesino', 'Masculino'],
        ['FERNÁNDEZ BRAVO CARMEN AURORA',     'Jubilado - Seguro Social Campesino', 'Femenino'],
        ['MACÍAS GILCES JORGE ENRIQUE',       'Jubilado - Seguro Social Campesino', 'Masculino'],
    ];

    public function run(): void
    {
        if (Socio::exists()) {
            $this->command?->warn('La base ya tiene socios: los datos de demostración solo se cargan en una instalación vacía.');
            return;
        }

        // ---- Cuentas de prueba (la de Directiva la crea DatabaseSeeder) ----
        $secretaria = Usuario::firstOrCreate(['correo' => 'secretaria@ssc-estanciavieja.ec'], [
            'id_rol' => Rol::where('nombre_rol', 'Secretaria')->value('id'),
            'password_hash' => Hash::make('Secre123!'), 'estado_activo' => true,
        ]);

        // ---- Socios ficticios ----
        $categorias = CategoriaSocio::pluck('id', 'nombre_categoria');
        $ingreso = now()->subYears(3)->startOfYear();
        $jubilado = 0;
        $socios = [];
        foreach (self::SOCIOS as $i => [$nombre, $categoria, $genero]) {
            $esJubilado = str_starts_with($categoria, 'Jubilado');
            $socio = Socio::create([
                'numero_socio'        => $i + 1,
                'numero_jubilado'     => $esJubilado ? ++$jubilado : null,
                'nombres_completos'   => $nombre,
                'id_categoria_actual' => $categorias[$categoria],
                'genero'              => $genero,
                'lugar_nacimiento'    => 'Portoviejo',
                'direccion'           => 'Sector Estancia Vieja, parroquia Colón',
                'fecha_ingreso'       => $ingreso->copy()->addMonths($i)->toDateString(),
                'estado_actividad'    => 'Activo',
            ]);
            HistorialCategoria::create([
                'id_socio' => $socio->id, 'id_categoria' => $socio->id_categoria_actual,
                'fecha_inicio' => $socio->fecha_ingreso, 'motivo_cambio' => 'Ingreso inicial del socio',
            ]);
            $socios[] = $socio;
        }

        // El primer socio tiene cuenta para la app móvil
        Usuario::firstOrCreate(['correo' => 'socio@ssc-estanciavieja.ec'], [
            'id_rol' => Rol::where('nombre_rol', 'Socio')->value('id'), 'id_socio' => $socios[0]->id,
            'password_hash' => Hash::make('Socio123!'), 'estado_activo' => true,
        ]);

        // ---- Cuotas de los últimos tres meses ----
        $periodos = [];
        foreach ([2, 1, 0] as $atras) {
            $mes = now()->startOfMonth()->subMonths($atras);
            [$periodo] = CicloCuotas::asegurarPeriodo($mes->month, $mes->year);
            CicloCuotas::generarCuotas($periodo);
            $periodos[] = $periodo;
        }

        // ---- Pagos: cuántos meses (desde el más antiguo) tiene pagados cada socio ----
        // 3 = al día · 2 = debe el mes actual · 1 = debe dos meses · 0 = no ha pagado nada (moroso)
        $mesesPagados = [3, 3, 2, 3, 1, 3, 2, 0, 3, 3, 2, 1, 3, 2, 0];
        $token = JWTAuth::fromUser($secretaria);
        $recibos = 0;
        foreach ($socios as $i => $socio) {
            $ids = CuotaMensual::where('id_socio', $socio->id)
                ->whereIn('id_periodo', array_map(fn ($p) => $p->id, array_slice($periodos, 0, $mesesPagados[$i])))
                ->pluck('id')->all();
            if (!$ids) continue;
            $respuesta = $this->llamarApi('/api/cuotas/pagar-varias', $token, [
                'ids' => $ids, 'forma_pago' => $i % 4 === 0 ? 'Transferencia' : 'Efectivo',
            ]);
            if ($respuesta->getStatusCode() >= 300) {
                throw new \RuntimeException("No se pudo registrar el pago de demostración: {$respuesta->getContent()}");
            }
            $recibos++;
        }

        // Las cuotas vencidas sin pagar pasan a mora (igual que la tarea automática)
        CicloCuotas::marcarMora();

        $this->command?->info(sprintf('Demostración lista: %d socios, %d cuotas, %d recibos.',
            count($socios), CuotaMensual::count(), $recibos));
        $this->command?->line('  Directiva:  directiva@ssc-estanciavieja.ec / Admin123!');
        $this->command?->line('  Secretaría: secretaria@ssc-estanciavieja.ec / Secre123!');
        $this->command?->line('  Socio (app): socio@ssc-estanciavieja.ec / Socio123!');
    }

    /** Envía una petición a la API dentro del mismo proceso, con el token de la secretaría */
    private function llamarApi(string $ruta, string $token, array $datos)
    {
        $peticion = Request::create($ruta, 'POST', [], [], [], [
            'HTTP_AUTHORIZATION' => "Bearer {$token}",
            'HTTP_ACCEPT'        => 'application/json',
            'CONTENT_TYPE'       => 'application/json',
        ], json_encode($datos));
        app('auth')->forgetGuards();
        return app(\Illuminate\Contracts\Http\Kernel::class)->handle($peticion);
    }
}
