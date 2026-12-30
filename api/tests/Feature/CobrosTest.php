<?php

namespace Tests\Feature;

use App\Models\ComprobanteIngreso;
use App\Models\MultaSancion;
use App\Models\Notificacion;
use Tests\TestCase;

/** Cobros, recibos, anulaciones y balance: el dinero tiene que cuadrar siempre. */
class CobrosTest extends TestCase
{
    private function multaPara($socio, $periodo, float $monto = 5): MultaSancion
    {
        return MultaSancion::create([
            'id_socio' => $socio->id, 'id_periodo' => $periodo->id,
            'id_usuario_emite' => $this->directiva()->id,
            'motivo' => 'Inasistencia de prueba', 'monto' => $monto,
            'estado_cobro' => 'Pendiente', 'fecha_emision' => '2026-01-10',
        ]);
    }

    public function test_pago_parcial_y_luego_completo_de_una_cuota(): void
    {
        $socio = $this->crearSocio('Comuneros y Seguridad Social'); // $5.75
        $periodo = $this->periodoConCuotas();
        $cuota = $this->cuotaDe($socio, $periodo);
        $secre = $this->secretaria();

        $this->como($secre)->postJson("/api/cuotas/pagar/{$cuota->id}", ['monto_pagado' => 2.75])
            ->assertCreated()
            ->assertJson(['estado_cuota' => 'Parcial', 'saldo_pendiente' => '3.00']);

        $this->como($secre)->postJson("/api/cuotas/pagar/{$cuota->id}", ['monto_pagado' => 3.01])
            ->assertStatus(400); // no se puede cobrar más del saldo

        $r = $this->como($secre)->postJson("/api/cuotas/pagar/{$cuota->id}", ['monto_pagado' => 3, 'forma_pago' => 'Transferencia'])
            ->assertCreated()
            ->assertJson(['estado_cuota' => 'Pagado', 'saldo_pendiente' => '0.00']);

        $this->assertMatchesRegularExpression('/^COMP-\d{4}-\d{6}$/', $r->json('numero_comprobante'));
        $this->assertSame(2, ComprobanteIngreso::where('id_socio', $socio->id)->count());
        $this->assertSame(2, Notificacion::where('id_socio', $socio->id)->where('asunto', 'like', 'Pago registrado%')->count());

        $this->como($secre)->postJson("/api/cuotas/pagar/{$cuota->id}", ['monto_pagado' => 1])
            ->assertStatus(400); // ya pagada
    }

    public function test_un_recibo_por_varias_cuotas_y_multas_del_mismo_socio(): void
    {
        $socio = $this->crearSocio(); // Comuneros $2.00
        $enero = $this->periodoConCuotas(1);
        $febrero = $this->periodoConCuotas(2);
        $multa = $this->multaPara($socio, $febrero, 5);

        $r = $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', [
            'ids'    => [$this->cuotaDe($socio, $enero)->id, $this->cuotaDe($socio, $febrero)->id],
            'multas' => [$multa->id],
        ])->assertCreated()->assertJson(['cuotas_pagadas' => 2, 'multas_pagadas' => 1, 'monto_total' => '9.00']);

        $recibo = ComprobanteIngreso::with('detalles')->find($r->json('id_comprobante'));
        $this->assertCount(3, $recibo->detalles);
        $this->assertSame(['Cuota', 'Cuota', 'Multa'], $recibo->detalles->pluck('tipo_rubro')->sort()->values()->all());
        $this->assertSame('Pagado', $this->cuotaDe($socio, $enero)->estado_cobro);
        $this->assertSame('Cobrado', $multa->fresh()->estado_cobro);
    }

    public function test_se_puede_cobrar_solo_una_multa(): void
    {
        $socio = $this->crearSocio();
        [$periodo] = \App\Support\CicloCuotas::asegurarPeriodo(1, 2026);
        $multa = $this->multaPara($socio, $periodo, 2.5);

        $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', ['multas' => [$multa->id]])
            ->assertCreated()->assertJson(['cuotas_pagadas' => 0, 'multas_pagadas' => 1, 'monto_total' => '2.50']);
        $this->assertSame('Cobrado', $multa->fresh()->estado_cobro);
    }

    public function test_no_se_mezclan_socios_en_un_mismo_recibo(): void
    {
        $a = $this->crearSocio();
        $b = $this->crearSocio();
        $periodo = $this->periodoConCuotas();

        $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', [
            'ids' => [$this->cuotaDe($a, $periodo)->id, $this->cuotaDe($b, $periodo)->id],
        ])->assertStatus(400);

        $this->assertSame(0, ComprobanteIngreso::count());
    }

    public function test_anular_un_recibo_devuelve_las_cuotas_y_multas_a_pendiente(): void
    {
        $socio = $this->crearSocio();
        $periodo = $this->periodoConCuotas();
        $cuota = $this->cuotaDe($socio, $periodo);
        $multa = $this->multaPara($socio, $periodo, 3);

        $id = $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', ['ids' => [$cuota->id], 'multas' => [$multa->id]])
            ->json('id_comprobante');

        // La secretaria no puede anular; la Directiva sí, con motivo
        $this->como($this->secretaria())->postJson("/api/comprobantes/{$id}/anular", ['motivo' => 'Error de digitación'])->assertForbidden();
        $directiva = $this->directiva();
        $this->como($directiva)->postJson("/api/comprobantes/{$id}/anular", ['motivo' => 'x'])->assertStatus(422);
        $this->como($directiva)->postJson("/api/comprobantes/{$id}/anular", ['motivo' => 'Error de digitación'])->assertOk();

        $cuota->refresh();
        $this->assertSame('Pendiente', $cuota->estado_cobro);
        $this->assertSame('2.00', $cuota->saldo_pendiente);
        $this->assertSame('Pendiente', $multa->fresh()->estado_cobro);
        $this->assertSame('Anulado', ComprobanteIngreso::find($id)->estado);

        $this->como($directiva)->postJson("/api/comprobantes/{$id}/anular", ['motivo' => 'Otra vez más'])->assertStatus(400);
    }

    public function test_anular_un_pago_parcial_deja_la_cuota_como_estaba(): void
    {
        $socio = $this->crearSocio('Comuneros y Seguridad Social'); // $5.75
        $periodo = $this->periodoConCuotas();
        $cuota = $this->cuotaDe($socio, $periodo);
        $secre = $this->secretaria();

        $this->como($secre)->postJson("/api/cuotas/pagar/{$cuota->id}", ['monto_pagado' => 2]);
        $id = $this->como($secre)->postJson("/api/cuotas/pagar/{$cuota->id}", ['monto_pagado' => 1.5])->json('id_comprobante');

        $this->como($this->directiva())->postJson("/api/comprobantes/{$id}/anular", ['motivo' => 'Cobro duplicado'])->assertOk();

        $cuota->refresh();
        $this->assertSame('Parcial', $cuota->estado_cobro);
        $this->assertSame('3.75', $cuota->saldo_pendiente);
    }

    public function test_el_balance_suma_cuotas_y_multas_y_excluye_recibos_anulados(): void
    {
        $a = $this->crearSocio();                                   // $2.00
        $b = $this->crearSocio('Comuneros y Seguridad Social');     // $5.75
        $periodo = $this->periodoConCuotas();
        $multa = $this->multaPara($a, $periodo, 4);
        $secre = $this->secretaria();
        $directiva = $this->directiva();

        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($a, $periodo)->id], 'multas' => [$multa->id]]);
        $idB = $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($b, $periodo)->id], 'forma_pago' => 'Deposito'])
            ->json('id_comprobante');
        $this->como($secre)->postJson('/api/egresos', ['concepto' => 'Útiles de oficina', 'monto' => 1.5, 'fecha' => '2026-01-15'])->assertCreated();

        $r = $this->como($directiva)->getJson("/api/balance?id_periodo={$periodo->id}")->assertOk();
        $this->assertSame('11.75', $r->json('resumen.total_ingresos'));
        $this->assertSame('7.75', $r->json('resumen.total_cuotas'));
        $this->assertSame('4.00', $r->json('resumen.total_multas'));
        $this->assertSame('1.50', $r->json('resumen.total_egresos'));
        $this->assertSame('10.25', $r->json('resumen.saldo_disponible'));
        $this->assertSame('5.75', $r->json('resumen.por_forma_pago.deposito.total'));

        $this->como($directiva)->postJson("/api/comprobantes/{$idB}/anular", ['motivo' => 'Prueba de anulación']);

        $r = $this->como($directiva)->getJson("/api/balance?id_periodo={$periodo->id}");
        $this->assertSame('6.00', $r->json('resumen.total_ingresos'));
        $this->assertSame('4.50', $r->json('resumen.saldo_disponible'));
    }

    public function test_el_balance_anual_suma_el_anio_y_acumula_mes_a_mes(): void
    {
        $socio = $this->crearSocio(); // $2.00
        $enero = $this->periodoConCuotas(1, 2025);
        $febrero = $this->periodoConCuotas(2, 2025);
        $diciembre = $this->periodoConCuotas(12, 2024); // otro año: no debe sumar
        $secre = $this->secretaria();
        foreach ([$enero, $febrero, $diciembre] as $p) {
            $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($socio, $p)->id]])->assertCreated();
        }
        $this->como($secre)->postJson('/api/egresos', ['concepto' => 'Papelería', 'monto' => 0.5, 'fecha' => '2025-02-10'])->assertCreated();

        $r = $this->como($this->directiva())->getJson('/api/balance?anio=2025')->assertOk();
        $this->assertSame('4.00', $r->json('resumen.total_ingresos'));
        $this->assertSame('0.50', $r->json('resumen.total_egresos'));
        $this->assertSame('3.50', $r->json('resumen.saldo_disponible'));
        $this->assertCount(12, $r->json('mensual')); // año pasado: los 12 meses
        $this->assertSame(['2.00', '2.00', '0.00'], array_column(array_slice($r->json('mensual'), 0, 3), 'ingresos'));
        $this->assertSame(['2.00', '3.50', '3.50'], array_column(array_slice($r->json('mensual'), 0, 3), 'acumulado'));
        $this->assertSame('3.50', $r->json('mensual.11.acumulado'));

        $pdf = $this->como($this->directiva())->get('/api/balance/pdf?anio=2025')->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());
    }

    public function test_cierre_de_caja_genera_el_pdf_del_dia(): void
    {
        $socio = $this->crearSocio();
        $periodo = $this->periodoConCuotas();
        $secre = $this->secretaria();
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($socio, $periodo)->id]]);

        $r = $this->como($secre)->get('/api/comprobantes/cierre-caja')->assertOk();
        $this->assertStringStartsWith('application/pdf', $r->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF', $r->getContent());
    }

    public function test_cierre_de_caja_descuenta_los_gastos_pagados_con_el_efectivo_del_dia(): void
    {
        $a = $this->crearSocio('Comuneros y Seguridad Social'); // $5.75 en efectivo
        $b = $this->crearSocio();                               // $2.00 por transferencia
        $periodo = $this->periodoConCuotas();
        $secre = $this->secretaria();
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($a, $periodo)->id]])->assertCreated();
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($b, $periodo)->id], 'forma_pago' => 'Transferencia'])->assertCreated();

        $hoy = now()->toDateString();
        $this->como($secre)->postJson('/api/egresos', ['concepto' => 'Luz', 'monto' => 3.5, 'fecha' => $hoy, 'pagado_de_caja' => true])->assertCreated();
        $this->como($secre)->postJson('/api/egresos', ['concepto' => 'Internet', 'monto' => 24, 'fecha' => $hoy, 'pagado_de_caja' => false])->assertCreated();
        $this->como($secre)->postJson('/api/egresos', ['concepto' => 'Agua (ayer)', 'monto' => 1, 'fecha' => now()->subDay()->toDateString(), 'pagado_de_caja' => true])->assertCreated();

        $d = \App\Support\CierreCaja::datos(now());
        $this->assertSame(7.75, $d['total']);
        $this->assertSame(5.75, $d['porForma']['Efectivo']['total']);
        $this->assertSame(['Luz'], $d['gastos']->pluck('concepto')->all()); // ni el voucher ni el de ayer
        $this->assertSame(3.5, $d['totalGastos']);
        $this->assertSame(2.25, $d['efectivoAEntregar']);

        // El balance sigue restando todos los egresos, se hayan pagado como se hayan pagado
        $r = $this->como($this->directiva())->getJson('/api/balance')->assertOk();
        $this->assertSame('28.50', $r->json('resumen.total_egresos'));

        $this->como($secre)->get('/api/comprobantes/cierre-caja')->assertOk();
    }
}
