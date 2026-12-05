<?php

namespace Tests\Feature;

use Tests\TestCase;

/** Cada rol ve solo lo que le corresponde. */
class PermisosTest extends TestCase
{
    public function test_sin_sesion_no_se_accede_a_nada(): void
    {
        $this->getJson('/api/socios')->assertUnauthorized();
        $this->getJson('/api/cuotas/mis-cuotas')->assertUnauthorized();
    }

    public function test_el_aviso_de_privacidad_es_publico_y_usa_los_datos_de_contacto(): void
    {
        \App\Models\Configuracion::updateOrCreate(['clave' => 'org_correo'], ['valor' => 'ssc@ejemplo.test']);
        \App\Models\Configuracion::limpiarCache();

        $r = $this->getJson('/api/privacidad')->assertOk()->assertJsonStructure(['titulo', 'version', 'introduccion', 'secciones']);
        $this->assertContains('Correo: ssc@ejemplo.test', $r->json('secciones.0.lista'));
        $this->assertGreaterThanOrEqual(8, count($r->json('secciones')));
    }

    public function test_un_socio_solo_ve_sus_propios_datos(): void
    {
        $socio = $this->crearSocio();
        $cuenta = $this->cuentaDeSocio($socio);

        $this->como($cuenta)->getJson('/api/cuotas/mis-cuotas')->assertOk();
        $this->como($cuenta)->getJson('/api/multas/mias')->assertOk();
        $this->como($cuenta)->getJson('/api/usuarios/mi-perfil')->assertOk();

        foreach (['/api/socios', '/api/cuotas', '/api/comprobantes', '/api/reuniones', '/api/usuarios', '/api/reportes/morosos', '/api/balance'] as $ruta) {
            $this->como($cuenta)->getJson($ruta)->assertForbidden();
        }
    }

    public function test_la_secretaria_trabaja_en_el_dia_a_dia(): void
    {
        $secre = $this->secretaria();
        foreach (['/api/socios', '/api/cuotas', '/api/comprobantes', '/api/reuniones', '/api/multas', '/api/usuarios', '/api/reportes/morosos', '/api/reportes/mi-dia', '/api/categorias'] as $ruta) {
            $this->como($secre)->getJson($ruta)->assertOk();
        }
    }

    public function test_la_secretaria_no_entra_a_lo_reservado_para_la_directiva(): void
    {
        $secre = $this->secretaria();
        foreach (['/api/reportes/panel', '/api/balance', '/api/configuracion', '/api/bitacora', '/api/respaldos'] as $ruta) {
            $this->como($secre)->getJson($ruta)->assertForbidden();
        }
        $this->como($secre)->putJson('/api/configuracion', ['org_nombre' => 'Otra'])->assertForbidden();
        $this->como($secre)->putJson('/api/categorias/1', ['nombre_categoria' => 'Comuneros', 'cuota_mensual' => 2, 'multa_inasistencia' => 50])->assertForbidden();
        $this->como($secre)->deleteJson('/api/egresos/1')->assertForbidden();
        $this->como($secre)->postJson('/api/multas/1/anular', ['motivo' => 'Justificado'])->assertForbidden();
    }

    public function test_la_directiva_configura_la_multa_de_cada_categoria(): void
    {
        $directiva = $this->directiva();
        $cat = \App\Models\CategoriaSocio::where('nombre_categoria', 'Comuneros')->firstOrFail();
        $datos = ['nombre_categoria' => 'Comuneros', 'cuota_mensual' => 2];

        $this->como($directiva)->putJson("/api/categorias/{$cat->id}", $datos + ['multa_inasistencia' => 2.5])->assertOk();
        $this->assertSame('2.50', $cat->fresh()->multa_inasistencia);

        $this->como($directiva)->putJson("/api/categorias/{$cat->id}", $datos + ['multa_inasistencia' => -1])->assertStatus(422);
    }

    public function test_solo_quedan_las_tres_categorias_de_la_directiva(): void
    {
        $this->assertSame(
            ['Comuneros' => ['2.00', '0.00'], 'Comuneros y Seguridad Social' => ['5.75', '2.00'], 'Jubilado - Seguro Social Campesino' => ['1.75', '0.00']],
            \App\Models\CategoriaSocio::orderBy('id')->get()
                ->mapWithKeys(fn($c) => [$c->nombre_categoria => [$c->cuota_mensual, $c->multa_inasistencia]])->all()
        );
    }

    public function test_una_cuenta_desactivada_pierde_el_acceso(): void
    {
        $secre = $this->secretaria();
        $secre->update(['estado_activo' => false]);
        $this->como($secre)->getJson('/api/socios')->assertForbidden();
    }
}
