<?php

namespace Tests\Feature;

use App\Models\Bitacora;
use App\Models\ComprobanteIngreso;
use App\Models\SaldoAnterior;
use Tests\TestCase;

/** Saldo anterior: deudas que venían del cuaderno antes de usar el sistema. */
class SaldoAnteriorTest extends TestCase
{
    private function registrar($usuario, array $montos, string $corte = '2026-10-31')
    {
        return $this->como($usuario)->postJson('/api/saldos-anteriores', [
            'fecha_corte' => $corte,
            'items' => collect($montos)->map(fn($monto, $id) => ['id_socio' => $id, 'monto' => $monto])->values()->all(),
        ]);
    }

    public function test_se_registran_varios_saldos_de_una_vez_y_se_pueden_corregir(): void
    {
        $a = $this->crearSocio();
        $b = $this->crearSocio();
        $c = $this->crearSocio();
        $secre = $this->secretaria();

        $this->registrar($secre, [$a->id => 12, $b->id => 7.5, $c->id => null])->assertOk()
            ->assertJson(['creados' => 2, 'actualizados' => 0, 'eliminados' => 0]);

        $saldo = SaldoAnterior::where('id_socio', $a->id)->first();
        $this->assertSame('12.00', $saldo->saldo_pendiente);
        $this->assertSame('Deuda anterior al sistema, según el cuaderno (hasta Octubre 2026)', $saldo->descripcion);

        // Corrección antes de cobrar: cambia el monto de A y quita el de B
        $this->registrar($secre, [$a->id => 15, $b->id => 0, $c->id => null])->assertOk()
            ->assertJson(['creados' => 0, 'actualizados' => 1, 'eliminados' => 1]);
        $this->assertSame('15.00', $saldo->fresh()->monto_original);
        $this->assertFalse(SaldoAnterior::where('id_socio', $b->id)->exists());
        $this->assertTrue(Bitacora::where('accion', 'Saldos anteriores registrados')->exists());

        $lista = $this->como($secre)->getJson('/api/saldos-anteriores')->assertOk();
        $this->assertSame('15.00', $lista->json('resumen.total_pendiente'));
        // Sin cuotas en el sistema, se sugiere como corte el último día del mes anterior
        $this->assertSame(now()->startOfMonth()->subDay()->toDateString(), $lista->json('fecha_corte_sugerida'));
    }

    public function test_se_cobra_por_partes_y_al_anular_el_recibo_vuelve_la_deuda(): void
    {
        $socio = $this->crearSocio();
        $cuenta = $this->cuentaDeSocio($socio);
        $periodo = $this->periodoConCuotas(11, 2026);
        $secre = $this->secretaria();
        $this->registrar($secre, [$socio->id => 20]);
        $saldo = SaldoAnterior::firstOrFail();

        // La ficha y la app muestran la deuda completa: cuota $2 + saldo anterior $20
        $this->como($secre)->getJson("/api/socios/{$socio->id}/ficha")
            ->assertJsonPath('resumen.deuda', 22)->assertJsonPath('resumen.deuda_anterior', 20);
        $this->como($cuenta)->getJson('/api/saldos-anteriores/mio')->assertOk()->assertJsonPath('0.saldo_pendiente', '20.00');

        // No se puede abonar más de lo que debe
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['saldo_anterior' => ['id' => $saldo->id, 'monto' => 25]])->assertStatus(400);

        // Abono de $8 junto con la cuota del mes, en un solo recibo
        $id = $this->como($secre)->postJson('/api/cuotas/pagar-varias', [
            'ids' => [$this->cuotaDe($socio, $periodo)->id],
            'saldo_anterior' => ['id' => $saldo->id, 'monto' => 8],
        ])->assertCreated()->assertJson(['monto_total' => '10.00', 'abono_saldo_anterior' => '8.00'])->json('id_comprobante');

        $saldo->refresh();
        $this->assertSame('Parcial', $saldo->estado);
        $this->assertSame('12.00', $saldo->saldo_pendiente);
        $detalle = ComprobanteIngreso::with('detalles')->find($id)->detalles->firstWhere('id_saldo_anterior', $saldo->id);
        $this->assertStringStartsWith('Saldo anterior:', $detalle->descripcion_rubro);

        // Ya tiene abonos: no se puede cambiar el monto registrado
        $this->registrar($secre, [$socio->id => 30])->assertOk()->assertJsonPath('bloqueados.0', $socio->nombres_completos);
        $this->assertSame('20.00', $saldo->fresh()->monto_original);

        // Anular el recibo devuelve los $8
        $this->como($this->directiva())->postJson("/api/comprobantes/{$id}/anular", ['motivo' => 'Error de cobro'])->assertOk();
        $saldo->refresh();
        $this->assertSame('Pendiente', $saldo->estado);
        $this->assertSame('20.00', $saldo->saldo_pendiente);

        // Se paga todo
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['saldo_anterior' => ['id' => $saldo->id, 'monto' => 20]])->assertCreated();
        $this->assertSame('Pagado', $saldo->fresh()->estado);
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['saldo_anterior' => ['id' => $saldo->id, 'monto' => 1]])->assertStatus(400);
    }

    public function test_cuenta_en_certificado_morosos_panel_y_balance(): void
    {
        $socio = $this->crearSocio();
        $alDia = $this->crearSocio();
        $secre = $this->secretaria();
        $directiva = $this->directiva();
        $this->registrar($secre, [$socio->id => 10]);
        $saldo = SaldoAnterior::firstOrFail();

        $this->como($secre)->get("/api/socios/{$socio->id}/certificado")->assertStatus(422)
            ->assertJsonPath('mensaje', fn($m) => str_contains($m, 'saldo anterior $10.00'));

        $morosos = $this->como($secre)->getJson('/api/reportes/morosos')->assertOk();
        $this->assertSame(1, $morosos->json('total_morosos'));
        $this->assertSame('10.00', $morosos->json('monto_total_pendiente'));
        $this->assertSame('saldo anterior', $morosos->json('morosos.0.periodos_adeudados'));

        $this->como($directiva)->getJson('/api/reportes/panel')
            ->assertJsonPath('total_morosos', 1)->assertJsonPath('monto_total_pendiente', '10.00');

        // Un abono hoy entra en el balance del período del mes actual
        [$periodo] = \App\Support\CicloCuotas::asegurarPeriodo(now()->month, now()->year);
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['saldo_anterior' => ['id' => $saldo->id, 'monto' => 4]]);
        $b = $this->como($directiva)->getJson("/api/balance?id_periodo={$periodo->id}")->assertOk();
        $this->assertSame('4.00', $b->json('resumen.total_ingresos'));
        $this->assertSame('4.00', $b->json('resumen.total_saldos_anteriores'));
        $this->assertSame('0.00', $b->json('resumen.total_cuotas'));

        // Anulado por la Directiva: deja de contar como deuda
        $this->como($secre)->postJson("/api/saldos-anteriores/{$saldo->id}/anular", ['motivo' => 'Condonado por asamblea'])->assertForbidden();
        $this->como($directiva)->postJson("/api/saldos-anteriores/{$saldo->id}/anular", ['motivo' => 'Condonado por asamblea'])->assertOk();
        $this->como($secre)->get("/api/socios/{$socio->id}/certificado")->assertOk();
        $this->assertSame(0, $this->como($secre)->getJson('/api/reportes/morosos')->json('total_morosos'));
    }

    public function test_un_socio_no_registra_saldos(): void
    {
        $socio = $this->crearSocio();
        $cuenta = $this->cuentaDeSocio($socio);
        $this->registrar($cuenta, [$socio->id => 1])->assertForbidden();
        $this->como($cuenta)->getJson('/api/saldos-anteriores')->assertForbidden();
    }
}
