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
        $this->como($secre)->putJson('/api/configuracion', ['multa_inasistencia' => 50])->assertForbidden();
        $this->como($secre)->deleteJson('/api/egresos/1')->assertForbidden();
        $this->como($secre)->postJson('/api/multas/1/anular', ['motivo' => 'Justificado'])->assertForbidden();
    }

    public function test_la_directiva_configura_el_valor_de_la_multa(): void
    {
        $directiva = $this->directiva();
        $this->como($directiva)->putJson('/api/configuracion', ['multa_inasistencia' => 2.5])->assertOk();
        $this->assertSame('2.5', \App\Models\Configuracion::valor('multa_inasistencia'));

        $this->como($directiva)->putJson('/api/configuracion', ['multa_inasistencia' => -1])->assertStatus(422);
    }

    public function test_una_cuenta_desactivada_pierde_el_acceso(): void
    {
        $secre = $this->secretaria();
        $secre->update(['estado_activo' => false]);
        $this->como($secre)->getJson('/api/socios')->assertForbidden();
    }
}
