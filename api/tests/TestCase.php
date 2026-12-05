<?php

namespace Tests;

use Illuminate\Http\UploadedFile;

use App\Models\CategoriaSocio;
use App\Models\CuotaMensual;
use App\Models\Rol;
use App\Models\Socio;
use App\Models\Usuario;
use App\Support\CicloCuotas;
use Database\Seeders\CategoriaSocioSeeder;
use Database\Seeders\RolSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tymon\JWTAuth\Facades\JWTAuth;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    /** Las pruebas borran la base completa: solo se permite una base cuyo nombre termine en "_test". */
    protected function beforeRefreshingDatabase()
    {
        $base = config('database.connections.' . config('database.default') . '.database');
        if (!str_ends_with((string) $base, '_test')) {
            throw new \RuntimeException("Las pruebas se detuvieron: la base \"{$base}\" no es de pruebas. Revisa phpunit.xml.");
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolSeeder::class, CategoriaSocioSeeder::class]);

        // Nada sale a internet durante las pruebas (avisos push a Expo, etc.)
        Http::fake();
        Http::preventStrayRequests();
    }

    // ── Datos de prueba ─────────────────────────────────────────

    protected function crearUsuario(string $rol, array $extra = []): Usuario
    {
        static $n = 0;
        $n++;
        return Usuario::create($extra + [
            'id_rol'        => Rol::where('nombre_rol', $rol)->value('id'),
            'correo'        => strtolower($rol) . "{$n}@prueba.test",
            'password_hash' => Hash::make('Clave1234'),
            'estado_activo' => true,
        ]);
    }

    protected function directiva(): Usuario { return $this->crearUsuario('Directiva'); }
    protected function secretaria(): Usuario { return $this->crearUsuario('Secretaria'); }

    protected function crearSocio(string $categoria = 'Comuneros', array $extra = []): Socio
    {
        static $n = 0;
        $n++;
        return Socio::create($extra + [
            'id_categoria_actual' => CategoriaSocio::where('nombre_categoria', $categoria)->value('id'),
            'cedula'              => sprintf('13%08d', $n),
            'nombres_completos'   => "Socio de Prueba {$n}",
            'fecha_ingreso'       => '2020-01-01',
            'estado_actividad'    => 'Activo',
        ]);
    }

    protected function cuentaDeSocio(Socio $socio): Usuario
    {
        return $this->crearUsuario('Socio', ['id_socio' => $socio->id]);
    }

    /** Período del mes indicado con sus cuotas generadas */
    protected function periodoConCuotas(int $mes = 1, int $anio = 2026): \App\Models\Periodo
    {
        [$periodo] = CicloCuotas::asegurarPeriodo($mes, $anio);
        CicloCuotas::generarCuotas($periodo);
        return $periodo;
    }

    protected function cuotaDe(Socio $socio, $periodo): CuotaMensual
    {
        return CuotaMensual::where('id_socio', $socio->id)->where('id_periodo', $periodo->id)->firstOrFail();
    }

    /** Las siguientes peticiones se hacen con la sesión de este usuario */
    protected function como(Usuario $usuario): static
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeader('Authorization', 'Bearer ' . JWTAuth::fromUser($usuario));
    }

    /** Varias hojas: ['NOMBRE DE HOJA' => filas]. Las filas vacías no se guardan, igual que en Excel. */
    protected function excelHojas(array $hojas, string $nombre = 'socios.xlsx'): UploadedFile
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
}
