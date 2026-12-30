<?php

namespace Tests\Feature;

use App\Models\CategoriaSocio;
use App\Models\ComprobanteIngreso;
use App\Models\Socio;
use Tests\TestCase;

/** Nº de socio (único y para siempre), Nº de afiliación y comprobante de pago con el formato de la organización. */
class NumeroSocioYComprobanteTest extends TestCase
{
    private function registrar(array $extra = [])
    {
        static $n = 0;
        $n++;
        return $this->como($this->secretaria())->postJson('/api/socios', $extra + [
            'cedula' => sprintf('17%08d', $n), 'nombres_completos' => "Socio {$n}", 'fecha_ingreso' => '2026-01-01',
            'id_categoria_actual' => CategoriaSocio::where('nombre_categoria', 'Comuneros')->value('id'),
        ]);
    }

    public function test_el_numero_se_asigna_solo_y_nunca_se_reutiliza(): void
    {
        $this->registrar(['numero_socio' => 291])->assertCreated()->assertJsonPath('numero_socio', 291);
        $this->registrar()->assertCreated()->assertJsonPath('numero_socio', 292); // siguiente libre

        // El socio 292 se retira (o fallece): su número sigue siendo suyo
        Socio::where('numero_socio', 292)->update(['estado_actividad' => 'Retirado']);
        $this->registrar()->assertCreated()->assertJsonPath('numero_socio', 293);
        $this->registrar(['numero_socio' => 292])->assertStatus(422)->assertJsonPath('errors.numero_socio.0', fn($m) => str_contains($m, 'no se reutilizan'));

        $this->como($this->secretaria())->getJson('/api/socios/siguiente-numero')->assertOk()->assertJsonPath('numero_socio', 294);
    }

    public function test_un_socio_fallecido_conserva_su_numero_y_pierde_el_acceso(): void
    {
        $socio = $this->crearSocio('Comuneros', ['numero_socio' => 40]);
        $cuenta = $this->cuentaDeSocio($socio);
        $secre = $this->secretaria();

        $this->como($secre)->putJson("/api/socios/{$socio->id}", ['estado_actividad' => 'Fallecido', 'fecha_fallecimiento' => now()->addDay()->toDateString()])
            ->assertStatus(422); // no puede ser una fecha futura
        $this->como($secre)->putJson("/api/socios/{$socio->id}", ['estado_actividad' => 'Fallecido', 'fecha_fallecimiento' => '2026-11-30'])->assertOk();

        $socio->refresh();
        $this->assertSame(['Fallecido', '2026-11-30'], [$socio->estado_actividad, $socio->fecha_fallecimiento->toDateString()]);
        $this->assertFalse($cuenta->fresh()->estado_activo);
        $this->como($this->directiva())->patchJson("/api/usuarios/{$cuenta->id}/estado")->assertStatus(400);

        // Ya no se le generan cuotas y su número no pasa a nadie
        $periodo = $this->periodoConCuotas(12, 2026);
        $this->assertFalse(\App\Models\CuotaMensual::where('id_socio', $socio->id)->where('id_periodo', $periodo->id)->exists());
        $this->registrar(['numero_socio' => 40])->assertStatus(422);

        // Si fue un error se corrige, y la fecha se borra
        $this->como($secre)->putJson("/api/socios/{$socio->id}", ['estado_actividad' => 'Activo'])->assertOk();
        $this->assertNull($socio->fresh()->fecha_fallecimiento);
    }

    public function test_el_numero_de_afiliacion_es_unico_y_solo_numeros(): void
    {
        $id = $this->registrar(['numero_afiliacion' => '1600682'])->assertCreated()->json('id_socio');
        $this->registrar(['numero_afiliacion' => '1600682'])->assertStatus(422);
        $this->registrar(['numero_afiliacion' => '16-00'])->assertStatus(422);

        // Se corrige en la ficha y queda en la bitácora
        $secre = $this->secretaria();
        $this->como($secre)->putJson("/api/socios/{$id}", ['numero_afiliacion' => '1600683', 'numero_socio' => 500])->assertOk();
        $this->assertSame(['1600683', 500], [Socio::find($id)->numero_afiliacion, Socio::find($id)->numero_socio]);
    }

    public function test_el_comprobante_usa_el_formato_segun_la_categoria(): void
    {
        $comunero = $this->crearSocio('Comuneros y Seguridad Social', ['numero_socio' => 291, 'numero_afiliacion' => '1600682']);
        $jubilado = $this->crearSocio('Jubilado - Seguro Social Campesino', ['numero_socio' => 15]);
        $periodo = $this->periodoConCuotas(2, 2026);
        $secre = $this->secretaria();

        $html = function (Socio $s) use ($secre, $periodo) {
            $id = $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($s, $periodo)->id]])->json('id_comprobante');
            $this->como($secre)->get("/api/comprobantes/{$id}/pdf")->assertOk()->assertHeader('Content-Type', 'application/pdf');
            $comp = ComprobanteIngreso::with(['socio.categoria', 'detalles.cuota.periodo'])->findOrFail($id);
            return view('pdf.comprobante', compact('comp'))->render();
        };

        $h = $html($comunero);
        $this->assertStringContainsString('INSTITUTO ECUATORIANO DE SEGURIDAD SOCIAL', $h);
        $this->assertStringContainsString('Afiliación Nº', $h);
        $this->assertStringContainsString('1600682', $h);
        $this->assertStringContainsString('>291<', $h);
        $this->assertStringContainsString('FEB 2026', $h);
        $this->assertStringContainsString('5,75', $h);

        $h = $html($jubilado);
        $this->assertStringContainsString('FONDO MORTUORIO PARA JUBILADOS', $h);
        $this->assertStringNotContainsString('Afiliación Nº', $h);
        $this->assertStringContainsString('1,75', $h);
    }

    public function test_el_comprobante_se_imprime_a_tamano_real_en_hoja_a4(): void
    {
        $socio = $this->crearSocio('Comuneros y Seguridad Social', ['numero_socio' => 291]);
        $periodo = $this->periodoConCuotas(2, 2026);
        $secre = $this->secretaria();
        $id = $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($socio, $periodo)->id]])->json('id_comprobante');

        $medida = function (string $pdf): array {
            preg_match('#/MediaBox\s*\[\s*0(?:\.0+)?\s+0(?:\.0+)?\s+([\d.]+)\s+([\d.]+)#', $pdf, $m);
            return [(int) round($m[1] * 25.4 / 72), (int) round($m[2] * 25.4 / 72)]; // en milímetros
        };

        // Web (para imprimir): hoja A4 con el comprobante de 14,8 × 10,5 cm y la línea de corte
        $a4 = $this->como($secre)->get("/api/comprobantes/{$id}/pdf?hoja=a4")->assertOk()->getContent();
        $this->assertSame([210, 297], $medida($a4));
        $comp = ComprobanteIngreso::with(['socio.categoria', 'detalles.cuota.periodo'])->findOrFail($id);
        $html = view('pdf.comprobante', ['comp' => $comp, 'hojaA4' => true])->render();
        $this->assertStringContainsString('class="recorte"', $html);
        $this->assertStringContainsString('Recorte por la línea punteada', $html);

        // Celular (sin parámetro): la página mide lo mismo que el comprobante
        $a6 = $this->como($secre)->get("/api/comprobantes/{$id}/pdf")->assertOk()->getContent();
        $this->assertSame([148, 105], $medida($a6));
    }
}
