<?php

namespace Tests\Feature;

use App\Models\CategoriaSocio;
use App\Models\CuotaMensual;
use App\Models\Socio;
use App\Support\CicloCuotas;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

/** Importación del padrón físico ("Cuadro de control de aportes"): activos + jubilados, sin cédula. */
class ImportarPadronTest extends TestCase
{
    private function padron(): UploadedFile
    {
        $titulos = fn($codigo) => ['N°', 'APELLIDOS Y NOMBRES', $codigo, 'E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D', 'OBSERVACIÓN'];
        $fila = fn($n, $nombre, $codigo = '', $obs = '') => [$n, $nombre, $codigo, '', '', '', '', '', '', '', '', '', '', '', '', $obs];

        return $this->excelHojas([
            'Socios activos 2027' => [
                ['CUADRO DE CONTROL DE APORTES – SOCIOS ACTIVOS 2027'], [], [],
                $titulos('N° DE ENCUESTA'),
                $fila(1, 'AGUAYO CEDEÑO EDUARDO ENRIQUE', 794404, 'J.P. 25/05/2023'),
                $fila(2, 'ALAVA CEDEÑO OSCAR LEONEL', 1454783),
                $fila(3, 'MACIAS GILCES CARLOS GEOVANNY', 802127, 'E 27/08/2019'),
                $fila(4, 'PICO MACIAS TEOBALDO SANTIAGO', 868029, 'FALLECIDO'),
                $fila(4, 'ZAMBRANO CEDEÑO MANUEL HUMBERTO', 866747),   // N° repetido (error del padrón)
                $fila(5, 'MERA MERO JOSE PLUTARCO', 1454783),          // encuesta repetida
                [6], [7],                                              // filas en blanco reservadas
            ],
            'Jubilados 2027' => [
                ['CUADRO DE CONTROL DE PAGOS DE APORTES – JUBILADOS 2027'], [], [],
                $titulos('N° DE CARPETA'),
                $fila(1, 'AGUAYO CEDEÑO EDUARDO ENRIQUE', 16),          // pasó de activos a jubilados
                $fila(2, 'BRIONES BRIONES SIMON BOLIVAR', 3, 'RETIRADO'),
            ],
        ], 'Control de aportes 2027.xlsx');
    }

    private function enviar(array $extra = [])
    {
        return $this->como($this->secretaria())->post('/api/socios/importar', ['archivo' => $this->padron()] + $extra, ['Accept' => 'application/json']);
    }

    public function test_reconoce_el_padron_y_lo_importa_tal_cual(): void
    {
        // Ya registrado (con otra escritura): solo se completan sus números
        $carlos = $this->crearSocio('Comuneros', ['nombres_completos' => 'Macías Gilses Carlos Geovanny']);

        $r = $this->enviar()->assertOk()->assertJsonPath('formato', 'padron');
        $r->assertJsonPath('resumen.nuevos', 6)->assertJsonPath('resumen.existentes', 1)
            ->assertJsonPath('resumen.unidos', 1)->assertJsonPath('resumen.por_confirmar', 4)->assertJsonPath('resumen.jubilados', 2);
        $this->assertSame(1, Socio::count()); // solo revisó

        $this->enviar(['confirmar' => 1])->assertCreated()->assertJsonPath('importados', 6)->assertJsonPath('completados', 1);

        // Activo que pasó a jubilado: una sola persona con los dos números
        $eduardo = Socio::where('nombres_completos', 'AGUAYO CEDEÑO EDUARDO ENRIQUE')->sole();
        $this->assertSame([1, '794404', 1, '16'], [$eduardo->numero_socio, $eduardo->numero_afiliacion, $eduardo->numero_jubilado, $eduardo->numero_carpeta]);
        $this->assertSame('Jubilado - Seguro Social Campesino', $eduardo->categoria->nombre_categoria);
        $this->assertFalse($eduardo->categoria_por_confirmar);
        $this->assertNull($eduardo->cedula);

        // Activo sin más datos: categoría por confirmar
        $oscar = Socio::where('numero_socio', 2)->sole();
        $this->assertTrue($oscar->categoria_por_confirmar);

        // Observación tal cual y estados claros
        $this->assertSame('Fallecido', Socio::where('numero_socio', 4)->value('estado_actividad'));
        $this->assertSame('Retirado', Socio::where('numero_jubilado', 2)->value('estado_actividad'));
        $this->assertNull(Socio::where('nombres_completos', 'ZAMBRANO CEDEÑO MANUEL HUMBERTO')->value('numero_socio')); // N° repetido
        $this->assertNull(Socio::where('nombres_completos', 'MERA MERO JOSE PLUTARCO')->value('numero_afiliacion'));    // encuesta repetida

        $carlos->refresh();
        $this->assertSame([3, '802127', 'E 27/08/2019'], [$carlos->numero_socio, $carlos->numero_afiliacion, $carlos->observacion]);
        $this->assertSame('Macías Gilses Carlos Geovanny', $carlos->nombres_completos); // no se reemplaza lo registrado

        // Subirlo otra vez no duplica a nadie
        $this->enviar()->assertOk()->assertJsonPath('resumen.nuevos', 0)->assertJsonPath('resumen.existentes', 7);
    }

    public function test_sin_categoria_confirmada_no_se_generan_cuotas(): void
    {
        $this->enviar(['confirmar' => 1])->assertCreated();
        $oscar = Socio::where('numero_socio', 2)->sole();

        $periodo = $this->periodoConCuotas(3, 2027);
        $this->assertFalse(CuotaMensual::where('id_socio', $oscar->id)->exists());
        $this->assertTrue(CuotaMensual::where('id_socio', Socio::where('numero_socio', 1)->value('id'))->exists()); // jubilado sí

        // Se confirma: desde ahí se le genera su cuota
        $cys = CategoriaSocio::where('nombre_categoria', 'Comuneros y Seguridad Social')->value('id');
        $this->como($this->secretaria())->patchJson("/api/socios/{$oscar->id}/confirmar-categoria", ['id_categoria' => $cys])->assertOk();
        $this->assertFalse($oscar->fresh()->categoria_por_confirmar);
        $this->assertSame($cys, \App\Models\HistorialCategoria::where('id_socio', $oscar->id)->sole()->id_categoria);

        CicloCuotas::generarCuotas($periodo);
        $this->assertSame('5.75', CuotaMensual::where('id_socio', $oscar->id)->sole()->monto_generado);
    }

    public function test_un_socio_sin_cedula_tiene_ficha_y_recibo(): void
    {
        $this->enviar(['confirmar' => 1])->assertCreated();
        $eduardo = Socio::where('numero_jubilado', 1)->sole();
        $secre = $this->secretaria();

        $this->como($secre)->getJson("/api/socios/{$eduardo->id}/ficha")->assertOk()->assertJsonPath('socio.cedula', null);
        $periodo = $this->periodoConCuotas(4, 2027);
        $id = $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($eduardo, $periodo)->id]])->json('id_comprobante');
        $this->como($secre)->get("/api/comprobantes/{$id}/pdf")->assertOk();

        // Se le puede registrar la cédula después en la ficha
        $this->como($secre)->putJson("/api/socios/{$eduardo->id}", ['cedula' => '1300000001'])->assertOk();
    }
}
