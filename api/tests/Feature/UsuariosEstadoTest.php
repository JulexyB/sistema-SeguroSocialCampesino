<?php

namespace Tests\Feature;

use Tests\TestCase;

/** Activar y desactivar cuentas desde Usuarios. */
class UsuariosEstadoTest extends TestCase
{
    public function test_la_secretaria_desactiva_y_vuelve_a_activar_la_cuenta_de_un_socio(): void
    {
        $secre = $this->secretaria();
        $cuenta = $this->cuentaDeSocio($this->crearSocio());

        $this->como($secre)->patchJson("/api/usuarios/{$cuenta->id}/estado")->assertOk()->assertJsonPath('estado_activo', false);
        $this->como($secre)->getJson('/api/usuarios')->assertOk()
            ->assertJsonPath('0.estado_activo', false)->assertJsonPath('0.gestionable', true);

        $this->como($secre)->patchJson("/api/usuarios/{$cuenta->id}/estado")->assertOk()->assertJsonPath('estado_activo', true);
        $this->como($secre)->getJson('/api/usuarios')->assertOk()->assertJsonPath('0.estado_activo', true);

        // Y el socio puede volver a ingresar
        $this->como($cuenta->fresh())->getJson('/api/cuotas/mis-cuotas')->assertOk();
    }
}
