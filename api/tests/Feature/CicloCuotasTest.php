<?php

namespace Tests\Feature;

use App\Models\Configuracion;
use App\Models\CuotaMensual;
use App\Models\Notificacion;
use App\Models\Periodo;
use App\Support\CicloCuotas;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Ciclo mensual automático: genera cuotas, recuerda el pago y marca la mora. */
class CicloCuotasTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->directiva(); // autor de los avisos automáticos
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    /** Categoría creada por la Directiva sin monto todavía */
    private function categoriaSinMonto(): string
    {
        \App\Models\CategoriaSocio::firstOrCreate(['nombre_categoria' => 'Categoría nueva'], ['cuota_mensual' => 0]);
        return 'Categoría nueva';
    }

    public function test_el_primer_dia_del_mes_crea_el_periodo_y_las_cuotas_una_sola_vez(): void
    {
        Carbon::setTestNow('2026-03-01 08:00');
        $comunero = $this->crearSocio();                                    // $2.00
        $jubilado = $this->crearSocio($this->categoriaSinMonto());          // $0 (monto sin definir)
        $inactivo = $this->crearSocio('Comuneros', ['estado_actividad' => 'Inactivo']);

        CicloCuotas::ejecutar();

        $marzo = Periodo::where('mes', 3)->where('anio', 2026)->firstOrFail();
        $cuota = $this->cuotaDe($comunero, $marzo);
        $this->assertSame('2.00', $cuota->monto_generado);
        $this->assertSame('2026-03-28', $cuota->fecha_vencimiento->toDateString()); // día 28 por defecto
        $this->assertFalse(CuotaMensual::where('id_socio', $jubilado->id)->exists());
        $this->assertFalse(CuotaMensual::where('id_socio', $inactivo->id)->exists());
        $this->assertTrue(Notificacion::where('id_socio', $comunero->id)->where('asunto', 'Tu cuota de Marzo 2026 ya está disponible')->exists());

        // Se ejecuta cada hora: no debe duplicar nada
        CicloCuotas::ejecutar();
        CicloCuotas::ejecutar();
        $this->assertSame(1, CuotaMensual::count());
        $this->assertSame(1, Periodo::count());
        $this->assertSame(1, Notificacion::where('asunto', 'like', 'Tu cuota de%')->count());
        $this->assertSame('2026-03-01 08:00', Configuracion::valor('auto_ultimo_ciclo'));
    }

    public function test_respeta_el_dia_de_vencimiento_configurado(): void
    {
        Configuracion::updateOrCreate(['clave' => 'cuota_dia_vencimiento'], ['valor' => '10']);
        Configuracion::limpiarCache();
        Carbon::setTestNow('2026-04-01 08:00');
        $socio = $this->crearSocio();

        CicloCuotas::ejecutar();

        $this->assertSame('2026-04-10', CuotaMensual::where('id_socio', $socio->id)->first()->fecha_vencimiento->toDateString());
    }

    public function test_puede_vencer_el_ultimo_sabado_del_mes(): void
    {
        Configuracion::updateOrCreate(['clave' => 'cuota_vencimiento_modo'], ['valor' => 'ultimo_sabado']);
        Configuracion::limpiarCache();
        $this->assertSame('2027-01-30', CicloCuotas::fechaVencimiento(2027, 1)); // cae después del 28
        $this->assertSame('2027-02-27', CicloCuotas::fechaVencimiento(2027, 2));
        $this->assertSame('2027-07-31', CicloCuotas::fechaVencimiento(2027, 7)); // último día del mes

        Carbon::setTestNow('2027-01-01 08:00');
        $socio = $this->crearSocio();
        CicloCuotas::ejecutar();
        $enero = Periodo::where('mes', 1)->where('anio', 2027)->firstOrFail();
        $this->assertSame('2027-01-30', $this->cuotaDe($socio, $enero)->fecha_vencimiento->toDateString());

        Carbon::setTestNow('2027-01-29 08:00'); // antes, con el día 28, aquí ya pasaba a mora
        CicloCuotas::ejecutar();
        $this->assertSame('Pendiente', $this->cuotaDe($socio, $enero)->estado_cobro);

        Carbon::setTestNow('2027-01-31 08:00'); // pasó la última jornada de cobro
        CicloCuotas::ejecutar();
        $this->assertSame('Mora', $this->cuotaDe($socio, $enero)->estado_cobro);
    }

    public function test_recordatorio_unico_pocos_dias_antes_de_vencer(): void
    {
        Carbon::setTestNow('2026-03-01 08:00');
        $socio = $this->crearSocio();
        CicloCuotas::ejecutar();

        Carbon::setTestNow('2026-03-24 08:00'); // faltan 4 días: aún no
        CicloCuotas::ejecutar();
        $this->assertSame(0, Notificacion::where('tipo', 'Recordatorio')->count());

        Carbon::setTestNow('2026-03-25 08:00'); // faltan 3 días
        CicloCuotas::ejecutar();
        Carbon::setTestNow('2026-03-26 08:00');
        CicloCuotas::ejecutar();

        $recordatorios = Notificacion::where('id_socio', $socio->id)->where('tipo', 'Recordatorio')->get();
        $this->assertCount(1, $recordatorios);
        $this->assertSame('Recordatorio de pago — Marzo 2026', $recordatorios->first()->asunto);
        $this->assertStringContainsString('en 3 días', $recordatorios->first()->mensaje);
    }

    public function test_las_cuotas_vencidas_pasan_a_mora_y_las_pagadas_no(): void
    {
        Carbon::setTestNow('2026-03-01 08:00');
        $debe = $this->crearSocio();
        $pago = $this->crearSocio();
        CicloCuotas::ejecutar();
        $marzo = Periodo::first();

        $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($pago, $marzo)->id]])->assertCreated();

        Carbon::setTestNow('2026-03-28 20:00'); // el día del vencimiento todavía no es mora
        CicloCuotas::ejecutar();
        $this->assertSame('Pendiente', $this->cuotaDe($debe, $marzo)->estado_cobro);

        Carbon::setTestNow('2026-03-29 08:00');
        CicloCuotas::ejecutar();
        $this->assertSame('Mora', $this->cuotaDe($debe, $marzo)->estado_cobro);
        $this->assertSame('Pagado', $this->cuotaDe($pago, $marzo)->estado_cobro);
        $this->assertSame(1, Notificacion::where('id_socio', $debe->id)->where('tipo', 'Mora')->count());

        // Una cuota en mora se puede seguir cobrando
        $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($debe, $marzo)->id]])->assertCreated();
        $this->assertSame('Pagado', $this->cuotaDe($debe, $marzo)->estado_cobro);
    }

    public function test_la_directiva_puede_apagar_la_automatizacion(): void
    {
        foreach (['auto_generar_cuotas' => '0', 'auto_marcar_mora' => '0', 'auto_recordatorio_dias' => '0'] as $clave => $valor) {
            Configuracion::updateOrCreate(['clave' => $clave], ['valor' => $valor]);
        }
        Configuracion::limpiarCache();
        Carbon::setTestNow('2026-05-01 08:00');
        $this->crearSocio();

        CicloCuotas::ejecutar();

        $this->assertSame(0, Periodo::count());
        $this->assertSame(0, CuotaMensual::count());
    }

    public function test_el_boton_generar_cuotas_avisa_los_socios_sin_monto(): void
    {
        $this->crearSocio();
        $this->crearSocio($this->categoriaSinMonto()); // $0
        [$periodo] = CicloCuotas::asegurarPeriodo(6, 2026);

        $this->como($this->secretaria())->postJson("/api/cuotas/{$periodo->id}/generar")
            ->assertOk()->assertJson(['generadas' => 1, 'sin_monto' => 1]);
    }
}
