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
        $textos = [];
        $xmlFilas = '';
        foreach ($filas as $i => $fila) {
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

        $ruta = tempnam(sys_get_temp_dir(), 'xlsx');
        $zip = new \ZipArchive();
        $zip->open($ruta, \ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
        $zip->addFromString('xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Socios" sheetId="1" r:id="rId1"/></sheets></workbook>');
        $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/hoja1.xml"/></Relationships>');
        $zip->addFromString('xl/worksheets/hoja1.xml', '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' . $xmlFilas . '</sheetData></worksheet>');
        $zip->addFromString('xl/sharedStrings.xml', '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . implode('', array_map(fn($t) => "<si><t>{$t}</t></si>", $textos)) . '</sst>');
        $zip->close();

        return new UploadedFile($ruta, $nombre, null, null, true);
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
            [2, $c2, 'Vera Loor  José', 'Seguridad Social Campesina', '0987654321 / 052345678', '', ''],
            [3, (int) ltrim($c3, '0'), 'Mendoza Ana', 'JUBILADO - SEGURO SOCIAL CAMPESINO', '', '01-03-2019', '31/02/1960'],
            [4, '1234567890', 'Cédula Mala', 'Comuneros', '', '', ''],
            [5, $c2, 'Repetido', 'Comuneros', '', '', ''],
            [6, self::cedula('130000001'), 'Sin Categoría Válida', 'Jubilado', '', '', ''],
            [],
        ]);

        $r = $this->enviar($archivo())->assertOk();
        $r->assertJsonPath('resumen', ['total' => 6, 'nuevos' => 3, 'existentes' => 0, 'errores' => 3, 'con_avisos' => 1]);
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

        // Se "llena" la plantilla agregando una fila a la hoja Socios
        $ruta = tempnam(sys_get_temp_dir(), 'pl');
        file_put_contents($ruta, $r->getContent());
        $zip = new \ZipArchive();
        $zip->open($ruta);
        $hoja = $zip->getFromName('xl/worksheets/sheet1.xml');
        $this->assertNotFalse(simplexml_load_string($zip->getFromName('xl/styles.xml')));
        $fila = '<row r="2"><c r="A2" t="inlineStr"><is><t>' . self::cedula('130123456') . '</t></is></c>'
            . '<c r="B2" t="inlineStr"><is><t>Pin Ana</t></is></c><c r="C2" t="inlineStr"><is><t>Comuneros</t></is></c></row>';
        $zip->addFromString('xl/worksheets/sheet1.xml', str_replace('</row></sheetData>', '</row>' . $fila . '</sheetData>', $hoja));
        $zip->close();

        $this->enviar(new UploadedFile($ruta, 'plantilla-socios.xlsx', null, null, true))
            ->assertOk()->assertJsonPath('resumen.nuevos', 1)
            ->assertJsonPath('columnas.faltantes', []);
    }

    public function test_un_socio_no_puede_importar(): void
    {
        $cuenta = $this->cuentaDeSocio($this->crearSocio());
        $this->como($cuenta)->post('/api/socios/importar', ['archivo' => UploadedFile::fake()->create('a.csv', 1)], ['Accept' => 'application/json'])
            ->assertForbidden();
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
