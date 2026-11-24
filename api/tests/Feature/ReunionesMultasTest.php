<?php

namespace Tests\Feature;

use App\Models\Asistencia;
use App\Models\MultaSancion;
use App\Models\Notificacion;
use App\Models\Reunion;
use Tests\TestCase;

/** Reuniones, asistencia, multas por inasistencia y certificado de no adeudar. */
class ReunionesMultasTest extends TestCase
{
    private function reunion(string $fecha = '2026-01-10'): Reunion
    {
        $r = $this->como($this->secretaria())->postJson('/api/reuniones', [
            'titulo' => 'Asamblea general', 'tipo' => 'Asamblea', 'fecha' => $fecha, 'hora' => '17:00',
        ])->assertCreated();
        return Reunion::findOrFail($r->json('reunion.id') ?? $r->json('id') ?? Reunion::latest('id')->value('id'));
    }

    public function test_al_cerrar_la_reunion_solo_los_ausentes_reciben_multa(): void
    {
        $presente = $this->crearSocio();
        $justificado = $this->crearSocio();
        $ausente = $this->crearSocio();
        $sinMarcar = $this->crearSocio();
        $retirado = $this->crearSocio('Comuneros', ['estado_actividad' => 'Retirado']);
        $reunion = $this->reunion();
        $secre = $this->secretaria();

        $this->como($secre)->putJson("/api/reuniones/{$reunion->id}/asistencia", ['asistencias' => [
            ['id_socio' => $presente->id, 'estado' => 'Presente'],
            ['id_socio' => $justificado->id, 'estado' => 'Justificado', 'observacion' => 'Cita médica'],
            ['id_socio' => $ausente->id, 'estado' => 'Ausente'],
        ]])->assertOk();

        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar", ['monto_multa' => 3])
            ->assertOk()->assertJsonPath('resultado', ['ausentes' => 2, 'multas' => 2, 'total' => 6]);

        $this->assertEqualsCanonicalizing([$ausente->id, $sinMarcar->id], MultaSancion::pluck('id_socio')->all());
        $this->assertSame('Ausente', Asistencia::where('id_socio', $sinMarcar->id)->value('estado'));
        $this->assertFalse(Asistencia::where('id_socio', $retirado->id)->exists());
        $this->assertSame('3.00', MultaSancion::first()->monto);
        $this->assertSame(2, Notificacion::where('asunto', 'Multa por inasistencia')->count());
        $this->assertSame('Realizada', $reunion->fresh()->estado);

        // Cerrada: ya no se modifica ni se vuelve a cerrar
        $this->como($secre)->putJson("/api/reuniones/{$reunion->id}/asistencia", ['asistencias' => [['id_socio' => $ausente->id, 'estado' => 'Presente']]])
            ->assertStatus(400);
        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar", ['monto_multa' => 3])->assertStatus(400);
    }

    public function test_con_multa_en_cero_se_registra_la_asistencia_sin_cobrar(): void
    {
        $this->crearSocio();
        $reunion = $this->reunion();

        $this->como($this->secretaria())->postJson("/api/reuniones/{$reunion->id}/cerrar", ['monto_multa' => 0])
            ->assertOk()->assertJsonPath('resultado.multas', 0);
        $this->assertSame(0, MultaSancion::count());
        $this->assertSame(1, Asistencia::where('estado', 'Ausente')->count());
    }

    public function test_no_se_cierra_una_reunion_futura(): void
    {
        $this->crearSocio();
        $reunion = $this->reunion(now()->addDays(5)->toDateString());

        $this->como($this->secretaria())->postJson("/api/reuniones/{$reunion->id}/cerrar", ['monto_multa' => 2])->assertStatus(400);
        $this->assertSame('Programada', $reunion->fresh()->estado);
    }

    public function test_la_directiva_anula_una_multa_justificada_y_el_socio_la_ve(): void
    {
        $socio = $this->crearSocio();
        $cuenta = $this->cuentaDeSocio($socio);
        $reunion = $this->reunion();
        $this->como($this->secretaria())->postJson("/api/reuniones/{$reunion->id}/cerrar", ['monto_multa' => 5]);
        $multa = MultaSancion::firstOrFail();

        $this->como($cuenta)->getJson('/api/multas/mias')->assertOk()->assertJsonCount(1);

        $this->como($this->directiva())->postJson("/api/multas/{$multa->id}/anular", ['motivo' => 'Presentó certificado médico'])->assertOk();
        $this->assertSame('Anulado', $multa->fresh()->estado_cobro);

        // Una multa anulada ya no se puede cobrar
        $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', ['multas' => [$multa->id]])->assertStatus(400);
    }

    public function test_la_deuda_del_socio_incluye_sus_multas(): void
    {
        $socio = $this->crearSocio(); // $2.00
        $this->periodoConCuotas();
        $reunion = $this->reunion();
        $secre = $this->secretaria();
        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar", ['monto_multa' => 1.5]);

        $this->como($secre)->getJson("/api/socios/{$socio->id}/ficha")->assertOk()
            ->assertJsonPath('resumen.deuda_cuotas', fn($v) => (float) $v === 2.0)
            ->assertJsonPath('resumen.deuda_multas', fn($v) => (float) $v === 1.5)
            ->assertJsonPath('resumen.deuda', fn($v) => (float) $v === 3.5);
    }

    public function test_certificado_de_no_adeudar_solo_sin_deudas(): void
    {
        $socio = $this->crearSocio();
        $cuenta = $this->cuentaDeSocio($socio);
        $periodo = $this->periodoConCuotas();
        $reunion = $this->reunion();
        $secre = $this->secretaria();
        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar", ['monto_multa' => 2]);

        $this->como($secre)->get("/api/socios/{$socio->id}/certificado")->assertStatus(422);
        $this->como($cuenta)->get('/api/usuarios/mi-certificado')->assertStatus(422);

        // Paga la cuota pero aún debe la multa
        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($socio, $periodo)->id]]);
        $this->como($secre)->get("/api/socios/{$socio->id}/certificado")->assertStatus(422);

        $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['multas' => [MultaSancion::first()->id]]);
        $r = $this->como($cuenta)->get('/api/usuarios/mi-certificado')->assertOk();
        $this->assertStringStartsWith('%PDF', $r->getContent());
    }
}
