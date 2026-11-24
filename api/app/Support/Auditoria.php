<?php

namespace App\Support;

use App\Models\Bitacora;
use Illuminate\Support\Facades\Log;

/**
 * Registra acciones en la bitácora.
 * Nunca interrumpe la operación principal: si falla el registro, solo se anota en el log.
 *
 * Uso: Auditoria::registrar('Cobros', 'Pago registrado', 'Recibo COMP-2026-000001 por $2.00', $comp->id, [...]);
 */
class Auditoria
{
    public static function registrar(
        string $modulo,
        string $accion,
        string $descripcion,
        ?int $idReferencia = null,
        ?array $datos = null,
        $usuario = null
    ): void {
        try {
            $request = request();
            $usuario = $usuario ?? $request?->usuario;

            Bitacora::create([
                'id_usuario'     => $usuario?->id,
                'usuario_correo' => $usuario?->correo,
                'modulo'         => $modulo,
                'accion'         => $accion,
                'descripcion'    => mb_substr($descripcion, 0, 500),
                'id_referencia'  => $idReferencia,
                'datos'          => $datos,
                'ip'             => $request?->ip(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('No se pudo registrar en la bitácora: ' . $e->getMessage());
        }
    }

    /** Devuelve solo los campos que cambiaron: ['campo' => ['antes' => x, 'despues' => y]] */
    public static function cambios(array $antes, array $despues): array
    {
        $diff = [];
        foreach ($despues as $campo => $nuevo) {
            $viejo = $antes[$campo] ?? null;
            if ((string) $viejo !== (string) $nuevo) {
                $diff[$campo] = ['antes' => $viejo, 'despues' => $nuevo];
            }
        }
        return $diff;
    }
}
