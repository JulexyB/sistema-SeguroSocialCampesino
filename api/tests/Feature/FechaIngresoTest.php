<?php

namespace Tests\Feature;

use App\Models\CategoriaSocio;
use App\Models\Socio;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

/** La fecha de ingreso queda en blanco hasta que la secretaria la complete con cada socio. */
class FechaIngresoTest extends TestCase
{
    public function test_se_registra_sin_fecha_de_ingreso_y_se_completa_despues(): void
    {
        $secre = $this->secretaria();
        $id = $this->como($secre)->postJson('/api/socios', [
            'cedula' => '1300000001', 'nombres_completos' => 'Ana Pin',
            'id_categoria_actual' => CategoriaSocio::value('id'),
        ])->assertCreated()->json('id_socio');
        $this->assertNull(Socio::find($id)->fecha_ingreso);

        $this->como($secre)->putJson("/api/socios/{$id}", ['fecha_ingreso' => now()->addDay()->toDateString()])->assertStatus(422);
        $this->como($secre)->putJson("/api/socios/{$id}", ['fecha_ingreso' => '2015-03-10'])->assertOk();
        $this->assertSame('2015-03-10', Socio::find($id)->fecha_ingreso->toDateString());
    }

    public function test_importar_sin_esa_columna_la_deja_en_blanco_y_un_archivo_con_ella_la_completa(): void
    {
        $comuneros = CategoriaSocio::where('nombre_categoria', 'Comuneros')->value('id');
        $enviar = fn(string $csv, array $extra = []) => $this->como($this->secretaria())->post('/api/socios/importar',
            ['archivo' => UploadedFile::fake()->createWithContent('s.csv', $csv), 'id_categoria_defecto' => $comuneros] + $extra,
            ['Accept' => 'application/json']);

        $enviar("Cedula,Nombre\n1300000005,Ana Pin\n", ['confirmar' => 1])->assertCreated();
        $this->assertNull(Socio::sole()->fecha_ingreso);

        // Una fecha "por defecto" no se impone a los ya registrados; la del archivo sí completa la que falta
        $enviar("Cedula,Nombre\n1300000005,Ana Pin\n", ['fecha_ingreso_defecto' => '2020-01-01', 'confirmar' => 1, 'completar' => 1]);
        $this->assertNull(Socio::sole()->fresh()->fecha_ingreso);
        $enviar("Cedula,Nombre,Fecha de ingreso\n1300000005,Ana Pin,10/03/2015\n", ['confirmar' => 1, 'completar' => 1])->assertOk();
        $this->assertSame('2015-03-10', Socio::sole()->fresh()->fecha_ingreso->toDateString());
    }
}
