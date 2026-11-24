<?php

namespace Tests;

use App\Models\CategoriaSocio;
use App\Models\CuotaMensual;
use App\Models\Rol;
use App\Models\Socio;
use App\Models\Usuario;
use App\Support\CicloCuotas;
use Database\Seeders\CategoriaSocioSeeder;
use Database\Seeders\RolSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tymon\JWTAuth\Facades\JWTAuth;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    /** Las pruebas borran la base completa: solo se permite una base cuyo nombre termine en "_test". */
    protected function beforeRefreshingDatabase()
    {
        $base = config('database.connections.' . config('database.default') . '.database');
        if (!str_ends_with((string) $base, '_test')) {
            throw new \RuntimeException("Las pruebas se detuvieron: la base \"{$base}\" no es de pruebas. Revisa phpunit.xml.");
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolSeeder::class, CategoriaSocioSeeder::class]);

        // Nada sale a internet durante las pruebas (avisos push a Expo, etc.)
        Http::fake();
        Http::preventStrayRequests();
    }

    // ── Datos de prueba ─────────────────────────────────────────

    protected function crearUsuario(string $rol, array $extra = []): Usuario
    {
        static $n = 0;
        $n++;
        return Usuario::create($extra + [
            'id_rol'        => Rol::where('nombre_rol', $rol)->value('id'),
            'correo'        => strtolower($rol) . "{$n}@prueba.test",
            'password_hash' => Hash::make('Clave1234'),
            'estado_activo' => true,
        ]);
    }

    protected function directiva(): Usuario { return $this->crearUsuario('Directiva'); }
    protected function secretaria(): Usuario { return $this->crearUsuario('Secretaria'); }

    protected function crearSocio(string $categoria = 'Comuneros', array $extra = []): Socio
    {
        static $n = 0;
        $n++;
        return Socio::create($extra + [
            'id_categoria_actual' => CategoriaSocio::where('nombre_categoria', $categoria)->value('id'),
            'cedula'              => sprintf('13%08d', $n),
            'nombres_completos'   => "Socio de Prueba {$n}",
            'fecha_ingreso'       => '2020-01-01',
            'estado_actividad'    => 'Activo',
        ]);
    }

    protected function cuentaDeSocio(Socio $socio): Usuario
    {
        return $this->crearUsuario('Socio', ['id_socio' => $socio->id]);
    }

    /** Período del mes indicado con sus cuotas generadas */
    protected function periodoConCuotas(int $mes = 1, int $anio = 2026): \App\Models\Periodo
    {
        [$periodo] = CicloCuotas::asegurarPeriodo($mes, $anio);
        CicloCuotas::generarCuotas($periodo);
        return $periodo;
    }

    protected function cuotaDe(Socio $socio, $periodo): CuotaMensual
    {
        return CuotaMensual::where('id_socio', $socio->id)->where('id_periodo', $periodo->id)->firstOrFail();
    }

    /** Las siguientes peticiones se hacen con la sesión de este usuario */
    protected function como(Usuario $usuario): static
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeader('Authorization', 'Bearer ' . JWTAuth::fromUser($usuario));
    }
}
