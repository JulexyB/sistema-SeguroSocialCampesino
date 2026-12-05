<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Usuario;
use App\Models\Socio;
use App\Models\HistorialCategoria;
use Illuminate\Support\Facades\Hash;
use App\Support\Auditoria;

class UsuarioController extends Controller
{
    private const ROL_SOCIO = 3;

    /**
     * La Directiva gestiona todas las cuentas. La Secretaría solo las de socios:
     * así no puede crear una cuenta de Directiva ni cambiarle la contraseña a la Directiva.
     */
    private function puedeGestionar(Request $request, Usuario $objetivo): bool
    {
        $rolActual = $request->usuario->rol->nombre_rol;
        if ($rolActual === 'Directiva') return true;
        return $objetivo->rol?->nombre_rol === 'Socio';
    }

    public function index(Request $request)
    {
        $usuarios = Usuario::with('rol', 'socio')
            ->orderByDesc('id')
            ->get()
            ->map(fn($u) => [
                'id_usuario'        => $u->id,
                'correo'            => $u->correo,
                'estado_activo'     => $u->estado_activo,
                'ultimo_acceso'     => $u->ultimo_acceso,
                'id_rol'            => $u->id_rol,
                'nombre_rol'        => $u->rol->nombre_rol,
                'nombres_completos' => $u->socio?->nombres_completos,
                'cedula'            => $u->socio?->cedula,
                'gestionable'       => $this->puedeGestionar($request, $u) && $u->id !== $request->usuario->id,
            ]);

        return response()->json($usuarios);
    }

    public function store(Request $request)
    {
        $request->validate([
            'id_rol'   => 'required|exists:roles,id',
            'correo'   => 'required|email|unique:usuarios',
            'password' => 'required|string|min:6',
            'id_socio' => 'nullable|required_if:id_rol,' . self::ROL_SOCIO . '|exists:socios,id',
        ], [
            'id_socio.required_if' => 'Una cuenta de socio debe estar vinculada a un socio',
            'correo.unique'        => 'Ya existe una cuenta con ese correo',
        ]);

        if ($request->usuario->rol->nombre_rol !== 'Directiva' && (int) $request->id_rol !== self::ROL_SOCIO) {
            return response()->json(['mensaje' => 'La Secretaría solo puede crear cuentas de socios. Las cuentas de Directiva o Secretaría las crea la Directiva.'], 403);
        }

        if ($request->id_socio) {
            $existe = Usuario::where('id_socio', $request->id_socio)->exists();
            if ($existe) {
                return response()->json(['mensaje' => 'Este socio ya tiene un usuario asignado'], 409);
            }
            if (Socio::where('id', $request->id_socio)->value('estado_actividad') === 'Fallecido') {
                return response()->json(['mensaje' => 'No se puede crear una cuenta para un socio fallecido'], 400);
            }
        }

        $usuario = Usuario::create([
            'id_rol'        => $request->id_rol,
            'id_socio'      => $request->id_socio,
            'correo'        => $request->correo,
            'password_hash' => Hash::make($request->password),
            'estado_activo' => true,
        ]);

        $rol = $usuario->rol?->nombre_rol;
        Auditoria::registrar('Usuarios', 'Usuario creado', "{$usuario->correo} con rol {$rol}", $usuario->id);

        return response()->json(['mensaje' => 'Usuario creado correctamente', 'id_usuario' => $usuario->id], 201);
    }

    public function toggleEstado(Request $request, $id)
    {
        $usuario = Usuario::with('rol')->findOrFail($id);
        if (!$this->puedeGestionar($request, $usuario)) {
            return response()->json(['mensaje' => 'Solo la Directiva puede activar o desactivar esta cuenta'], 403);
        }
        if ($usuario->id === $request->usuario->id && $usuario->estado_activo) {
            return response()->json(['mensaje' => 'No puedes desactivar tu propia cuenta'], 400);
        }
        if (!$usuario->estado_activo && $usuario->socio?->estado_actividad === 'Fallecido') {
            return response()->json(['mensaje' => 'El socio está registrado como fallecido; su cuenta no se puede activar'], 400);
        }
        $usuario->update(['estado_activo' => !$usuario->estado_activo]);
        Auditoria::registrar('Usuarios', $usuario->estado_activo ? 'Usuario activado' : 'Usuario desactivado', $usuario->correo, $usuario->id);
        return response()->json(['mensaje' => $usuario->estado_activo ? 'Usuario activado' : 'Usuario desactivado', 'estado_activo' => $usuario->estado_activo]);
    }

    public function cambiarPassword(Request $request, $id)
    {
        $request->validate(['nueva_password' => 'required|string|min:6']);
        $usuario = Usuario::with('rol')->findOrFail($id);
        if (!$this->puedeGestionar($request, $usuario)) {
            return response()->json(['mensaje' => 'Solo la Directiva puede cambiar la contraseña de esta cuenta'], 403);
        }
        $usuario->update(['password_hash' => Hash::make($request->nueva_password)]);
        Auditoria::registrar('Usuarios', 'Contraseña restablecida', "Contraseña de {$usuario->correo}", $usuario->id);
        return response()->json(['mensaje' => 'Contraseña actualizada correctamente']);
    }

    public function sociosSinUsuario()
    {
        $socios = Socio::where('estado_actividad', 'Activo')
            ->whereNotIn('id', Usuario::whereNotNull('id_socio')->pluck('id_socio'))
            ->orderBy('nombres_completos')
            ->get(['id', 'cedula', 'nombres_completos', 'correo_personal']);

        return response()->json($socios);
    }

    public function miPerfil(Request $request)
    {
        return response()->json($request->usuario->load('rol', 'socio.categoria'));
    }

    public function cambiarMiPassword(Request $request)
    {
        $request->validate([
            'password_actual' => 'required|string',
            'nueva_password'  => ['required', 'string', 'min:8', 'regex:/\d/', 'regex:/[A-Za-zÁÉÍÓÚáéíóúÑñ]/u'],
        ], [
            'nueva_password.min'   => 'La nueva contraseña debe tener al menos 8 caracteres',
            'nueva_password.regex' => 'La nueva contraseña debe tener letras y números',
        ]);

        // 422 y no 401: un 401 haría que la app cierre la sesión
        if (!Hash::check($request->password_actual, $request->usuario->password_hash)) {
            return response()->json(['mensaje' => 'La contraseña actual es incorrecta'], 422);
        }
        if (Hash::check($request->nueva_password, $request->usuario->password_hash)) {
            return response()->json(['mensaje' => 'La nueva contraseña debe ser distinta de la actual'], 422);
        }

        $eraTemporal = $request->usuario->debe_cambiar_password;
        $request->usuario->update([
            'password_hash'         => Hash::make($request->nueva_password),
            'debe_cambiar_password' => false,
        ]);
        Auditoria::registrar('Usuarios', 'Contraseña cambiada',
            $request->usuario->correo . ($eraTemporal ? ' reemplazó su clave temporal' : ' cambió su contraseña'),
            $request->usuario->id);

        return response()->json(['mensaje' => 'Contraseña actualizada correctamente']);
    }

    public function miHistorial(Request $request)
    {
         $historial = HistorialCategoria::with('categoria')
        ->where('id_socio', $request->usuario->id_socio)
        ->orderByDesc('fecha_inicio')
        ->get()
        ->map(fn($h) => [
            'id'               => $h->id,
            'nombre_categoria' => $h->categoria->nombre_categoria,
            'cuota_mensual'    => $h->categoria->cuota_mensual,
            'fecha_inicio'     => $h->fecha_inicio->format('Y-m-d'),
            'fecha_fin'        => $h->fecha_fin?->format('Y-m-d'),
            'motivo_cambio'    => $h->motivo_cambio,
        ]);

     return response()->json($historial);
    }

    /**
     * Restablece la contraseña de alguien que la olvidó (Directiva o Secretaría).
     * Genera una clave temporal de un solo uso: al ingresar con ella, la persona
     * debe crear su propia contraseña antes de poder usar el sistema.
     */
    public function restablecerPassword(Request $request, $id)
    {
        $objetivo = Usuario::with('rol')->findOrFail($id);

        if ($objetivo->id === $request->usuario->id) {
            return response()->json(['mensaje' => 'Para tu propia cuenta usa "Mi cuenta → Cambiar contraseña"'], 400);
        }

        // Clave fácil de dictar: sin letras confusas (0/O, 1/l/I)
        $letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
        $temporal = '';
        for ($i = 0; $i < 4; $i++) $temporal .= $letras[random_int(0, strlen($letras) - 1)];
        $temporal .= '-' . random_int(2000, 9999);

        $objetivo->update([
            'password_hash'         => Hash::make($temporal),
            'debe_cambiar_password' => true,
            'push_token'            => null, // cierra los avisos al celular hasta que vuelva a ingresar
        ]);

        Auditoria::registrar('Usuarios', 'Contraseña restablecida',
            "Clave temporal generada para {$objetivo->correo} ({$objetivo->rol->nombre_rol})", $objetivo->id);

        return response()->json([
            'mensaje'  => 'Contraseña restablecida',
            'temporal' => $temporal,
            'correo'   => $objetivo->correo,
        ]);
    }

    /** Guarda el token de notificaciones push del celular del usuario */
    public function guardarPushToken(Request $request)
    {
        $request->validate(['token' => 'required|string|max:255']);

        // Un celular pertenece a una sola cuenta: quitarlo de cualquier otra
        Usuario::where('push_token', $request->token)
            ->where('id', '!=', $request->usuario->id)
            ->update(['push_token' => null]);

        $request->usuario->update(['push_token' => $request->token]);

        return response()->json(['mensaje' => 'Notificaciones activadas en este celular']);
    }

    /** Deja de enviar notificaciones push a este usuario (al cerrar sesión) */
    public function quitarPushToken(Request $request)
    {
        $request->usuario->update(['push_token' => null]);
        return response()->json(['mensaje' => 'Notificaciones desactivadas']);
    }
}