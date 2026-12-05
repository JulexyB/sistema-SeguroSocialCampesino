<?php

namespace Tests\Feature;

use App\Models\Asistencia;
use App\Models\MultaSancion;
use App\Models\Notificacion;
use App\Models\Reunion;
use Tests\TestCase;

/**
 * Reuniones, asistencia, multas por inasistencia y certificado de no adeudar.
 * La multa depende de la categoría: solo "Comuneros y Seguridad Social" paga $2 por falta.
 */
class ReunionesMultasTest extends TestCase
{
    private const CON_MULTA = 'Comuneros y Seguridad Social';

    private function reunion(string $fecha = '2026-01-10', bool $convocar = false): Reunion
    {
        $r = $this->como($this->secretaria())->postJson('/api/reuniones', [
            'titulo' => 'Asamblea general', 'tipo' => 'Asamblea', 'fecha' => $fecha, 'hora' => '17:00', 'convocar' => $convocar,
        ])->assertCreated();
        return Reunion::findOrFail($r->json('reunion.id'));
    }

    public function test_al_cerrar_la_reunion_solo_los_ausentes_con_multa_en_su_categoria_pagan(): void
    {
        $presente = $this->crearSocio(self::CON_MULTA);
        $justificado = $this->crearSocio(self::CON_MULTA);
        $ausente = $this->crearSocio(self::CON_MULTA);
        $sinMarcar = $this->crearSocio(self::CON_MULTA);
        $comunero = $this->crearSocio('Comuneros');                         // falta, pero su categoría no tiene multa
        $jubilado = $this->crearSocio('Jubilado - Seguro Social Campesino'); // tampoco
        $retirado = $this->crearSocio(self::CON_MULTA, ['estado_actividad' => 'Retirado']);
        $reunion = $this->reunion();
        $secre = $this->secretaria();

        $this->como($secre)->putJson("/api/reuniones/{$reunion->id}/asistencia", ['asistencias' => [
            ['id_socio' => $presente->id, 'estado' => 'Presente'],
            ['id_socio' => $justificado->id, 'estado' => 'Justificado', 'observacion' => 'Cita médica'],
            ['id_socio' => $ausente->id, 'estado' => 'Ausente'],
            ['id_socio' => $comunero->id, 'estado' => 'Ausente'],
        ]])->assertOk();

        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar")
            ->assertOk()->assertJsonPath('resultado', ['ausentes' => 4, 'multas' => 2, 'total' => 4]);

        $this->assertEqualsCanonicalizing([$ausente->id, $sinMarcar->id], MultaSancion::pluck('id_socio')->all());
        $this->assertSame('Ausente', Asistencia::where('id_socio', $jubilado->id)->value('estado'));
        $this->assertFalse(Asistencia::where('id_socio', $retirado->id)->exists());
        $this->assertSame('2.00', MultaSancion::first()->monto);
        $this->assertSame(2, Notificacion::where('asunto', 'Multa por inasistencia')->count());
        $this->assertSame('Realizada', $reunion->fresh()->estado);

        // Cerrada: ya no se modifica ni se vuelve a cerrar
        $this->como($secre)->putJson("/api/reuniones/{$reunion->id}/asistencia", ['asistencias' => [['id_socio' => $ausente->id, 'estado' => 'Presente']]])
            ->assertStatus(400);
        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar")->assertStatus(400);
    }

    public function test_la_convocatoria_menciona_la_multa_solo_a_quien_le_corresponde(): void
    {
        $conMulta = $this->crearSocio(self::CON_MULTA);
        $comunero = $this->crearSocio('Comuneros');
        $this->reunion(now()->addDays(5)->toDateString(), true);

        $this->assertStringContainsString('multa de $2.00', Notificacion::where('id_socio', $conMulta->id)->value('mensaje'));
        $this->assertStringNotContainsString('multa', Notificacion::where('id_socio', $comunero->id)->value('mensaje'));
    }

    public function test_sin_categorias_con_multa_se_registra_la_asistencia_sin_cobrar(): void
    {
        $this->crearSocio('Comuneros');
        $reunion = $this->reunion();

        $this->como($this->secretaria())->postJson("/api/reuniones/{$reunion->id}/cerrar")
            ->assertOk()->assertJsonPath('resultado.multas', 0);
        $this->assertSame(0, MultaSancion::count());
        $this->assertSame(1, Asistencia::where('estado', 'Ausente')->count());
    }

    public function test_no_se_cierra_una_reunion_futura(): void
    {
        $this->crearSocio(self::CON_MULTA);
        $reunion = $this->reunion(now()->addDays(5)->toDateString());

        $this->como($this->secretaria())->postJson("/api/reuniones/{$reunion->id}/cerrar")->assertStatus(400);
        $this->assertSame('Programada', $reunion->fresh()->estado);
    }

    public function test_la_directiva_anula_una_multa_justificada_y_el_socio_la_ve(): void
    {
        $socio = $this->crearSocio(self::CON_MULTA);
        $cuenta = $this->cuentaDeSocio($socio);
        $reunion = $this->reunion();
        $this->como($this->secretaria())->postJson("/api/reuniones/{$reunion->id}/cerrar");
        $multa = MultaSancion::firstOrFail();

        $this->como($cuenta)->getJson('/api/multas/mias')->assertOk()->assertJsonCount(1);

        $this->como($this->directiva())->postJson("/api/multas/{$multa->id}/anular", ['motivo' => 'Presentó certificado médico'])->assertOk();
        $this->assertSame('Anulado', $multa->fresh()->estado_cobro);

        // Una multa anulada ya no se puede cobrar
        $this->como($this->secretaria())->postJson('/api/cuotas/pagar-varias', ['multas' => [$multa->id]])->assertStatus(400);
    }

    public function test_la_deuda_del_socio_incluye_sus_multas(): void
    {
        $socio = $this->crearSocio(self::CON_MULTA); // cuota $5.75, multa $2.00
        $this->periodoConCuotas();
        $reunion = $this->reunion();
        $secre = $this->secretaria();
        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar");

        $this->como($secre)->getJson("/api/socios/{$socio->id}/ficha")->assertOk()
            ->assertJsonPath('resumen.deuda_cuotas', fn($v) => (float) $v === 5.75)
            ->assertJsonPath('resumen.deuda_multas', fn($v) => (float) $v === 2.0)
            ->assertJsonPath('resumen.deuda', fn($v) => (float) $v === 7.75);
    }

    public function test_certificado_de_no_adeudar_solo_sin_deudas(): void
    {
        $socio = $this->crearSocio(self::CON_MULTA);
        $cuenta = $this->cuentaDeSocio($socio);
        $periodo = $this->periodoConCuotas();
        $reunion = $this->reunion();
        $secre = $this->secretaria();
        $this->como($secre)->postJson("/api/reuniones/{$reunion->id}/cerrar");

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
