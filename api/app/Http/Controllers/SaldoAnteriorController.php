<?php

namespace App\Http\Controllers;

use App\Models\CuotaMensual;
use App\Models\Notificacion;
use App\Models\SaldoAnterior;
use App\Models\Socio;
use App\Support\Auditoria;
use App\Support\CicloCuotas;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Saldos anteriores: deudas que los socios traían antes de usar el sistema (según el cuaderno).
 * Se registran una vez, se cobran como cualquier deuda (completo o por partes) y no se pueden
 * modificar después de recibir abonos: en ese caso solo la Directiva puede anularlos.
 */
class SaldoAnteriorController extends Controller
{
    private const ESTADOS_ACTUALES = ['Pendiente', 'Parcial', 'Pagado'];

    /** Lista de socios con su saldo anterior, para registrarlos de corrido desde el cuaderno */
    public function index()
    {
        $saldos = SaldoAnterior::whereIn('estado', self::ESTADOS_ACTUALES)->orderBy('id')->get()->keyBy('id_socio');

        $socios = Socio::with('categoria')
            ->where(fn($q) => $q->where('estado_actividad', 'Activo')->orWhereIn('id', $saldos->keys()))
            ->orderBy('nombres_completos')->get()
            ->map(fn($s) => [
                'id_socio'          => $s->id,
                'cedula'            => $s->cedula,
                'nombres_completos' => $s->nombres_completos,
                'nombre_categoria'  => $s->categoria?->nombre_categoria,
                'estado_actividad'  => $s->estado_actividad,
                'saldo'             => $saldos->get($s->id),
            ]);

        [$corte, $descripcion] = self::sugerencias();

        return response()->json([
            'fecha_corte_sugerida' => $corte,
            'descripcion_sugerida' => $descripcion,
            'socios'  => $socios,
            'resumen' => [
                'registrados'     => $saldos->count(),
                'total_original'  => number_format($saldos->sum(fn($s) => (float) $s->monto_original), 2, '.', ''),
                'total_pendiente' => number_format($saldos->sum(fn($s) => (float) $s->saldo_pendiente), 2, '.', ''),
                'total_cobrado'   => number_format($saldos->sum(fn($s) => (float) $s->abonado), 2, '.', ''),
                'por_cobrar'      => $saldos->whereIn('estado', SaldoAnterior::VIGENTES)->count(),
            ],
        ]);
    }

    /**
     * Guarda varios saldos a la vez. Monto vacío o 0 quita el saldo (si aún no tiene abonos).
     * items: [{ id_socio, monto }]
     */
    public function guardar(Request $request)
    {
        $request->validate([
            'items'            => 'required|array|min:1|max:3000',
            'items.*.id_socio' => 'required|integer|exists:socios,id',
            'items.*.monto'    => 'nullable|numeric|min:0|max:99999',
            'fecha_corte'      => 'required|date|before_or_equal:today',
            'descripcion'      => 'nullable|string|max:250',
        ], [
            'items.*.monto.max' => 'El monto es demasiado alto',
            'fecha_corte.before_or_equal' => 'La fecha de corte no puede ser futura',
        ]);

        $corte = Carbon::parse($request->fecha_corte)->toDateString();
        $descripcion = trim((string) $request->descripcion) ?: self::sugerencias($corte)[1];
        $res = ['creados' => 0, 'actualizados' => 0, 'eliminados' => 0, 'bloqueados' => []];
        $cambios = [];

        DB::transaction(function () use ($request, $corte, $descripcion, &$res, &$cambios) {
            foreach ($request->items as $item) {
                $monto = round((float) ($item['monto'] ?? 0), 2);
                $actual = SaldoAnterior::with('socio')->where('id_socio', $item['id_socio'])
                    ->whereIn('estado', self::ESTADOS_ACTUALES)->latest('id')->first();

                if ($actual && (float) $actual->abonado > 0) {
                    // Ya tiene abonos: no se toca (para corregirlo hay que anular recibos o el saldo)
                    if (abs($monto - (float) $actual->monto_original) > 0.001) {
                        $res['bloqueados'][] = $actual->socio->nombres_completos;
                    }
                    continue;
                }

                if ($actual && $monto <= 0) {
                    $cambios[] = "{$actual->socio->nombres_completos}: quitado (era \${$actual->monto_original})";
                    $actual->delete(); // sin abonos: no hay recibos que lo referencien
                    $res['eliminados']++;
                } elseif ($actual) {
                    if (abs($monto - (float) $actual->monto_original) > 0.001
                        || $actual->descripcion !== $descripcion || $actual->fecha_corte->toDateString() !== $corte) {
                        $cambios[] = "{$actual->socio->nombres_completos}: \${$actual->monto_original} → \$" . number_format($monto, 2);
                        $actual->update([
                            'monto_original' => $monto, 'saldo_pendiente' => $monto,
                            'descripcion' => $descripcion, 'fecha_corte' => $corte,
                        ]);
                        $res['actualizados']++;
                    }
                } elseif ($monto > 0) {
                    $nuevo = SaldoAnterior::create([
                        'id_socio' => $item['id_socio'], 'monto_original' => $monto, 'saldo_pendiente' => $monto,
                        'descripcion' => $descripcion, 'fecha_corte' => $corte, 'estado' => 'Pendiente',
                        'id_usuario_registra' => $request->usuario->id,
                    ]);
                    $cambios[] = "{$nuevo->socio->nombres_completos}: \$" . number_format($monto, 2);
                    $res['creados']++;
                }
            }
        });

        if ($cambios) {
            Auditoria::registrar('Cuotas', 'Saldos anteriores registrados',
                sprintf('%d nuevos, %d modificados, %d quitados (deuda hasta %s)',
                    $res['creados'], $res['actualizados'], $res['eliminados'], Carbon::parse($corte)->format('d/m/Y')),
                null, ['cambios' => array_slice($cambios, 0, 200)]);
        }

        $total = $res['creados'] + $res['actualizados'] + $res['eliminados'];
        return response()->json([
            'mensaje' => $total ? 'Saldos anteriores guardados' : 'No había cambios que guardar',
            ...$res,
        ]);
    }

    /** Anula un saldo anterior (por ejemplo, si se registró por error o la asamblea lo condonó) */
    public function anular(Request $request, $id)
    {
        $request->validate(['motivo' => 'required|string|min:5|max:300']);
        $saldo = SaldoAnterior::with('socio')->findOrFail($id);
        if (!in_array($saldo->estado, SaldoAnterior::VIGENTES, true)) {
            return response()->json(['mensaje' => $saldo->estado === 'Pagado'
                ? 'Este saldo ya está pagado: para revertirlo, anula los recibos correspondientes'
                : 'Este saldo ya está anulado'], 400);
        }

        $saldo->update(['estado' => 'Anulado', 'motivo_anulacion' => $request->motivo]);

        Notificacion::create([
            'id_socio' => $saldo->id_socio, 'id_usuario_genera' => $request->usuario->id, 'tipo' => 'Informacion',
            'asunto'  => 'Saldo anterior anulado',
            'mensaje' => sprintf('Se anuló tu saldo anterior pendiente de $%s. Motivo: %s', number_format((float) $saldo->saldo_pendiente, 2), $request->motivo),
            'leida'   => false,
        ]);
        Auditoria::registrar('Cuotas', 'Saldo anterior anulado',
            sprintf('%s: saldo pendiente $%s (original $%s). Motivo: %s',
                $saldo->socio->nombres_completos, $saldo->saldo_pendiente, $saldo->monto_original, $request->motivo),
            $saldo->id);

        return response()->json(['mensaje' => 'Saldo anterior anulado']);
    }

    /** Saldo anterior del socio que consulta (app móvil) */
    public function mio(Request $request)
    {
        return response()->json(
            SaldoAnterior::where('id_socio', $request->usuario->id_socio)
                ->whereIn('estado', self::ESTADOS_ACTUALES)->orderByDesc('id')->get()
        );
    }

    /**
     * Fecha de corte sugerida: el último día antes del primer mes con cuotas en el sistema.
     * @return array{0: string, 1: string} [fecha Y-m-d, descripción]
     */
    public static function sugerencias(?string $corte = null): array
    {
        if (!$corte) {
            $primera = CuotaMensual::join('periodos as p', 'cuotas_mensuales.id_periodo', '=', 'p.id')
                ->orderBy('p.anio')->orderBy('p.mes')->value('p.fecha_inicio');
            $corte = ($primera ? Carbon::parse($primera) : now()->startOfMonth())->subDay()->toDateString();
        }
        $f = Carbon::parse($corte);
        return [$corte, 'Deuda anterior al sistema, según el cuaderno (hasta ' . CicloCuotas::MESES[$f->month - 1] . ' ' . $f->year . ')'];
    }
}
