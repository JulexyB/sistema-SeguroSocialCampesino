<?php

namespace App\Support;

use App\Models\Notificacion;
use App\Models\Usuario;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Envía notificaciones push al celular de los socios mediante el servicio de Expo.
 * Si el socio no tiene un celular registrado, no hace nada (la app usa su respaldo local).
 */
class PushExpo
{
    private const URL = 'https://exp.host/--/api/v2/push/send';

    public static function enviarNotificacion(Notificacion $n): void
    {
        $tokens = Usuario::where('id_socio', $n->id_socio)
            ->where('estado_activo', true)
            ->whereNotNull('push_token')
            ->pluck('push_token')
            ->filter(fn($t) => str_starts_with($t, 'ExponentPushToken[') || str_starts_with($t, 'ExpoPushToken['))
            ->values();

        if ($tokens->isEmpty()) return;

        $mensajes = $tokens->map(fn($token) => [
            'to'        => $token,
            'title'     => $n->asunto,
            'body'      => mb_strimwidth($n->mensaje, 0, 180, '…'),
            'sound'     => 'default',
            'priority'  => 'high',
            'channelId' => 'avisos',
            'data'      => ['pantalla' => 'notificaciones', 'id' => $n->id],
        ])->all();

        try {
            $resp = Http::timeout(8)->acceptJson()->post(self::URL, $mensajes);

            // Limpiar tokens de celulares que desinstalaron la app
            foreach ($resp->json('data', []) as $i => $ticket) {
                if (($ticket['details']['error'] ?? null) === 'DeviceNotRegistered') {
                    Usuario::where('push_token', $mensajes[$i]['to'])->update(['push_token' => null]);
                }
            }
        } catch (\Throwable $e) {
            // Un fallo del envío push nunca debe impedir guardar el aviso
            Log::warning('No se pudo enviar la notificación push: ' . $e->getMessage());
        }
    }
}
