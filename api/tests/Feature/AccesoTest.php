<?php

namespace Tests\Feature;

use App\Models\Bitacora;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/** Inicio de sesión, límite de intentos y contraseñas temporales. */
class AccesoTest extends TestCase
{
    public function test_inicio_de_sesion_correcto_e_incorrecto(): void
    {
        $u = $this->secretaria();

        $this->postJson('/api/auth/login', ['correo' => $u->correo, 'password' => 'Clave1234'])
            ->assertOk()->assertJsonStructure(['token', 'usuario' => ['rol']])
            ->assertJsonPath('usuario.rol', 'Secretaria');

        $this->postJson('/api/auth/login', ['correo' => $u->correo, 'password' => 'otra'])->assertUnauthorized();
        $this->assertTrue(Bitacora::where('accion', 'Intento fallido')->exists());
    }

    public function test_despues_de_5_intentos_fallidos_se_bloquea_un_minuto(): void
    {
        $u = $this->secretaria();
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', ['correo' => $u->correo, 'password' => 'mala'])->assertUnauthorized();
        }
        // Bloqueado, incluso con la contraseña correcta
        $this->postJson('/api/auth/login', ['correo' => $u->correo, 'password' => 'Clave1234'])
            ->assertStatus(429)->assertJsonPath('mensaje', fn($m) => str_contains($m, 'Espera un minuto'));

        // Otra cuenta desde la misma conexión todavía puede entrar
        $otra = $this->directiva();
        $this->postJson('/api/auth/login', ['correo' => $otra->correo, 'password' => 'Clave1234'])->assertOk();

        // Pasado el minuto, vuelve a funcionar
        $this->travel(61)->seconds();
        $this->postJson('/api/auth/login', ['correo' => $u->correo, 'password' => 'Clave1234'])->assertOk();
    }

    public function test_la_secretaria_restablece_una_clave_y_se_obliga_a_cambiarla(): void
    {
        $secre = $this->secretaria();
        $directiva = $this->directiva();

        $r = $this->como($secre)->postJson("/api/usuarios/{$directiva->id}/restablecer")->assertOk();
        $temporal = $r->json('temporal');
        $this->assertMatchesRegularExpression('/^[A-HJ-NP-Z]{4}-\d{4}$/', $temporal);
        $this->assertTrue(Bitacora::where('accion', 'Contraseña restablecida')->exists());

        // La clave anterior ya no sirve; la temporal sí
        $this->postJson('/api/auth/login', ['correo' => $directiva->correo, 'password' => 'Clave1234'])->assertUnauthorized();
        $this->postJson('/api/auth/login', ['correo' => $directiva->correo, 'password' => $temporal])->assertOk();

        // Con la clave temporal no puede usar el sistema hasta cambiarla
        $directiva->refresh();
        $this->como($directiva)->getJson('/api/reportes/panel')
            ->assertForbidden()->assertJsonPath('codigo', 'CAMBIAR_PASSWORD');
        $this->como($directiva)->getJson('/api/auth/me')->assertOk();

        $this->como($directiva)->patchJson('/api/usuarios/mi-password', ['password_actual' => $temporal, 'nueva_password' => 'corta1'])
            ->assertStatus(422);
        $this->como($directiva)->patchJson('/api/usuarios/mi-password', ['password_actual' => $temporal, 'nueva_password' => 'NuevaClave2026'])
            ->assertOk();

        $directiva->refresh();
        $this->assertFalse($directiva->debe_cambiar_password);
        $this->assertTrue(Hash::check('NuevaClave2026', $directiva->password_hash));
        $this->como($directiva)->getJson('/api/reportes/panel')->assertOk();
    }

    public function test_nadie_restablece_su_propia_clave_ni_un_socio_la_de_otros(): void
    {
        $secre = $this->secretaria();
        $this->como($secre)->postJson("/api/usuarios/{$secre->id}/restablecer")->assertStatus(400);

        $cuenta = $this->cuentaDeSocio($this->crearSocio());
        $this->como($cuenta)->postJson("/api/usuarios/{$secre->id}/restablecer")->assertForbidden();
    }

    public function test_clave_actual_incorrecta_responde_422_para_no_cerrar_la_sesion_en_la_app(): void
    {
        $cuenta = $this->cuentaDeSocio($this->crearSocio());
        $this->como($cuenta)->patchJson('/api/usuarios/mi-password', ['password_actual' => 'equivocada', 'nueva_password' => 'NuevaClave2026'])
            ->assertStatus(422);
    }
}
