<?php

namespace Tests\Feature;

use App\Models\Bitacora;
use App\Models\CategoriaSocio;
use App\Models\HistorialCategoria;
use App\Models\Socio;
use App\Support\ImportadorSocios;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

/** Importación de socios desde Excel / CSV. */
class ImportarSociosTest extends TestCase
{
    /** Cédula ecuatoriana válida (calcula el dígito verificador) */
    private static function cedula(string $nueve): string
    {
        $suma = 0;
        for ($i = 0; $i < 9; $i++) {
            $d = (int) $nueve[$i] * ($i % 2 === 0 ? 2 : 1);
            $suma += $d > 9 ? $d - 9 : $d;
        }
        return $nueve . ((10 - $suma % 10) % 10);
    }

    /** Arma un .xlsx de verdad (como lo guarda Excel: textos compartidos y números) */
    private function excel(array $filas, string $nombre = 'socios.xlsx'): UploadedFile
    {
        return $this->excelHojas(['Socios' => $filas], $nombre);
    }

    /** Varias hojas: ['NOMBRE DE HOJA' => filas]. Las filas vacías no se guardan, igual que en Excel. */
    private function excelHojas(array $hojas, string $nombre = 'socios.xlsx'): UploadedFile
    {
        $textos = [];
        $ruta = tempnam(sys_get_temp_dir(), 'xlsx');
        $zip = new \ZipArchive();
        $zip->open($ruta, \ZipArchive::OVERWRITE);

        $sheets = $rels = '';
        $n = 0;
        foreach ($hojas as $nombreHoja => $filas) {
            $n++;
            $xmlFilas = '';
            foreach ($filas as $i => $fila) {
                if (!array_filter($fila, fn($v) => $v !== null && $v !== '')) continue;
                $xmlFilas .= '<row r="' . ($i + 1) . '">';
                foreach (array_values($fila) as $j => $valor) {
                    if ($valor === null || $valor === '') continue;
                    $ref = chr(65 + $j) . ($i + 1);
                    if (is_int($valor) || is_float($valor)) {
                        $xmlFilas .= "<c r=\"{$ref}\"><v>{$valor}</v></c>";
                    } else {
                        $textos[] = htmlspecialchars($valor, ENT_XML1);
                        $xmlFilas .= "<c r=\"{$ref}\" t=\"s\"><v>" . (count($textos) - 1) . '</v></c>';
                    }
                }
                $xmlFilas .= '</row>';
            }
            $zip->addFromString("xl/worksheets/hoja{$n}.xml", '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' . $xmlFilas . '</sheetData></worksheet>');
            $sheets .= '<sheet name="' . htmlspecialchars($nombreHoja, ENT_XML1 | ENT_QUOTES) . "\" sheetId=\"{$n}\" r:id=\"rId{$n}\"/>";
            $rels .= "<Relationship Id=\"rId{$n}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/hoja{$n}.xml\"/>";
        }

        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
        $zip->addFromString('xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' . $sheets . '</sheets></workbook>');
        $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' . $rels . '</Relationships>');
        $zip->addFromString('xl/sharedStrings.xml', '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . implode('', array_map(fn($t) => "<si><t>{$t}</t></si>", $textos)) . '</sst>');
        $zip->close();

        return new UploadedFile($ruta, $nombre, null, null, true);
    }

    public function test_formato_de_la_organizacion_una_hoja_por_categoria(): void
    {
        // Igual que el Excel que envió la organización: título copiado en todas las hojas, fila vacía,
        // títulos en la fila 3 desde la columna B, columnas de género y lugar que el sistema no guarda
        $titulo = fn() => [['APORTACION 2.00 / RECIBEN 500 CASO DE MUERTE '], [],
            ['', 'Nº CEDULA', 'NOMBRES Y APELLIDOS ', 'FECHA DE NACIMIENTO', 'GENERO MASCULUNO O FEMENINO', 'LUGAR DE NACIMIENTO', 'TELEFONO', 'CORREO']];
        $archivo = fn() => $this->excelHojas([
            'SOLO COMUNEROS' => array_merge($titulo(), [
                ['', (int) self::cedula('130710189'), 'Macías Cedeño Luis', 26140, 'M', 'portoviejo', '', ''], // 26140 = 26/07/1971
                ['', self::cedula('130749833'), 'Zambrano Cevallos Ricardo', '18-06-1971', 'M', 'portoviejo', '', ''],
            ]),
            'SSC Y COMUNEROS' => array_merge($titulo(), [
                ['', self::cedula('130631015'), 'Alcívar Vélez Washington', '27-sept-78', 'M', 'portoviejo', '', ''],
            ]),
            'SSC' => $titulo(),   // hoja sin socios todavía
            'JUBILADOS SSC' => array_merge($titulo(), [
                ['', self::cedula('130842133'), 'Pico Macías Próspero', '1-dic-48', 'M', 'portoviejo', '', ''],
            ]),
            'SEGURO Y COMUNA JUVILADOS' => array_merge($titulo(), [
                ['', self::cedula('130991905'), 'Mendoza Macías Félix', '5/7/1949', 'M', 'portoviejo', '', ''],
            ]),
            'Hoja1' => [],
        ], 'formato comuna.xlsx');

        $r = $this->enviar($archivo())->assertOk()
            ->assertJsonPath('resumen.total', 5)->assertJsonPath('resumen.nuevos', 5)->assertJsonPath('resumen.errores', 0)
            ->assertJsonPath('hojas_sin_datos', ['SSC']);

        $hojas = collect($r->json('hojas'))->keyBy('nombre');
        $this->assertSame('Comuneros', $hojas['SOLO COMUNEROS']['categoria']);
        $this->assertSame('Comuneros y Seguridad Social', $hojas['SSC Y COMUNEROS']['categoria']);
        $this->assertSame('Jubilado - Seguro Social Campesino', $hojas['JUBILADOS SSC']['categoria']);
        $this->assertSame('Jubilado - Seguro Social Campesino', $hojas['SEGURO Y COMUNA JUVILADOS']['categoria']); // todos los jubilados van a la única categoría de jubilados

        $filas = collect($r->json('filas'));
        $this->assertSame(['1971-07-26', '1971-06-18', '1978-09-27', '1948-12-01', '1949-07-05'], $filas->pluck('datos.fecha_nacimiento')->all());
        $this->assertSame([4, 5, 4, 4, 4], $filas->pluck('fila')->all()); // número de fila real de Excel
        $this->assertSame(['fecha_nacimiento', 'genero', 'lugar_nacimiento', 'telefono', 'correo_personal'], array_values(array_diff(array_keys($r->json('columnas.detectadas')), ['cedula', 'nombres_completos'])));

        // La categoría de una hoja también se puede elegir a mano: aquí se cambia y se vuelve a la sugerida
        $comuneros = CategoriaSocio::where('nombre_categoria', 'Comuneros')->value('id');
        $this->enviar($archivo(), ['categorias_hojas' => json_encode(['SEGURO Y COMUNA JUVILADOS' => $comuneros])])
            ->assertOk()->assertJsonPath('hojas.3.origen', 'elegida')->assertJsonPath('hojas.3.categoria', 'Comuneros');
        $jubSsc = CategoriaSocio::where('nombre_categoria', 'Jubilado - Seguro Social Campesino')->value('id');
        $this->enviar($archivo(), ['confirmar' => 1])->assertCreated()->assertJsonPath('importados', 5);

        $felix = Socio::where('cedula', self::cedula('130991905'))->first();
        $this->assertSame($jubSsc, $felix->id_categoria_actual);
        $this->assertSame('Masculino', $felix->genero);
        $this->assertSame('Portoviejo', $felix->lugar_nacimiento); // venía "portoviejo"
        $this->assertSame(1, Socio::whereHas('categoria', fn($q) => $q->where('nombre_categoria', 'Comuneros y Seguridad Social'))->count());
    }

    public function test_fechas_en_los_formatos_que_se_usan(): void
    {
        foreach ([
            '26-jul-71' => '1971-07-26', '27-sept-78' => '1978-09-27', '1-dic-67' => '1967-12-01', '10-ago-65' => '1965-08-10',
            '15 de marzo de 1970' => '1970-03-15', '18-06-1971' => '1971-06-18', '5/7/1979' => '1979-07-05',
            '1971-06-18' => '1971-06-18', '26140' => '1971-07-26', '31/02/1970' => null, '12-abc-70' => null,
        ] as $texto => $esperado) {
            $this->assertSame($esperado, ImportadorSocios::fecha($texto), $texto);
        }
    }

    private function enviar(UploadedFile $archivo, array $extra = [])
    {
        return $this->como($this->secretaria())->post('/api/socios/importar', ['archivo' => $archivo] + $extra, ['Accept' => 'application/json']);
    }

    public function test_revisa_sin_guardar_y_luego_importa_los_correctos(): void
    {
        $c1 = self::cedula('130123456');
        $c2 = self::cedula('131234567');
        $c3 = self::cedula('091234567'); // Guayas: Excel le quita el cero inicial
        $archivo = fn() => $this->excel([
            ['Listado de socios 2026'],                                               // título antes de la tabla
            [],
            ['N°', 'Cédula', 'Apellidos y nombres', 'Categoría', 'Celular', 'Fecha de ingreso', 'Fecha de nacimiento'],
            [1, (int) $c1, 'ZAMBRANO PÉREZ MARÍA', 'comunero', '991234567', 45306, '15/08/1970'], // 45306 = 15/01/2024 en Excel
            [2, $c2, 'Vera Loor  José', 'Comuneros y Seguridad Social', '0987654321 / 052345678', '', ''],
            [3, (int) ltrim($c3, '0'), 'Mendoza Ana', 'JUBILADO - SEGURO SOCIAL CAMPESINO', '', '01-03-2019', '31/02/1960'],
            [4, '1234567890', 'Cédula Mala', 'Comuneros', '', '', ''],
            [5, $c2, 'Repetido', 'Comuneros', '', '', ''],
            [6, self::cedula('130000001'), 'Sin Categoría Válida', 'Seguro campesino', '', '', ''],
            [],
        ]);

        $r = $this->enviar($archivo())->assertOk();
        $r->assertJsonPath('resumen', ['total' => 6, 'nuevos' => 3, 'existentes' => 0, 'errores' => 3, 'con_avisos' => 1, 'por_completar' => 0]);
        $this->assertSame(0, Socio::count()); // solo revisó

        $filas = collect($r->json('filas'))->keyBy('fila');
        $this->assertSame('0991234567', $filas[4]['datos']['telefono']);
        $this->assertSame('2024-01-15', $filas[4]['datos']['fecha_ingreso']);
        $this->assertSame('1970-08-15', $filas[4]['datos']['fecha_nacimiento']);
        $this->assertSame('Comuneros', $filas[4]['datos']['categoria']);
        $this->assertSame('Vera Loor José', $filas[5]['datos']['nombres_completos']);
        $this->assertSame('0987654321', $filas[5]['datos']['telefono']);
        $this->assertSame($c3, $filas[6]['datos']['cedula']);
        $this->assertNull($filas[6]['datos']['fecha_nacimiento']); // 31 de febrero no existe → aviso
        $this->assertStringContainsString('Cédula no válida', $filas[7]['problemas'][0]);
        $this->assertStringContainsString('repetida', $filas[8]['problemas'][0]);
        $this->assertStringContainsString('ambigua', $filas[9]['problemas'][0]);

        $this->enviar($archivo(), ['confirmar' => 1])->assertCreated()->assertJsonPath('importados', 3);

        $maria = Socio::where('cedula', $c1)->firstOrFail();
        $this->assertSame('ZAMBRANO PÉREZ MARÍA', $maria->nombres_completos);
        $this->assertSame('Activo', $maria->estado_actividad);
        $this->assertSame(3, HistorialCategoria::count());
        $this->assertTrue(Bitacora::where('accion', 'Socios importados')->exists());

        // Subir el mismo archivo otra vez no duplica a nadie
        $this->enviar($archivo())->assertOk()->assertJsonPath('resumen.existentes', 3)->assertJsonPath('resumen.nuevos', 0);
        $this->enviar($archivo(), ['confirmar' => 1])->assertOk()->assertJsonPath('importados', 0);
        $this->assertSame(3, Socio::count());
    }

    public function test_csv_de_excel_con_tildes_y_categoria_por_defecto(): void
    {
        $comuneros = CategoriaSocio::where('nombre_categoria', 'Comuneros')->value('id');
        $c = self::cedula('130765432');
        // Excel en Windows guarda el CSV con ";" y en ANSI (Windows-1252)
        $contenido = mb_convert_encoding("Cédula;Nombres;Apellidos;Teléfono\n{$c};Iñaki;Muñoz Cedeño;052 345 678\n", 'Windows-1252', 'UTF-8');
        $archivo = UploadedFile::fake()->createWithContent('socios.csv', $contenido);

        $this->enviar($archivo, ['id_categoria_defecto' => $comuneros, 'fecha_ingreso_defecto' => '2025-06-01', 'confirmar' => 1])
            ->assertCreated()->assertJsonPath('importados', 1);

        $socio = Socio::where('cedula', $c)->firstOrFail();
        $this->assertSame('Muñoz Cedeño Iñaki', $socio->nombres_completos);
        $this->assertSame($comuneros, $socio->id_categoria_actual);
        $this->assertSame('2025-06-01', $socio->fecha_ingreso->toDateString());
        $this->assertSame('052345678', $socio->telefono);
    }

    public function test_sin_categoria_ni_categoria_por_defecto_es_error(): void
    {
        $archivo = UploadedFile::fake()->createWithContent('s.csv', "Cedula,Nombre\n" . self::cedula('130765432') . ",Ana Pin\n");
        $this->enviar($archivo)->assertOk()->assertJsonPath('resumen.errores', 1)
            ->assertJsonPath('filas.0.problemas.0', 'Falta la categoría');
    }

    public function test_archivos_que_no_sirven(): void
    {
        $this->enviar(UploadedFile::fake()->create('viejo.xls', 10))->assertStatus(422)
            ->assertJsonPath('mensaje', fn($m) => str_contains($m, '.xlsx'));
        $this->enviar(UploadedFile::fake()->create('foto.jpg', 10))->assertStatus(422);
        $this->enviar(UploadedFile::fake()->createWithContent('roto.xlsx', 'no soy un zip'))->assertStatus(422);
        $this->enviar($this->excel([['Nombre', 'Teléfono'], ['Ana', '0991234567']]))->assertStatus(422)
            ->assertJsonPath('mensaje', fn($m) => str_contains($m, 'Cédula'));
    }

    public function test_la_plantilla_descargada_se_reconoce_al_importar(): void
    {
        $r = $this->como($this->secretaria())->get('/api/socios/plantilla')->assertOk();
        $this->assertStringContainsString('spreadsheetml', $r->headers->get('Content-Type'));

        $ruta = tempnam(sys_get_temp_dir(), 'pl');
        file_put_contents($ruta, $r->getContent());
        $zip = new \ZipArchive();
        $zip->open($ruta);
        for ($i = 0; $i < $zip->numFiles; $i++) { // todas las partes deben ser XML válido o Excel se queja
            $this->assertNotFalse(simplexml_load_string($zip->getFromIndex($i)), $zip->getNameIndex($i));
        }
        $libro = $zip->getFromName('xl/workbook.xml');
        $this->assertStringContainsString('name="Instrucciones"', $libro);
        $this->assertStringContainsString('name="Comuneros"', $libro);
        $this->assertStringContainsString('name="Jubilado - Seguro Social Campes"', $libro); // máximo 31 letras
        $this->assertStringContainsString('CATEGORÍA: Comuneros · APORTACIÓN MENSUAL $2.00', $zip->getFromName('xl/worksheets/sheet2.xml'));

        // Se "llena" la plantilla: un socio en la hoja Comuneros y otro en la de jubilados del seguro
        $llenar = function (string $parte, string $cedula, string $nombre) use ($zip) {
            $hoja = $zip->getFromName($parte);
            $hoja = str_replace('<c r="A4" s="6"/>', "<c r=\"A4\" s=\"6\" t=\"inlineStr\"><is><t>{$cedula}</t></is></c>", $hoja);
            $hoja = str_replace('<c r="B4" s="7"/>', "<c r=\"B4\" s=\"7\" t=\"inlineStr\"><is><t>{$nombre}</t></is></c>", $hoja);
            $zip->addFromString($parte, $hoja);
        };
        $llenar('xl/worksheets/sheet2.xml', self::cedula('130123456'), 'Pin Ana');
        $llenar('xl/worksheets/sheet4.xml', self::cedula('130234567'), 'Loor Pedro');
        $zip->close();

        $r = $this->enviar(new UploadedFile($ruta, 'plantilla-socios.xlsx', null, null, true))
            ->assertOk()->assertJsonPath('resumen.nuevos', 2)
            ->assertJsonPath('columnas.faltantes', []);
        $this->assertSame(['Comuneros', 'Jubilado - Seguro Social Campesino'], collect($r->json('filas'))->pluck('datos.categoria')->all());
        $this->assertSame(['titulo', 'titulo'], collect($r->json('hojas'))->pluck('origen')->all());
        $this->assertStringContainsString('<formula1>"Masculino,Femenino"</formula1>', file_get_contents('zip://' . $ruta . '#xl/worksheets/sheet2.xml'));
    }

    public function test_un_socio_no_puede_importar(): void
    {
        $cuenta = $this->cuentaDeSocio($this->crearSocio());
        $this->como($cuenta)->post('/api/socios/importar', ['archivo' => UploadedFile::fake()->create('a.csv', 1)], ['Accept' => 'application/json'])
            ->assertForbidden();
    }

    public function test_completa_solo_los_datos_vacios_de_socios_ya_registrados(): void
    {
        // Socios importados antes de que existieran género y lugar; uno ya tenía su teléfono
        $ana = $this->crearSocio('Comuneros', ['cedula' => self::cedula('130111222'), 'telefono' => '0990000000']);
        $luis = $this->crearSocio('Comuneros', ['cedula' => self::cedula('130333444'), 'genero' => 'Masculino']);
        $archivo = fn() => $this->excel([
            ['Cédula', 'Nombres', 'Categoría', 'Género', 'Lugar de nacimiento', 'Teléfono'],
            [self::cedula('130111222'), 'Ana', 'Categoría que no existe', 'F', 'PORTOVIEJO', '0981111111'],
            [self::cedula('130333444'), 'Luis', 'Comuneros', 'F', '', ''],                                // nada nuevo que completar
            [self::cedula('130555666'), 'Nuevo', 'Comuneros', 'M', 'Manta', ''],
        ]);

        $r = $this->enviar($archivo())->assertOk()
            ->assertJsonPath('resumen.existentes', 2)->assertJsonPath('resumen.errores', 0)   // la categoría mala no importa si ya existe
            ->assertJsonPath('resumen.nuevos', 1)->assertJsonPath('resumen.por_completar', 1);
        $this->assertSame(['genero', 'lugar_nacimiento'], $r->json('filas.0.completar'));

        // Sin marcar "completar": solo crea al nuevo
        $this->enviar($archivo(), ['confirmar' => 1])->assertCreated()->assertJsonPath('completados', 0);
        $this->assertNull($ana->fresh()->genero);

        $this->enviar($archivo(), ['confirmar' => 1, 'completar' => 1])->assertOk()
            ->assertJsonPath('importados', 0)->assertJsonPath('completados', 1);
        $ana->refresh();
        $this->assertSame('Femenino', $ana->genero);
        $this->assertSame('Portoviejo', $ana->lugar_nacimiento);
        $this->assertSame('0990000000', $ana->telefono);          // no se reemplaza lo que ya tenía
        $this->assertSame('Masculino', $luis->fresh()->genero);  // tampoco aquí
        $this->assertTrue(Bitacora::where('accion', 'Datos completados desde Excel')->exists());
    }

    public function test_genero_y_lugar_de_nacimiento(): void
    {
        foreach (['M' => 'Masculino', 'masculino' => 'Masculino', 'Hombre' => 'Masculino', 'F' => 'Femenino', 'MUJER' => 'Femenino', 'x' => null] as $t => $esperado) {
            $this->assertSame($esperado, ImportadorSocios::genero($t), $t);
        }
        $this->assertSame('Santa Ana de Vuelta Larga', ImportadorSocios::nombrePropio('SANTA ANA DE VUELTA LARGA'));
        $this->assertSame('Portoviejo', ImportadorSocios::nombrePropio('  portoviejo '));
        $this->assertSame('McDonald', ImportadorSocios::nombrePropio('McDonald')); // mezcla: se respeta

        // También desde el formulario de registro y la edición de la ficha
        $secre = $this->secretaria();
        $id = $this->como($secre)->postJson('/api/socios', [
            'cedula' => self::cedula('130555444'), 'nombres_completos' => 'Ana Pin', 'fecha_ingreso' => '2024-01-01',
            'id_categoria_actual' => CategoriaSocio::value('id'), 'genero' => 'Femenino', 'lugar_nacimiento' => 'Rocafuerte',
        ])->assertCreated()->json('id_socio');
        $this->como($secre)->getJson("/api/socios/{$id}/ficha")->assertJsonPath('socio.genero', 'Femenino')->assertJsonPath('socio.lugar_nacimiento', 'Rocafuerte');
        $this->como($secre)->putJson("/api/socios/{$id}", ['genero' => 'Otro'])->assertStatus(422);
        $this->como($secre)->putJson("/api/socios/{$id}", ['lugar_nacimiento' => 'Portoviejo'])->assertOk();
        $this->assertSame('Portoviejo', Socio::find($id)->lugar_nacimiento);
    }

    public function test_validacion_de_cedula_ecuatoriana(): void
    {
        $this->assertTrue(ImportadorSocios::cedulaValida(self::cedula('130123456')));
        $this->assertFalse(ImportadorSocios::cedulaValida('1301234560') && ImportadorSocios::cedulaValida('1301234561'));
        $this->assertFalse(ImportadorSocios::cedulaValida(self::cedula('990123456'))); // provincia 99 no existe
        $this->assertFalse(ImportadorSocios::cedulaValida(self::cedula('137123456'))); // tercer dígito 7: no es persona
        $this->assertSame('0912345678', ImportadorSocios::limpiarCedula('912345678'));
        $this->assertSame('1301234567', ImportadorSocios::limpiarCedula('130123456-7'));
    }
}
