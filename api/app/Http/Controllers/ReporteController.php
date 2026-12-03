<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\CuotaMensual;
use App\Models\SaldoAnterior;
use App\Models\ComprobanteIngreso;
use App\Models\Egreso;
use App\Models\Socio;
use App\Models\DetalleComprobante;
use App\Models\Periodo;

class ReporteController extends Controller
{
    public function panel()
    {
        $totalRecaudado = ComprobanteIngreso::where('estado', 'Activo')
            ->whereMonth('fecha_pago', now()->month)
            ->whereYear('fecha_pago', now()->year)
            ->sum('monto_total');

        $conDeuda = CuotaMensual::whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])->distinct()->pluck('id_socio')
            ->merge(SaldoAnterior::whereIn('estado', SaldoAnterior::VIGENTES)->pluck('id_socio'));
        $totalMorosos = $conDeuda->unique()->count();

        $montoPendiente = (float) CuotaMensual::whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])
            ->sum('saldo_pendiente')
            + (float) SaldoAnterior::whereIn('estado', SaldoAnterior::VIGENTES)->sum('saldo_pendiente');

        $totalSocios = Socio::where('estado_actividad', 'Activo')->count();

        $totalEgresos = Egreso::whereMonth('fecha', now()->month)
            ->whereYear('fecha', now()->year)
            ->sum('monto');

        return response()->json([
            'total_recaudado_mes'   => number_format($totalRecaudado, 2, '.', ''),
            'total_morosos'         => $totalMorosos,
            'monto_total_pendiente' => number_format($montoPendiente, 2, '.', ''),
            'total_socios_activos'  => $totalSocios,
            'total_egresos_mes'     => number_format($totalEgresos, 2, '.', ''),
        ]);
    }

    /** Panel de trabajo diario (Secretaría): cobros de hoy, por vencer, morosos y avance del mes */
    public function miDia()
    {
        $hoy = now()->toDateString();

        $recibosHoy = ComprobanteIngreso::with('socio')->whereDate('fecha_pago', $hoy)->orderByDesc('id')->get();
        $activosHoy = $recibosHoy->where('estado', 'Activo');

        $pendientes = CuotaMensual::with(['socio', 'periodo'])
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])
            ->whereHas('socio', fn($q) => $q->where('estado_actividad', 'Activo'))
            ->get();

        $porVencer = $pendientes
            ->filter(fn($c) => $c->fecha_vencimiento->toDateString() >= $hoy
                && $c->fecha_vencimiento->toDateString() <= now()->addDays(7)->toDateString())
            ->sortBy('fecha_vencimiento')->values();
        $vencidas = $pendientes->filter(fn($c) => $c->fecha_vencimiento->toDateString() < $hoy);

        $periodo = \App\Models\Periodo::orderByDesc('anio')->orderByDesc('mes')->first();
        $delPeriodo = $periodo ? CuotaMensual::where('id_periodo', $periodo->id)->get() : collect();

        return response()->json([
            'hoy' => [
                'recibos'   => $activosHoy->count(),
                'total'     => round($activosHoy->sum('monto_total'), 2),
                'anulados'  => $recibosHoy->where('estado', 'Anulado')->count(),
                'por_forma' => $activosHoy->groupBy('forma_pago')->map(fn($g) => round($g->sum('monto_total'), 2)),
            ],
            'ultimos_recibos' => $recibosHoy->take(6)->map(fn($c) => [
                'id'                 => $c->id,
                'numero_comprobante' => $c->numero_comprobante,
                'nombres_completos'  => $c->socio?->nombres_completos,
                'id_socio'           => $c->id_socio,
                'monto_total'        => $c->monto_total,
                'forma_pago'         => $c->forma_pago,
                'estado'             => $c->estado,
                'hora'               => $c->created_at?->format('H:i'),
            ])->values(),
            'por_vencer' => [
                'cantidad' => $porVencer->count(),
                'total'    => round($porVencer->sum('saldo_pendiente'), 2),
                'lista'    => $porVencer->take(8)->map(fn($c) => [
                    'id_cuota'          => $c->id,
                    'id_socio'          => $c->id_socio,
                    'nombres_completos' => $c->socio->nombres_completos,
                    'cedula'            => $c->socio->cedula,
                    'telefono'          => $c->socio->telefono,
                    'saldo_pendiente'   => $c->saldo_pendiente,
                    'fecha_vencimiento' => $c->fecha_vencimiento->format('Y-m-d'),
                    'mes'               => $c->periodo->mes,
                    'anio'              => $c->periodo->anio,
                ])->values(),
            ],
            'vencidas' => [
                'cuotas' => $vencidas->count(),
                'socios' => $vencidas->pluck('id_socio')->unique()->count(),
                'total'  => round($vencidas->sum('saldo_pendiente'), 2),
            ],
            'periodo' => $periodo ? [
                'mes'      => $periodo->mes,
                'anio'     => $periodo->anio,
                'cuotas'   => $delPeriodo->count(),
                'pagadas'  => $delPeriodo->where('estado_cobro', 'Pagado')->count(),
                'generado' => round($delPeriodo->sum('monto_generado'), 2),
                'cobrado'  => round($delPeriodo->sum('monto_generado') - $delPeriodo->sum('saldo_pendiente'), 2),
            ] : null,
        ]);
    }

    /** Ingresos y egresos de los últimos N meses (para el gráfico del panel) */
    public function tendencia(Request $request)
    {
        $n = max(3, min(24, (int) $request->query('meses', 12)));
        $inicio = now()->startOfMonth()->subMonths($n - 1);

        $ingresos = ComprobanteIngreso::where('estado', 'Activo')
            ->where('fecha_pago', '>=', $inicio->toDateString())
            ->get(['fecha_pago', 'monto_total'])
            ->groupBy(fn($c) => $c->fecha_pago->format('Y-m'))
            ->map(fn($g) => $g->sum('monto_total'));

        $egresos = Egreso::where('fecha', '>=', $inicio->toDateString())
            ->get(['fecha', 'monto'])
            ->groupBy(fn($e) => \Carbon\Carbon::parse($e->fecha)->format('Y-m'))
            ->map(fn($g) => $g->sum('monto'));

        $serie = [];
        for ($i = 0; $i < $n; $i++) {
            $m = $inicio->copy()->addMonths($i);
            $k = $m->format('Y-m');
            $serie[] = [
                'clave'    => $k,
                'mes'      => $m->month,
                'anio'     => $m->year,
                'ingresos' => round((float) ($ingresos[$k] ?? 0), 2),
                'egresos'  => round((float) ($egresos[$k] ?? 0), 2),
            ];
        }

        return response()->json($serie);
    }

    public function morosos(Request $request)
    {
        $query = CuotaMensual::with(['socio.categoria', 'periodo'])
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])
            ->when($request->id_periodo, fn($q) => $q->where('id_periodo', $request->id_periodo));

        $cuotas = $query->get();

        // El saldo anterior (deuda del cuaderno) cuenta en el listado general, no al filtrar un período
        $anteriores = $request->id_periodo ? collect()
            : SaldoAnterior::with('socio.categoria')->whereIn('estado', SaldoAnterior::VIGENTES)->get()->keyBy('id_socio');

        $morosos = $cuotas->groupBy('id_socio')->keys()->merge($anteriores->keys())->unique()->map(function ($idSocio) use ($cuotas, $anteriores) {
            $cuotasSocio = $cuotas->where('id_socio', $idSocio);
            $anterior = $anteriores->get($idSocio);
            $socio = $cuotasSocio->first()?->socio ?? $anterior->socio;
            $periodos = $cuotasSocio->map(fn($c) => "{$c->periodo->mes}/{$c->periodo->anio}")->values();
            if ($anterior) $periodos->prepend('saldo anterior');
            return [
                'id_socio'              => $socio->id,
                'cedula'                => $socio->cedula,
                'nombres_completos'     => $socio->nombres_completos,
                'telefono'              => $socio->telefono,
                'nombre_categoria'      => $socio->categoria->nombre_categoria,
                'total_cuotas_pendientes' => $cuotasSocio->count(),
                'saldo_anterior'        => $anterior ? number_format((float) $anterior->saldo_pendiente, 2, '.', '') : '0.00',
                'total_deuda'           => round((float) $cuotasSocio->sum('saldo_pendiente') + (float) ($anterior?->saldo_pendiente ?? 0), 2),
                'periodos_adeudados'    => $periodos->join(', '),
            ];
        })->values()->sortByDesc('total_deuda')->values();

        return response()->json([
            'total_morosos'          => $morosos->count(),
            'monto_total_pendiente'  => number_format($morosos->sum('total_deuda'), 2, '.', ''),
            'morosos'                => $morosos,
        ]);
    }

    public function balance(Request $request)
    {
        $request->validate(['anio' => 'nullable|integer|min:2020|max:2100', 'id_periodo' => 'nullable|integer']);
        if ($request->anio) {
            return response()->json($this->balanceAnual((int) $request->anio));
        }
        return response()->json($this->datosBalance($this->filtroPeriodo($request->id_periodo)));
    }

    private const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

    /**
     * Qué entra en un balance: las cuotas y multas de ciertos períodos, y los abonos a saldos
     * anteriores y egresos entre dos fechas. null = todo.
     */
    private function filtroPeriodo($idPeriodo): ?array
    {
        $p = $idPeriodo ? Periodo::find($idPeriodo) : null;
        return $p ? ['periodos' => [$p->id], 'desde' => $p->fecha_inicio->format('Y-m-d'), 'hasta' => $p->fecha_fin->format('Y-m-d')] : null;
    }

    private function filtroMes(int $anio, int $mes): array
    {
        $ini = \Carbon\Carbon::create($anio, $mes, 1);
        return [
            'periodos' => Periodo::where('anio', $anio)->where('mes', $mes)->pluck('id')->all(),
            'desde' => $ini->toDateString(), 'hasta' => $ini->copy()->endOfMonth()->toDateString(),
        ];
    }

    /** Balance de un año completo, con el resultado de cada mes y el saldo acumulado */
    private function balanceAnual(int $anio): array
    {
        $datos = $this->datosBalance([
            'periodos' => Periodo::where('anio', $anio)->pluck('id')->all(),
            'desde' => "{$anio}-01-01", 'hasta' => "{$anio}-12-31",
        ]);

        $acumulado = 0.0;
        $mensual = [];
        $ultimoMes = $anio < now()->year ? 12 : ($anio > now()->year ? 0 : now()->month);
        for ($m = 1; $m <= $ultimoMes; $m++) {
            $r = $this->datosBalance($this->filtroMes($anio, $m), false)['resumen'];
            $saldoMes = (float) $r['total_ingresos'] - (float) $r['total_egresos'];
            $acumulado += $saldoMes;
            $mensual[] = [
                'mes' => $m, 'nombre' => self::MESES[$m - 1],
                'ingresos' => $r['total_ingresos'], 'egresos' => $r['total_egresos'],
                'saldo' => number_format($saldoMes, 2, '.', ''), 'acumulado' => number_format($acumulado, 2, '.', ''),
            ];
        }

        return $datos + ['anio' => $anio, 'mensual' => $mensual];
    }

    /** Balance en PDF (A4), con los mismos datos que la pantalla */
    public function balancePdf(Request $request)
    {
        if (!class_exists(\Dompdf\Dompdf::class)) {
            return response()->json(['mensaje' => 'Falta instalar la librería de PDF (composer require dompdf/dompdf)'], 500);
        }

        $anio    = $request->integer('anio') ?: null;
        $periodo = !$anio && $request->id_periodo ? Periodo::find($request->id_periodo) : null;
        $datos   = $anio ? $this->balanceAnual($anio) : $this->datosBalance($this->filtroPeriodo($periodo?->id));
        $titulo  = $anio ? "Año {$anio} (acumulado)"
            : ($periodo ? self::MESES[$periodo->mes - 1] . ' ' . $periodo->anio : 'Todos los períodos');

        $html = view('pdf.balance', [
            'd'        => $datos,
            'titulo'   => $titulo,
            'generado' => $request->usuario?->correo,
        ])->render();

        $pdf = new \Dompdf\Dompdf(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->render();

        $archivo = 'balance-' . ($anio ? "anual-{$anio}" : ($periodo ? sprintf('%d-%02d', $periodo->anio, $periodo->mes) : 'general')) . '.pdf';
        return response($pdf->output(), 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => "inline; filename={$archivo}",
        ]);
    }

    /**
     * @param array|null $f filtro de filtroPeriodo()/filtroMes() (null = todo)
     * @param bool $detalle false = solo el resumen (para el desglose mensual)
     */
    private function datosBalance(?array $f, bool $detalle = true): array
    {
        // Los egresos no tienen período propio: se filtran por fecha
        $filtrarEgresos = fn($q) => $q->when($f, fn($x) => $x->whereBetween('egresos.fecha', [$f['desde'], $f['hasta']]));

        // Líneas cobradas en recibos vigentes: cuotas y multas por su período; abonos a saldos anteriores por la fecha de pago
        $lineas = fn() => DetalleComprobante::join('comprobantes_ingreso as ci', 'detalle_comprobantes.id_comprobante', '=', 'ci.id')
            ->leftJoin('cuotas_mensuales as cm', 'detalle_comprobantes.id_cuota', '=', 'cm.id')
            ->leftJoin('multas_sanciones as ms', 'detalle_comprobantes.id_multa', '=', 'ms.id')
            ->where('ci.estado', 'Activo')
            ->when($f, fn($q) => $q->where(fn($w) => $w->whereIn('cm.id_periodo', $f['periodos'])->orWhereIn('ms.id_periodo', $f['periodos'])
                ->orWhere(fn($s) => $s->whereNotNull('detalle_comprobantes.id_saldo_anterior')
                    ->whereBetween('ci.fecha_pago', [$f['desde'], $f['hasta']]))));

        // Ingresos por forma de pago
        $ingresosPorForma = $lineas()
            ->select('ci.forma_pago', \DB::raw('SUM(detalle_comprobantes.monto_cobrado) as total'), \DB::raw('COUNT(DISTINCT ci.id) as cantidad'))
            ->groupBy('ci.forma_pago')
            ->get()
            ->keyBy('forma_pago');

        $totalIngresos = $ingresosPorForma->sum('total');
        $totalMultas   = (float) $lineas()->where('detalle_comprobantes.tipo_rubro', 'Multa')->sum('detalle_comprobantes.monto_cobrado');
        $totalAnteriores = (float) $lineas()->whereNotNull('detalle_comprobantes.id_saldo_anterior')->sum('detalle_comprobantes.monto_cobrado');
        $totalCuotas   = $totalIngresos - $totalMultas - $totalAnteriores;
        $totalEgresos  = $filtrarEgresos(Egreso::query())->sum('monto');
        $saldo         = $totalIngresos - $totalEgresos;

        $detalleIngresos = !$detalle ? collect() : $lineas()
            ->join('socios as s', 'ci.id_socio', '=', 's.id')
            ->select('ci.fecha_pago', 'ci.forma_pago', 's.nombres_completos', 's.cedula', 'detalle_comprobantes.descripcion_rubro', 'detalle_comprobantes.tipo_rubro', 'detalle_comprobantes.monto_cobrado')
            ->orderByDesc('ci.fecha_pago')
            ->get();

        $detalleEgresos = !$detalle ? collect() : $filtrarEgresos(Egreso::join('usuarios as u', 'egresos.id_usuario', '=', 'u.id'))
            ->select('egresos.*', 'u.correo as registrado_por')
            ->orderByDesc('egresos.fecha')
            ->get();

        return [
            'resumen' => [
                'total_ingresos'   => number_format($totalIngresos, 2, '.', ''),
                'total_cuotas'     => number_format($totalCuotas, 2, '.', ''),
                'total_multas'     => number_format($totalMultas, 2, '.', ''),
                'total_saldos_anteriores' => number_format($totalAnteriores, 2, '.', ''),
                'total_egresos'    => number_format($totalEgresos, 2, '.', ''),
                'saldo_disponible' => number_format($saldo, 2, '.', ''),
                'por_forma_pago'   => [
                    'efectivo'      => ['total' => number_format($ingresosPorForma->get('Efectivo')?->total ?? 0, 2, '.', ''),      'cantidad' => $ingresosPorForma->get('Efectivo')?->cantidad ?? 0],
                    'transferencia' => ['total' => number_format($ingresosPorForma->get('Transferencia')?->total ?? 0, 2, '.', ''), 'cantidad' => $ingresosPorForma->get('Transferencia')?->cantidad ?? 0],
                    'deposito'      => ['total' => number_format($ingresosPorForma->get('Deposito')?->total ?? 0, 2, '.', ''),      'cantidad' => $ingresosPorForma->get('Deposito')?->cantidad ?? 0],
                ],
            ],
            'detalle_ingresos' => $detalleIngresos,
            'detalle_egresos'  => $detalleEgresos,
        ];
    }
}
