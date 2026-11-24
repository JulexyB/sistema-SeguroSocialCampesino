<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Usuario;
use Illuminate\Support\Facades\Hash;
use Tymon\JWTAuth\Facades\JWTAuth;
use App\Support\Auditoria;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $request->validate([
            'correo'   => 'required|email',
            'password' => 'required|string',
        ]);

        $usuario = Usuario::with('rol', 'socio')
            ->where('correo', $request->correo)
            ->first();

        if (!$usuario) {
            Auditoria::registrar('Accesos', 'Intento fallido', "Correo no registrado: {$request->correo}");
            return response()->json(['mensaje' => 'Credenciales incorrectas'], 401);
        }

        if (!$usuario->estado_activo) {
            Auditoria::registrar('Accesos', 'Intento de usuario inactivo', $usuario->correo, $usuario->id, null, $usuario);
            return response()->json(['mensaje' => 'Usuario inactivo, contacte a la directiva'], 403);
        }

        if (!Hash::check($request->password, $usuario->password_hash)) {
            Auditoria::registrar('Accesos', 'Intento fallido', "Contraseña incorrecta para {$usuario->correo}", $usuario->id, null, $usuario);
            return response()->json(['mensaje' => 'Credenciales incorrectas'], 401);
        }

        $token = JWTAuth::fromUser($usuario);

        $usuario->update(['ultimo_acceso' => now()]);
        Auditoria::registrar('Accesos', 'Inicio de sesión',
            "{$usuario->correo} ({$usuario->rol->nombre_rol})" . ($request->userAgent() && str_contains($request->userAgent(), 'okhttp') ? ' desde la app' : ''),
            $usuario->id, null, $usuario);

        return response()->json([
            'token' => $token,
            'usuario' => [
                'id_usuario'        => $usuario->id,
                'correo'            => $usuario->correo,
                'rol'               => $usuario->rol->nombre_rol,
                'id_socio'          => $usuario->id_socio,
                'cedula'            => $usuario->socio?->cedula,
                'nombres_completos' => $usuario->socio?->nombres_completos,
                'debe_cambiar_password' => (bool) $usuario->debe_cambiar_password,
            ]
        ]);
    }

    /**
     * Renueva el token sin pedir la contraseña.
     * Acepta tokens vencidos mientras estén dentro de JWT_REFRESH_TTL (14 días por defecto).
     * El usuario debe seguir activo.
     */
    public function refresh()
    {
        try {
            $nuevo = JWTAuth::parseToken()->refresh();
            $usuario = JWTAuth::setToken($nuevo)->authenticate();
        } catch (\Tymon\JWTAuth\Exceptions\JWTException $e) {
            return response()->json(['mensaje' => 'La sesión expiró, vuelve a iniciar sesión'], 401);
        }

        if (!$usuario || !$usuario->estado_activo) {
            return response()->json(['mensaje' => 'Usuario inactivo, contacte a la directiva'], 401);
        }

        $usuario->update(['ultimo_acceso' => now()]);

        return response()->json(['token' => $nuevo]);
    }

    public function logout()
    {
        JWTAuth::invalidate(JWTAuth::getToken());
        return response()->json(['mensaje' => 'Sesión cerrada correctamente']);
    }

    public function me()
    {
        $usuario = JWTAuth::parseToken()->authenticate();
        return response()->json($usuario->load('rol', 'socio'));
    }
}