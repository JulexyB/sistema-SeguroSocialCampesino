<?php

namespace App\Support;

use App\Models\Configuracion;
use App\Models\CuotaMensual;
use App\Models\Notificacion;
use App\Models\Periodo;
use App\Models\Socio;
use App\Models\Usuario;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Ciclo mensual de cuotas. Lo usan el botón "Generar cuotas" y la tarea automática.
 * Todas las operaciones son idempotentes: se pueden ejecutar varias veces sin duplicar nada.
 */
class CicloCuotas
{
    public const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

    /** Usuario que figura como autor de los avisos automáticos (la primera cuenta de Directiva) */
    public static function usuarioSistema(): ?Usuario
    {
        return Usuario::whereHas('rol', fn($q) => $q->where('nombre_rol', 'Directiva'))
            ->where('estado_activo', true)->orderBy('id')->first();
    }

    public static function nombrePeriodo(Periodo $p): string
    {
        return self::MESES[$p->mes - 1] . ' ' . $p->anio;
    }

    /** Crea el período del mes si no existe. Devuelve [periodo, creado?] */
    public static function asegurarPeriodo(int $mes, int $anio): array
    {
        $existente = Periodo::where('mes', $mes)->where('anio', $anio)->first();
        if ($existente) return [$existente, false];

        $inicio = Carbon::create($anio, $mes, 1);
        $periodo = Periodo::create([
            'mes' => $mes, 'anio' => $anio,
            'fecha_inicio' => $inicio->toDateString(),
            'fecha_fin'    => $inicio->copy()->endOfMonth()->toDateString(),
            'cerrado'      => false,
        ]);
        return [$periodo, true];
    }

    /**
     * Fecha de vencimiento de las cuotas de un mes, según la configuración:
     * un día fijo (1–28) o el último sábado del mes, que es la última jornada de cobro.
     */
    public static function fechaVencimiento(int $anio, int $mes): string
    {
        if (Configuracion::valor('cuota_vencimiento_modo', 'dia') === 'ultimo_sabado') {
            return Carbon::create($anio, $mes, 1)->lastOfMonth(Carbon::SATURDAY)->toDateString();
        }
        $dia = max(1, min(28, (int) Configuracion::valor('cuota_dia_vencimiento', 28)));
        return Carbon::create($anio, $mes, $dia)->toDateString();
    }

    /**
     * Genera las cuotas del período para los socios activos.
     * Omite a quienes ya la tienen, a las categorías sin monto definido ($0)
     * y a los socios con la categoría por confirmar (para no generar una deuda con el monto equivocado).
     */
    public static function generarCuotas(Periodo $periodo, bool $avisar = false, ?int $idUsuario = null): array
    {
        $vence = self::fechaVencimiento($periodo->anio, $periodo->mes);
        $idUsuario = $idUsuario ?? self::usuarioSistema()?->id;

        $res = ['generadas' => 0, 'omitidas' => 0, 'sin_monto' => 0, 'avisos' => 0];
        $res['por_confirmar'] = Socio::where('estado_actividad', 'Activo')->where('categoria_por_confirmar', true)->count();

        $socios = Socio::with('categoria')->where('estado_actividad', 'Activo')->where('categoria_por_confirmar', false)->get();
        $yaTienen = CuotaMensual::where('id_periodo', $periodo->id)->pluck('id_socio')->flip();

        DB::transaction(function () use ($socios, $yaTienen, $periodo, $vence, $avisar, $idUsuario, &$res) {
            foreach ($socios as $socio) {
                if ($yaTienen->has($socio->id)) { $res['omitidas']++; continue; }
                $monto = (float) ($socio->categoria?->cuota_mensual ?? 0);
                if ($monto <= 0) { $res['sin_monto']++; continue; }

                CuotaMensual::create([
                    'id_socio' => $socio->id, 'id_periodo' => $periodo->id,
                    'id_categoria' => $socio->id_categoria_actual,
                    'monto_generado' => $monto, 'saldo_pendiente' => $monto,
                    'estado_cobro' => 'Pendiente', 'fecha_vencimiento' => $vence,
                ]);
                $res['generadas']++;

                if ($avisar && $idUsuario) {
                    Notificacion::create([
                        'id_socio' => $socio->id, 'id_usuario_genera' => $idUsuario, 'tipo' => 'Informacion',
                        'asunto'  => 'Tu cuota de ' . self::nombrePeriodo($periodo) . ' ya está disponible',
                        'mensaje' => sprintf('Tu cuota de %s es de $%s y vence el %s. Puedes pagarla en la oficina o por transferencia.',
                            self::nombrePeriodo($periodo), number_format($monto, 2), Carbon::parse($vence)->format('d/m/Y')),
                        'leida' => false,
                    ]);
                    $res['avisos']++;
                }
            }
        });

        return $res;
    }

    /** Recordatorio a quienes tienen cuotas que vencen dentro de los próximos N días (una vez por cuota) */
    public static function enviarRecordatorios(int $dias): int
    {
        if ($dias <= 0 || !($idUsuario = self::usuarioSistema()?->id)) return 0;
        $hoy = now()->toDateString();

        $cuotas = CuotaMensual::with(['periodo', 'socio'])
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial'])
            ->whereBetween('fecha_vencimiento', [$hoy, now()->addDays($dias)->toDateString()])
            ->whereHas('socio', fn($q) => $q->where('estado_actividad', 'Activo'))
            ->get();

        $enviados = 0;
        foreach ($cuotas as $c) {
            $asunto = 'Recordatorio de pago — ' . self::nombrePeriodo($c->periodo);
            if (Notificacion::where('id_socio', $c->id_socio)->where('asunto', $asunto)->exists()) continue;

            $faltan = now()->startOfDay()->diffInDays($c->fecha_vencimiento->startOfDay());
            Notificacion::create([
                'id_socio' => $c->id_socio, 'id_usuario_genera' => $idUsuario, 'tipo' => 'Recordatorio',
                'asunto'  => $asunto,
                'mensaje' => sprintf('Tu cuota de %s por $%s vence %s (%s). Evita que pase a mora.',
                    self::nombrePeriodo($c->periodo), number_format($c->saldo_pendiente, 2),
                    $faltan == 0 ? 'hoy' : ($faltan == 1 ? 'mañana' : "en {$faltan} días"),
                    $c->fecha_vencimiento->format('d/m/Y')),
                'leida' => false,
            ]);
            $enviados++;
        }
        return $enviados;
    }

    /** Marca como "Mora" las cuotas vencidas y avisa una vez a cada socio afectado */
    public static function marcarMora(): array
    {
        $idUsuario = self::usuarioSistema()?->id;
        $vencidas = CuotaMensual::with('periodo')
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial'])
            ->where('fecha_vencimiento', '<', now()->toDateString())
            ->get();

        if ($vencidas->isEmpty()) return ['cuotas' => 0, 'socios' => 0];

        DB::transaction(function () use ($vencidas, $idUsuario) {
            CuotaMensual::whereIn('id', $vencidas->pluck('id'))->update(['estado_cobro' => 'Mora']);

            if (!$idUsuario) return;
            foreach ($vencidas->groupBy('id_socio') as $idSocio => $grupo) {
                $periodos = $grupo->map(fn($c) => self::nombrePeriodo($c->periodo))->implode(', ');
                Notificacion::create([
                    'id_socio' => $idSocio, 'id_usuario_genera' => $idUsuario, 'tipo' => 'Mora',
                    'asunto'  => $grupo->count() === 1 ? 'Tu cuota está vencida' : 'Tienes cuotas vencidas',
                    'mensaje' => sprintf('Tu cuota de %s venció y pasó a mora. Saldo: $%s. Acércate a la oficina para ponerte al día.',
                        $periodos, number_format($grupo->sum('saldo_pendiente'), 2)),
                    'leida' => false,
                ]);
            }
        });

        return ['cuotas' => $vencidas->count(), 'socios' => $vencidas->pluck('id_socio')->unique()->count()];
    }

    /**
     * Ciclo automático completo (lo ejecuta el programador de tareas cada hora).
     * - Día 1 en adelante: crea el período del mes y genera las cuotas (una vez por mes).
     * - Recordatorios N días antes del vencimiento.
     * - Marca la mora de las cuotas vencidas.
     */
    public static function ejecutar(): array
    {
        $resumen = [];

        if (Configuracion::valor('auto_generar_cuotas', '1') === '1') {
            [$periodo, $creado] = self::asegurarPeriodo(now()->month, now()->year);
            if ($creado) {
                $r = self::generarCuotas($periodo, true);
                $resumen[] = "Período " . self::nombrePeriodo($periodo) . " creado: {$r['generadas']} cuotas generadas"
                    . ($r['sin_monto'] ? ", {$r['sin_monto']} socios sin monto de categoría" : '');
                Auditoria::registrar('Cuotas', 'Cuotas generadas (automático)', end($resumen), $periodo->id, $r);
            }
        }

        $dias = (int) Configuracion::valor('auto_recordatorio_dias', '3');
        if ($n = self::enviarRecordatorios($dias)) {
            $resumen[] = "{$n} recordatorios de pago enviados";
            Auditoria::registrar('Avisos', 'Recordatorios automáticos', end($resumen));
        }

        if (Configuracion::valor('auto_marcar_mora', '1') === '1') {
            $m = self::marcarMora();
            if ($m['cuotas']) {
                $resumen[] = "{$m['cuotas']} cuotas pasaron a mora ({$m['socios']} socios avisados)";
                Auditoria::registrar('Cuotas', 'Cuotas en mora (automático)', end($resumen), null, $m);
            }
        }

        Configuracion::updateOrCreate(['clave' => 'auto_ultimo_ciclo'], ['valor' => now()->format('Y-m-d H:i')]);
        Configuracion::limpiarCache();

        return $resumen;
    }
}
