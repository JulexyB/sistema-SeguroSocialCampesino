<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\SocioController;
use App\Http\Controllers\CuotaController;
use App\Http\Controllers\ComprobanteController;
use App\Http\Controllers\EgresoController;
use App\Http\Controllers\ReporteController;
use App\Http\Controllers\NotificacionController;
use App\Http\Controllers\MensajeController;
use App\Http\Controllers\UsuarioController;
use App\Http\Controllers\ConfiguracionController;
use App\Http\Controllers\BitacoraController;
use App\Http\Controllers\RespaldoController;
use App\Http\Controllers\ReunionController;
use App\Http\Controllers\MultaController;
use App\Http\Controllers\SaldoAnteriorController;

// Auth
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::post('/auth/refresh', [AuthController::class, 'refresh'])->middleware('throttle:30,1'); // fuera del middleware: acepta tokens vencidos
Route::get('/config/publica', [ConfiguracionController::class, 'publica']); // datos de contacto y pago (app móvil)
Route::get('/privacidad', [ConfiguracionController::class, 'privacidad']); // aviso de privacidad (público)

// Rutas protegidas
Route::middleware('auth.jwt')->group(function () {

    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me',      [AuthController::class, 'me']);

    // Socios
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/socios',                    [SocioController::class, 'index']);
        Route::get('/socios/por-categoria',      [SocioController::class, 'porCategoria']);
        Route::get('/socios/plantilla',          [SocioController::class, 'plantilla']);
        Route::get('/socios/siguiente-numero',   [SocioController::class, 'siguienteNumero']);
        Route::post('/socios',                   [SocioController::class, 'store']);
        Route::post('/socios/importar',          [SocioController::class, 'importar']);
        Route::get('/socios/{id}',               [SocioController::class, 'show']);
        Route::get('/socios/{id}/ficha',         [SocioController::class, 'ficha']);
        Route::get('/socios/{id}/certificado',   [SocioController::class, 'certificado']);
        Route::put('/socios/{id}',               [SocioController::class, 'update']);
        Route::patch('/socios/{id}/categoria',   [SocioController::class, 'cambiarCategoria']);
        Route::patch('/socios/{id}/confirmar-categoria', [SocioController::class, 'confirmarCategoria']);
    });

    // Cuotas y períodos
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/cuotas',                            [CuotaController::class, 'listarPeriodos']);
        Route::post('/cuotas',                           [CuotaController::class, 'crearPeriodo']);
        Route::get('/cuotas/{id}/cuotas',                [CuotaController::class, 'listarCuotas']);
        Route::post('/cuotas/{id}/generar',              [CuotaController::class, 'generarCuotas']);
        Route::post('/cuotas/pagar-varias',              [CuotaController::class, 'pagarVarias']);
        Route::post('/cuotas/pagar/{id}',                [CuotaController::class, 'registrarPago']);
    });

    // Comprobantes
    Route::get('/comprobantes', [ComprobanteController::class, 'index'])->middleware('auth.jwt:Directiva,Secretaria');
    Route::get('/comprobantes/cierre-caja', [ComprobanteController::class, 'cierreCaja'])->middleware('auth.jwt:Directiva,Secretaria');
    Route::post('/comprobantes/{id}/anular', [ComprobanteController::class, 'anular'])->middleware('auth.jwt:Directiva');
    Route::get('/comprobantes/mis-comprobantes', [ComprobanteController::class, 'misComprobantes']);
    Route::get('/comprobantes/socio/{id}',    [ComprobanteController::class, 'porSocio']);
    Route::get('/comprobantes/{id}',          [ComprobanteController::class, 'show']);
    Route::get('/comprobantes/{id}/pdf',      [ComprobanteController::class, 'generarPDF']);

    // Egresos
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/egresos',       [EgresoController::class, 'index']);
        Route::post('/egresos',      [EgresoController::class, 'store']);
    });
    // Eliminar movimientos de dinero: solo Directiva (igual que anular recibos)
    Route::delete('/egresos/{id}', [EgresoController::class, 'destroy'])->middleware('auth.jwt:Directiva');

    // Reuniones, asistencia y multas
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/reuniones',                   [ReunionController::class, 'index']);
        Route::post('/reuniones',                  [ReunionController::class, 'store']);
        Route::get('/reuniones/{id}',              [ReunionController::class, 'show']);
        Route::put('/reuniones/{id}/asistencia',   [ReunionController::class, 'guardarAsistencia']);
        Route::post('/reuniones/{id}/cerrar',      [ReunionController::class, 'cerrar']);
        Route::post('/reuniones/{id}/cancelar',    [ReunionController::class, 'cancelar']);
        Route::get('/multas',                      [MultaController::class, 'index']);
    });
    Route::post('/multas/{id}/anular', [MultaController::class, 'anular'])->middleware('auth.jwt:Directiva');
    Route::get('/multas/mias', [MultaController::class, 'mias']);

    // Saldos anteriores (deudas que venían del cuaderno)
    Route::get('/saldos-anteriores/mio', [SaldoAnteriorController::class, 'mio']);
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/saldos-anteriores',  [SaldoAnteriorController::class, 'index']);
        Route::post('/saldos-anteriores', [SaldoAnteriorController::class, 'guardar']);
    });
    Route::post('/saldos-anteriores/{id}/anular', [SaldoAnteriorController::class, 'anular'])->middleware('auth.jwt:Directiva');

    // Configuración, bitácora y respaldos (solo Directiva)
    Route::get('/categorias', [ConfiguracionController::class, 'categorias'])->middleware('auth.jwt:Directiva,Secretaria');
    Route::middleware('auth.jwt:Directiva')->group(function () {
        Route::get('/configuracion',              [ConfiguracionController::class, 'index']);
        Route::put('/configuracion',              [ConfiguracionController::class, 'update']);
        Route::post('/categorias',                [ConfiguracionController::class, 'guardarCategoria']);
        Route::put('/categorias/{id}',            [ConfiguracionController::class, 'guardarCategoria']);
        Route::get('/bitacora',                   [BitacoraController::class, 'index']);
        Route::get('/respaldos',                  [RespaldoController::class, 'index']);
        Route::post('/respaldos',                 [RespaldoController::class, 'store']);
        Route::get('/respaldos/{nombre}/descargar', [RespaldoController::class, 'descargar']);
    });

    // Reportes
    Route::middleware('auth.jwt:Directiva')->group(function () {
        Route::get('/reportes/panel',   [ReporteController::class, 'panel']);
        Route::get('/reportes/tendencia', [ReporteController::class, 'tendencia']);
        Route::get('/balance',          [ReporteController::class, 'balance']);
        Route::get('/balance/pdf',      [ReporteController::class, 'balancePdf']);
    });
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/reportes/morosos', [ReporteController::class, 'morosos']);
        Route::get('/reportes/mi-dia',  [ReporteController::class, 'miDia']);
    });

    // Notificaciones
    Route::get('/notificaciones/mis-notificaciones',  [NotificacionController::class, 'misNotificaciones']);
    Route::patch('/notificaciones/todas-leidas',       [NotificacionController::class, 'marcarTodasLeidas']);
    Route::patch('/notificaciones/{id}/leida',         [NotificacionController::class, 'marcarLeida']);
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/notificaciones/proximos-vencer',       [NotificacionController::class, 'proximosVencer']);
        Route::post('/notificaciones/enviar',               [NotificacionController::class, 'enviar']);
        Route::post('/notificaciones/enviar-masiva',        [NotificacionController::class, 'enviarMasiva']);
        Route::post('/notificaciones/generar-automaticas',  [NotificacionController::class, 'generarAutomaticas']);
    });

    // Mensajes
    Route::get('/mensajes/mis-mensajes',   [MensajeController::class, 'misMensajes']);
    Route::post('/mensajes',               [MensajeController::class, 'enviar']);
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/mensajes/recibidos',      [MensajeController::class, 'recibidos']);
        Route::post('/mensajes/responder',     [MensajeController::class, 'responder']);
        Route::patch('/mensajes/{id}/leido',   [MensajeController::class, 'marcarLeido']);
    });

    // Usuarios
    Route::middleware('auth.jwt:Directiva,Secretaria')->group(function () {
        Route::get('/usuarios',                  [UsuarioController::class, 'index']);
        Route::get('/usuarios/sin-usuario',      [UsuarioController::class, 'sociosSinUsuario']);
        Route::post('/usuarios',                 [UsuarioController::class, 'store']);
        Route::patch('/usuarios/{id}/estado',    [UsuarioController::class, 'toggleEstado']);
        Route::patch('/usuarios/{id}/password',  [UsuarioController::class, 'cambiarPassword']);
        Route::post('/usuarios/{id}/restablecer', [UsuarioController::class, 'restablecerPassword']);
    });
    Route::get('/usuarios/mi-historial',         [UsuarioController::class, 'miHistorial']);
    Route::get('/usuarios/mi-certificado',       [SocioController::class, 'miCertificado']);
    Route::post('/usuarios/push-token',          [UsuarioController::class, 'guardarPushToken']);
    Route::delete('/usuarios/push-token',        [UsuarioController::class, 'quitarPushToken']);
    //Route::put('/usuarios/mi-perfil',            [UsuarioController::class, 'actualizarMiPerfil']);
    Route::patch('/usuarios/mi-password',        [UsuarioController::class, 'cambiarMiPassword']);
    Route::get('/usuarios/mi-perfil', [SocioController::class, 'miPerfil']);
    Route::put('/usuarios/mi-perfil', [SocioController::class, 'actualizarMiPerfil']);
    // Socio — mis datos
    Route::get('/cuotas/mis-cuotas',             [CuotaController::class, 'misCuotas']);
});