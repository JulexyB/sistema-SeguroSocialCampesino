<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Inicio de sesión: máximo 5 intentos por minuto para el mismo correo
        // y 20 por minuto desde la misma conexión (frena a quien intente adivinar contraseñas)
        RateLimiter::for('login', function (Request $request) {
            $correo = mb_strtolower(trim((string) $request->input('correo')));
            $respuesta = fn() => response()->json([
                'mensaje' => 'Demasiados intentos de inicio de sesión. Espera un minuto e inténtalo de nuevo.',
            ], 429);

            return [
                Limit::perMinute(5)->by('correo:' . $correo . '|' . $request->ip())->response($respuesta),
                Limit::perMinute(20)->by('ip:' . $request->ip())->response($respuesta),
            ];
        });
    }
}
