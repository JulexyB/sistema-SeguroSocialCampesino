<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Tymon\JWTAuth\Facades\JWTAuth;
use Tymon\JWTAuth\Exceptions\JWTException;

class AuthJWT
{
    public function handle(Request $request, Closure $next, ...$roles)
    {
        try {
            $usuario = JWTAuth::parseToken()->authenticate();
            if (!$usuario) {
                return response()->json(['mensaje' => 'Token inválido'], 401);
            }
            if (!$usuario->estado_activo) {
                return response()->json(['mensaje' => 'Usuario inactivo'], 403);
            }
            // Con una clave temporal solo se permite cambiar la contraseña (y lo mínimo para la sesión)
            if ($usuario->debe_cambiar_password && !$request->is(
                'api/usuarios/mi-password', 'api/auth/me', 'api/auth/logout', 'api/usuarios/push-token'
            )) {
                return response()->json([
                    'mensaje' => 'Debes cambiar tu contraseña temporal antes de continuar',
                    'codigo'  => 'CAMBIAR_PASSWORD',
                ], 403);
            }
            if (!empty($roles) && !in_array($usuario->rol->nombre_rol, $roles)) {
                return response()->json(['mensaje' => 'No tienes permisos para acceder a este recurso'], 403);
            }
            $request->usuario = $usuario;
        } catch (JWTException $e) {
            return response()->json(['mensaje' => 'Token no proporcionado o expirado'], 401);
        }

        return $next($request);
    }
}