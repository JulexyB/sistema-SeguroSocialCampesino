<?php

namespace Tests\Feature;

use App\Models\CategoriaSocio;
use App\Models\CuotaMensual;
use App\Models\HistorialCategoria;
use App\Models\Socio;
use App\Support\CicloCuotas;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

/**
 * Importación del padrón físico ("Cuadro de control de aportes"), sin cédula.
 * Según la Directiva: la hoja de activos es de quienes pagan $5,75 (Comuneros y Seguridad Social);
 * la otra hoja mezcla a quienes pagan $2 y $1,75. Letras: J/J.P. jubilado, E egresado, R.I./RETIRADO, F/FALLECIDO.
 */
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
                $fila(6, 'PEREZ PEREZ JUAN', 900001, 'E 2016/12/20'),   // egresado: lo sacaron
                $fila(7, 'LOPEZ LOPEZ ANA', 900002, 'J.P.'),            // jubilado que no está en la otra hoja
                [8], [9],                                              // filas en blanco reservadas
            ],
            'Jubilados 2027' => [
                ['CUADRO DE CONTROL DE PAGOS DE APORTES – JUBILADOS 2027'], [], [],
                $titulos('N° DE CARPETA'),
                $fila(1, 'AGUAYO CEDEÑO EDUARDO ENRIQUE', 16),          // pasó de activos a esta hoja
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
        $r->assertJsonPath('resumen.nuevos', 8)->assertJsonPath('resumen.existentes', 1)
            ->assertJsonPath('resumen.unidos', 1)->assertJsonPath('resumen.por_confirmar', 3)->assertJsonPath('resumen.jubilados', 2)
            ->assertJsonPath('resumen.cuota_575', 3);
        $this->assertSame(1, Socio::count()); // solo revisó

        $this->enviar(['confirmar' => 1])->assertCreated()->assertJsonPath('importados', 8)->assertJsonPath('completados', 1);
        $cys = CategoriaSocio::where('nombre_categoria', 'Comuneros y Seguridad Social')->value('id');

        // Hoja de activos: pagan $5,75
        $oscar = Socio::where('numero_socio', 2)->sole();
        $this->assertSame($cys, $oscar->id_categoria_actual);
        $this->assertFalse($oscar->categoria_por_confirmar);
        $this->assertNull($oscar->cedula);

        // Pasó a la otra hoja: una sola persona con los dos números, categoría por confirmar ($2 o $1,75)
        $eduardo = Socio::where('nombres_completos', 'AGUAYO CEDEÑO EDUARDO ENRIQUE')->sole();
        $this->assertSame([1, '794404', 1, '16'], [$eduardo->numero_socio, $eduardo->numero_afiliacion, $eduardo->numero_jubilado, $eduardo->numero_carpeta]);
        $this->assertTrue($eduardo->categoria_por_confirmar);
        $this->assertTrue(Socio::where('numero_socio', 7)->value('categoria_por_confirmar')); // J.P. sin estar en la otra hoja

        // Letras de la observación
        $this->assertSame('Fallecido', Socio::where('numero_socio', 4)->value('estado_actividad'));
        $this->assertSame('Retirado', Socio::where('numero_socio', 6)->value('estado_actividad'));   // E: lo sacaron
        $this->assertSame('E 2016/12/20', Socio::where('numero_socio', 6)->value('observacion'));     // queda escrito tal cual
        $this->assertSame('Retirado', Socio::where('numero_jubilado', 2)->value('estado_actividad'));
        $this->assertSame('Activo', $eduardo->estado_actividad);
        $this->assertNull(Socio::where('nombres_completos', 'ZAMBRANO CEDEÑO MANUEL HUMBERTO')->value('numero_socio')); // N° repetido
        $this->assertNull(Socio::where('nombres_completos', 'MERA MERO JOSE PLUTARCO')->value('numero_afiliacion'));    // encuesta repetida

        $carlos->refresh();
        $this->assertSame([3, '802127', 'E 27/08/2019'], [$carlos->numero_socio, $carlos->numero_afiliacion, $carlos->observacion]);
        $this->assertSame('Macías Gilses Carlos Geovanny', $carlos->nombres_completos); // no se reemplaza lo registrado

        // Subirlo otra vez no duplica a nadie
        $this->enviar()->assertOk()->assertJsonPath('resumen.nuevos', 0)->assertJsonPath('resumen.existentes', 9);
    }

    public function test_cuotas_de_5_75_para_activos_y_nada_hasta_confirmar_a_los_demas(): void
    {
        $this->enviar(['confirmar' => 1])->assertCreated();
        $oscar = Socio::where('numero_socio', 2)->sole();
        $eduardo = Socio::where('numero_jubilado', 1)->sole();

        $periodo = $this->periodoConCuotas(3, 2027);
        $this->assertSame('5.75', CuotaMensual::where('id_socio', $oscar->id)->sole()->monto_generado);
        $this->assertFalse(CuotaMensual::where('id_socio', $eduardo->id)->exists());
        $this->assertFalse(CuotaMensual::where('id_socio', Socio::where('numero_socio', 6)->value('id'))->exists()); // egresado

        // Se confirma como jubilado: desde ahí se le genera su cuota de $1,75
        $jub = CategoriaSocio::where('nombre_categoria', 'Jubilado - Seguro Social Campesino')->value('id');
        $this->como($this->secretaria())->patchJson("/api/socios/{$eduardo->id}/confirmar-categoria", ['id_categoria' => $jub])->assertOk();
        $this->assertFalse($eduardo->fresh()->categoria_por_confirmar);
        $this->assertSame($jub, HistorialCategoria::where('id_socio', $eduardo->id)->sole()->id_categoria);

        CicloCuotas::generarCuotas($periodo);
        $this->assertSame('1.75', CuotaMensual::where('id_socio', $eduardo->id)->sole()->monto_generado);
    }

    public function test_el_valor_que_paga_segun_el_cuaderno_define_la_categoria(): void
    {
        $tit = ['N°', 'APELLIDOS Y NOMBRES', 'N° DE CARPETA', 'E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D', 'OBSERVACIÓN', 'VALOR QUE PAGA', 'NOTA DEL CUADERNO 2026'];
        $f = fn($n, $nombre, $valor = '', $obs = '', $nota = '') => [$n, $nombre, '', '', '', '', '', '', '', '', '', '', '', '', '', $obs, $valor, $nota];
        $archivo = $this->excelHojas([
            'Jubilados 2027' => [
                ['CUADRO DE CONTROL DE PAGOS DE APORTES – JUBILADOS 2027'], [], [], $tit,
                $f(1, 'ALCIVAR CAMPOS EFREN EUDORO'),                                   // vacío: por confirmar
                $f(2, 'ALCIVAR FERNANDEZ AZUCENA GUADALUPE', '1,75'),
                $f(5, 'FERNANDEZ ZAMBRANO CARLOS ANTONIO', '2,00'),
                $f(19, 'MACIAS ESPINOZA IRTRUDIS', '', '', 'FALLECIDA (anotado en el cuaderno)'),
                $f(81, 'MACIAS MACIAS RAMONA', '2', 'FALLECIDA', 'Pagó solo en enero'),
                $f(90, 'PEREZ PEREZ ANA', 'dos'),                                       // no se entiende
            ],
        ], 'Control de aportes con valores.xlsx');

        $secre = $this->secretaria();
        $r = $this->como($secre)->post('/api/socios/importar', ['archivo' => $archivo], ['Accept' => 'application/json'])->assertOk();
        $r->assertJsonPath('resumen.nuevos', 6)->assertJsonPath('resumen.por_confirmar', 3)
            ->assertJsonPath('resumen.por_categoria.Comuneros', 2)
            ->assertJsonPath('resumen.por_categoria.Jubilado - Seguro Social Campesino', 1);

        $archivo = $this->excelHojas([
            'Jubilados 2027' => [
                ['CUADRO DE CONTROL DE PAGOS DE APORTES – JUBILADOS 2027'], [], [], $tit,
                $f(1, 'ALCIVAR CAMPOS EFREN EUDORO'),
                $f(2, 'ALCIVAR FERNANDEZ AZUCENA GUADALUPE', '1,75'),
                $f(5, 'FERNANDEZ ZAMBRANO CARLOS ANTONIO', '2,00'),
                $f(19, 'MACIAS ESPINOZA IRTRUDIS', '', '', 'FALLECIDA (anotado en el cuaderno)'),
                $f(81, 'MACIAS MACIAS RAMONA', '2', 'FALLECIDA', 'Pagó solo en enero'),
                $f(90, 'PEREZ PEREZ ANA', 'dos'),
            ],
        ], 'Control de aportes con valores.xlsx');
        $this->como($secre)->post('/api/socios/importar', ['archivo' => $archivo, 'confirmar' => 1], ['Accept' => 'application/json'])->assertCreated();

        $com = CategoriaSocio::where('nombre_categoria', 'Comuneros')->value('id');
        $jub = CategoriaSocio::where('nombre_categoria', 'Jubilado - Seguro Social Campesino')->value('id');
        $carlos = Socio::where('numero_jubilado', 5)->sole();
        $this->assertSame([$com, false], [$carlos->id_categoria_actual, $carlos->categoria_por_confirmar]);
        $azucena = Socio::where('numero_jubilado', 2)->sole();
        $this->assertSame([$jub, false], [$azucena->id_categoria_actual, $azucena->categoria_por_confirmar]);
        $this->assertTrue(Socio::where('numero_jubilado', 1)->value('categoria_por_confirmar'));
        $this->assertTrue(Socio::where('numero_jubilado', 90)->value('categoria_por_confirmar'));

        // La nota del cuaderno marca el estado y se guarda en la observación
        $irtrudis = Socio::where('numero_jubilado', 19)->sole();
        $this->assertSame('Fallecido', $irtrudis->estado_actividad);
        $this->assertStringContainsString('FALLECIDA (anotado en el cuaderno)', $irtrudis->observacion);
        $ramona = Socio::where('numero_jubilado', 81)->sole();
        $this->assertSame(['Fallecido', $com], [$ramona->estado_actividad, $ramona->id_categoria_actual]);

        // Cuotas: $2 y $1,75 desde ya; nada para los que siguen por confirmar ni para los fallecidos
        $periodo = $this->periodoConCuotas(5, 2027);
        $this->assertSame('2.00', CuotaMensual::where('id_socio', $carlos->id)->sole()->monto_generado);
        $this->assertSame('1.75', CuotaMensual::where('id_socio', $azucena->id)->sole()->monto_generado);
        $this->assertFalse(CuotaMensual::where('id_socio', Socio::where('numero_jubilado', 1)->value('id'))->exists());
        $this->assertFalse(CuotaMensual::where('id_socio', $ramona->id)->exists());
    }

    public function test_quien_esta_en_las_dos_hojas_queda_con_el_nombre_mas_completo(): void
    {
        $tit = fn($c) => ['N°', 'APELLIDOS Y NOMBRES', $c, 'OBSERVACIÓN'];
        $archivo = $this->excelHojas([
            'Socios activos 2027' => [['CUADRO DE CONTROL DE APORTES'], $tit('N° DE ENCUESTA'),
                [7, 'ALCIVAR CAMPOS EFREN', 811111, ''], [224, 'MACIAS GILCES CARLOS GEOVANNY', 802127, '']],
            'Jubilados 2027' => [['CUADRO DE CONTROL DE PAGOS DE APORTES – JUBILADOS'], $tit('N° DE CARPETA'),
                [1, 'ALCIVAR CAMPOS EFREN EUDORO', '', ''], [145, 'MACIAS GILCE CARLOS', '', '']],
        ], 'Control de aportes.xlsx');
        $this->como($this->secretaria())->post('/api/socios/importar', ['archivo' => $archivo, 'confirmar' => 1], ['Accept' => 'application/json'])->assertCreated();

        $this->assertSame('ALCIVAR CAMPOS EFREN EUDORO', Socio::where('numero_socio', 7)->value('nombres_completos'));
        $this->assertSame('MACIAS GILCES CARLOS GEOVANNY', Socio::where('numero_jubilado', 145)->value('nombres_completos'));
        $this->assertSame(2, Socio::count());
    }

    public function test_el_color_del_listado_se_conserva_y_se_puede_cambiar(): void
    {
        $tit = ['N°', 'APELLIDOS Y NOMBRES', 'N° DE CARPETA', 'OBSERVACIÓN', 'COLOR EN EL LISTADO'];
        $archivo = $this->excelHojas([
            'Jubilados 2027' => [['CUADRO DE CONTROL DE PAGOS DE APORTES – JUBILADOS'], $tit,
                [41, 'QUIROZ MERA JOSE ANTONIO', 49, 'FALLECIDO', 'Rojo'],
                [101, 'PARRAGA MOREIRA MARIANA C.', '', '', 'amarillo (naranja en el Word)'],
                [102, 'ZAMBRANO QUIROZ RUTH.', '', '', ''],
            ],
        ], 'Control de aportes.xlsx');
        $secre = $this->secretaria();
        $this->como($secre)->post('/api/socios/importar', ['archivo' => $archivo, 'confirmar' => 1], ['Accept' => 'application/json'])->assertCreated();

        $this->assertSame('rojo', Socio::where('numero_jubilado', 41)->value('color_listado'));
        $mariana = Socio::where('numero_jubilado', 101)->sole();
        $this->assertSame('amarillo', $mariana->color_listado);
        $this->assertNull(Socio::where('numero_jubilado', 102)->value('color_listado'));

        // Aparece en el listado y en la ficha, y la secretaria lo puede cambiar o quitar
        $this->como($secre)->getJson('/api/socios')->assertOk()->assertJsonFragment(['color_listado' => 'amarillo']);
        $this->como($secre)->getJson("/api/socios/{$mariana->id}/ficha")->assertJsonPath('socio.color_listado', 'amarillo');
        $this->como($secre)->putJson("/api/socios/{$mariana->id}", ['color_listado' => 'verde'])->assertStatus(422);
        $this->como($secre)->putJson("/api/socios/{$mariana->id}", ['color_listado' => null])->assertOk();
        $this->assertNull($mariana->fresh()->color_listado);
    }

    public function test_un_socio_sin_cedula_tiene_ficha_y_recibo(): void
    {
        $this->enviar(['confirmar' => 1])->assertCreated();
        $oscar = Socio::where('numero_socio', 2)->sole();
        $secre = $this->secretaria();

        $this->como($secre)->getJson("/api/socios/{$oscar->id}/ficha")->assertOk()->assertJsonPath('socio.cedula', null);
        $periodo = $this->periodoConCuotas(4, 2027);
        $id = $this->como($secre)->postJson('/api/cuotas/pagar-varias', ['ids' => [$this->cuotaDe($oscar, $periodo)->id]])->json('id_comprobante');
        $this->como($secre)->get("/api/comprobantes/{$id}/pdf")->assertOk();

        // Se le puede registrar la cédula después en la ficha
        $this->como($secre)->putJson("/api/socios/{$oscar->id}", ['cedula' => '1300000001'])->assertOk();
    }
}
