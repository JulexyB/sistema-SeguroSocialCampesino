<?php

namespace App\Support;

use App\Models\CategoriaSocio;
use App\Models\HistorialCategoria;
use App\Models\Socio;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Importación masiva de socios desde Excel/CSV.
 * Reconoce las columnas por su título (en cualquier orden), revisa cada fila
 * y solo guarda las que están correctas. Las cédulas ya registradas se omiten.
 */
class ImportadorSocios
{
    public const CAMPOS = [
        'cedula'            => 'Cédula',
        'nombres_completos' => 'Nombres completos',
        'categoria'         => 'Categoría',
        'telefono'          => 'Teléfono',
        'direccion'         => 'Dirección',
        'correo_personal'   => 'Correo',
        'fecha_nacimiento'  => 'Fecha de nacimiento',
        'fecha_ingreso'     => 'Fecha de ingreso',
    ];

    private array $categorias;   // [nombreNormalizado => CategoriaSocio]

    public function __construct(
        private ?int $idCategoriaDefecto = null,
        private ?string $fechaIngresoDefecto = null,
    ) {
        $this->categorias = CategoriaSocio::where('estado_activo', true)->get()
            ->keyBy(fn($c) => self::normalizar($c->nombre_categoria))->all();
        $this->fechaIngresoDefecto ??= now()->toDateString();
    }

    /** Revisa todas las filas sin guardar nada */
    public function revisar(array $filas): array
    {
        [$indiceTitulos, $columnas] = $this->detectarColumnas($filas);
        if ($indiceTitulos === null) {
            throw new \DomainException('No se encontraron las columnas "Cédula" y "Nombres" en las primeras filas del archivo. Usa la plantilla como guía.');
        }

        $existentes = Socio::pluck('nombres_completos', 'cedula');
        $vistas = [];
        $resultado = [];

        foreach (array_slice($filas, $indiceTitulos + 1, null, true) as $i => $celdas) {
            $valor = fn($campo) => isset($columnas[$campo]) ? trim((string) ($celdas[$columnas[$campo]] ?? '')) : '';
            $nombre = $valor('nombres_completos');
            if (isset($columnas['apellidos'])) {
                $nombre = trim(trim((string) ($celdas[$columnas['apellidos']] ?? '')) . ' ' . $nombre);
            }

            // Filas totalmente vacías (al final de la hoja, separadores…) se ignoran
            if ($valor('cedula') === '' && $nombre === '') continue;

            $fila = $this->revisarFila($i + 1, $valor, $nombre);

            if ($fila['estado'] !== 'error') {
                $cedula = $fila['datos']['cedula'];
                if (isset($vistas[$cedula])) {
                    $fila['estado'] = 'error';
                    $fila['problemas'][] = "Cédula repetida: ya aparece en la fila {$vistas[$cedula]}";
                } elseif ($existentes->has($cedula)) {
                    $fila['estado'] = 'existente';
                    $fila['avisos'][] = 'Ya está registrado como ' . $existentes[$cedula];
                }
                $vistas[$cedula] ??= $i + 1;
            }
            $resultado[] = $fila;
        }

        $conteo = collect($resultado)->countBy('estado');
        $detectadas = [];
        foreach ($columnas as $campo => $col) {
            $detectadas[$campo] = $filas[$indiceTitulos][$col] ?? '';
        }

        return [
            'resumen' => [
                'total'      => count($resultado),
                'nuevos'     => $conteo['nuevo'] ?? 0,
                'existentes' => $conteo['existente'] ?? 0,
                'errores'    => $conteo['error'] ?? 0,
                'con_avisos' => collect($resultado)->where('estado', 'nuevo')->filter(fn($f) => $f['avisos'])->count(),
            ],
            'columnas' => [
                'detectadas' => $detectadas,
                'faltantes'  => array_values(array_diff_key(
                    array_diff_key(self::CAMPOS, ['cedula' => 1, 'nombres_completos' => 1]),
                    $columnas
                )),
            ],
            'filas' => $resultado,
        ];
    }

    /** Guarda los socios nuevos (las filas con errores o ya registradas no se tocan) */
    public function importar(array $revision): int
    {
        $nuevos = collect($revision['filas'])->where('estado', 'nuevo');
        if ($nuevos->isEmpty()) return 0;

        return DB::transaction(function () use ($nuevos) {
            $creados = 0;
            foreach ($nuevos as $fila) {
                $d = $fila['datos'];
                if (Socio::where('cedula', $d['cedula'])->exists()) continue; // por si otro usuario lo registró recién

                $socio = Socio::create([
                    'cedula'              => $d['cedula'],
                    'nombres_completos'   => $d['nombres_completos'],
                    'id_categoria_actual' => $d['id_categoria'],
                    'telefono'            => $d['telefono'],
                    'direccion'           => $d['direccion'],
                    'correo_personal'     => $d['correo_personal'],
                    'fecha_nacimiento'    => $d['fecha_nacimiento'],
                    'fecha_ingreso'       => $d['fecha_ingreso'],
                    'estado_actividad'    => 'Activo',
                ]);
                HistorialCategoria::create([
                    'id_socio'      => $socio->id,
                    'id_categoria'  => $d['id_categoria'],
                    'fecha_inicio'  => $d['fecha_ingreso'],
                    'motivo_cambio' => 'Ingreso inicial del socio (importado desde Excel)',
                ]);
                $creados++;
            }
            return $creados;
        });
    }

    // ── Revisión de cada fila ───────────────────────────────────

    private function revisarFila(int $numero, \Closure $valor, string $nombre): array
    {
        $problemas = [];
        $avisos = [];

        // Cédula
        $cedula = self::limpiarCedula($valor('cedula'));
        if ($cedula === '') {
            $problemas[] = 'Falta la cédula';
        } elseif (!self::cedulaValida($cedula)) {
            $problemas[] = "Cédula no válida ({$valor('cedula')}): revisa los dígitos";
        }

        // Nombres
        $nombre = preg_replace('/\s+/u', ' ', $nombre);
        if ($nombre === '') {
            $problemas[] = 'Faltan los nombres';
        } elseif (mb_strlen($nombre) > 150) {
            $problemas[] = 'El nombre es demasiado largo (máximo 150 letras)';
        }

        // Categoría
        $categoria = null;
        $textoCategoria = $valor('categoria');
        if ($textoCategoria === '') {
            if ($this->idCategoriaDefecto) {
                $categoria = collect($this->categorias)->firstWhere('id', $this->idCategoriaDefecto);
                $avisos[] = 'Sin categoría: se asigna ' . $categoria?->nombre_categoria;
            } else {
                $problemas[] = 'Falta la categoría';
            }
        } else {
            [$categoria, $error] = $this->buscarCategoria($textoCategoria);
            if ($error) $problemas[] = $error;
        }

        // Teléfono
        $telefono = self::limpiarTelefono($valor('telefono'));
        if ($telefono === false) {
            $avisos[] = "Teléfono no reconocido ({$valor('telefono')}): se deja en blanco";
            $telefono = null;
        }

        // Correo
        $correo = mb_strtolower($valor('correo_personal')) ?: null;
        if ($correo && !filter_var($correo, FILTER_VALIDATE_EMAIL)) {
            $avisos[] = "Correo no válido ({$correo}): se deja en blanco";
            $correo = null;
        }

        // Fechas
        $nacimiento = null;
        if (($t = $valor('fecha_nacimiento')) !== '') {
            $nacimiento = self::fecha($t);
            if (!$nacimiento || $nacimiento > now()->toDateString() || $nacimiento < '1900-01-01') {
                $avisos[] = "Fecha de nacimiento no válida ({$t}): se deja en blanco";
                $nacimiento = null;
            }
        }
        $ingreso = $this->fechaIngresoDefecto;
        if (($t = $valor('fecha_ingreso')) !== '') {
            $f = self::fecha($t);
            if ($f && $f <= now()->toDateString() && $f >= '1950-01-01') {
                $ingreso = $f;
            } else {
                $avisos[] = "Fecha de ingreso no válida ({$t}): se usa " . Carbon::parse($ingreso)->format('d/m/Y');
            }
        }

        $direccion = $valor('direccion');
        if (mb_strlen($direccion) > 250) {
            $direccion = mb_substr($direccion, 0, 250);
            $avisos[] = 'La dirección se recortó a 250 letras';
        }

        return [
            'fila'      => $numero,
            'estado'    => $problemas ? 'error' : 'nuevo',
            'problemas' => $problemas,
            'avisos'    => $avisos,
            'datos'     => [
                'cedula'            => $cedula ?: $valor('cedula'),
                'nombres_completos' => $nombre,
                'id_categoria'      => $categoria?->id,
                'categoria'         => $categoria?->nombre_categoria ?? $textoCategoria,
                'telefono'          => $telefono,
                'direccion'         => $direccion ?: null,
                'correo_personal'   => $correo,
                'fecha_nacimiento'  => $nacimiento,
                'fecha_ingreso'     => $ingreso,
            ],
        ];
    }

    /** Busca la categoría por su nombre, tolerando tildes, mayúsculas y nombres abreviados */
    private function buscarCategoria(string $texto): array
    {
        $n = self::normalizar($texto);
        if (isset($this->categorias[$n])) return [$this->categorias[$n], null];
        if (isset($this->categorias[$n . "s"])) return [$this->categorias[$n . "s"], null]; // "Comunero" → "Comuneros"

        $parecidas = collect($this->categorias)->filter(fn($c, $clave) => str_contains($clave, $n) || str_contains($n, $clave));
        // Si el texto contiene el nombre de varias, la más larga es la más específica
        $parecidas = $parecidas->sortByDesc(fn($c, $clave) => strlen($clave));
        if ($parecidas->count() === 1 || ($parecidas->count() > 1 && str_contains($n, $parecidas->keys()->first()))) {
            return [$parecidas->first(), null];
        }
        if ($parecidas->count() > 1) {
            return [null, "Categoría \"{$texto}\" ambigua: puede ser " . $parecidas->pluck('nombre_categoria')->implode(' o ')];
        }
        return [null, "Categoría \"{$texto}\" no existe. Usa una de: " . collect($this->categorias)->pluck('nombre_categoria')->implode(', ')];
    }

    // ── Columnas ────────────────────────────────────────────────

    /** Busca la fila de títulos (entre las 10 primeras) y la posición de cada campo */
    private function detectarColumnas(array $filas): array
    {
        foreach (array_slice($filas, 0, 10, true) as $i => $celdas) {
            $columnas = [];
            foreach ($celdas as $col => $titulo) {
                $campo = self::campoDeTitulo((string) $titulo);
                if ($campo && !isset($columnas[$campo])) $columnas[$campo] = $col;
            }
            if (isset($columnas['cedula']) && (isset($columnas['nombres_completos']) || isset($columnas['apellidos']))) {
                if (!isset($columnas['nombres_completos'])) { // solo "Apellidos" y "Nombres"? se combinan
                    $columnas['nombres_completos'] = $columnas['apellidos'];
                    unset($columnas['apellidos']);
                }
                return [$i, $columnas];
            }
        }
        return [null, []];
    }

    private static function campoDeTitulo(string $titulo): ?string
    {
        $t = self::normalizar($titulo);
        if ($t === '') return null;
        $tiene = fn(string ...$palabras) => collect($palabras)->contains(fn($p) => str_contains($t, $p));

        return match (true) {
            $tiene('cedula', 'identificacion') || in_array($t, ['ci', 'cc', 'nci', 'noci', 'numeroci']) => 'cedula',
            $tiene('nacimiento')                                   => 'fecha_nacimiento',
            $tiene('ingreso', 'afiliacion', 'inscripcion')         => 'fecha_ingreso',
            $tiene('apellido') && $tiene('nombre')                 => 'nombres_completos',
            $tiene('apellido')                                     => 'apellidos',
            $tiene('nombre') || $t === 'socio'                     => 'nombres_completos',
            $tiene('categoria', 'tipodesocio', 'tiposocio')        => 'categoria',
            $tiene('telefono', 'celular', 'movil', 'whatsapp')     => 'telefono',
            $tiene('correo', 'email', 'mail')                      => 'correo_personal',
            $tiene('direccion', 'domicilio', 'comunidad', 'recinto', 'sector') => 'direccion',
            default => null,
        };
    }

    // ── Utilidades ──────────────────────────────────────────────

    public static function normalizar(string $s): string
    {
        $s = mb_strtolower(trim($s));
        $s = strtr($s, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);
        return preg_replace('/[^a-z0-9]/', '', $s);
    }

    /** Quita guiones/espacios y devuelve el cero inicial que Excel borra en las cédulas de 9 dígitos */
    public static function limpiarCedula(string $valor): string
    {
        $valor = preg_replace('/\.0+$/', '', trim($valor)); // 1301234567.0
        $digitos = preg_replace('/\D/', '', $valor);
        return strlen($digitos) === 9 ? '0' . $digitos : $digitos;
    }

    /** Cédula ecuatoriana: provincia 01–24 (o 30), tercer dígito < 6 y dígito verificador (módulo 10) */
    public static function cedulaValida(string $cedula): bool
    {
        if (!preg_match('/^\d{10}$/', $cedula)) return false;
        $provincia = (int) substr($cedula, 0, 2);
        if (!(($provincia >= 1 && $provincia <= 24) || $provincia === 30)) return false;
        if ((int) $cedula[2] >= 6) return false;

        $suma = 0;
        for ($i = 0; $i < 9; $i++) {
            $d = (int) $cedula[$i] * ($i % 2 === 0 ? 2 : 1);
            $suma += $d > 9 ? $d - 9 : $d;
        }
        return ((10 - $suma % 10) % 10) === (int) $cedula[9];
    }

    /** Devuelve el teléfono limpio, null si está vacío o false si no se reconoce */
    public static function limpiarTelefono(string $valor): string|null|false
    {
        if (trim($valor) === '') return null;
        $primero = preg_split('#\s*(/|,|;| y | - )\s*#', trim($valor))[0]; // "0991234567 / 052..."
        $d = preg_replace('/\D/', '', preg_replace('/\.0+$/', '', $primero));
        if (str_starts_with($d, '593') && strlen($d) >= 11) $d = '0' . substr($d, 3);
        if (strlen($d) === 9 && in_array($d[0], ['9', '2', '3', '4', '5', '6', '7'], true)) $d = '0' . $d;
        return (strlen($d) >= 7 && strlen($d) <= 15) ? $d : false;
    }

    /** Fecha en formato del Ecuador (día/mes/año), ISO o número de serie de Excel → Y-m-d */
    public static function fecha(string $valor): ?string
    {
        $valor = trim($valor);
        if (preg_match('/^\d+(\.\d+)?$/', $valor) && (float) $valor > 1000 && (float) $valor < 80000) {
            return Carbon::create(1899, 12, 30)->addDays((int) $valor)->toDateString();
        }
        $valor = preg_replace('/[ T]\d{1,2}:\d{2}(:\d{2})?$/', '', $valor); // quita la hora
        if (preg_match('#^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$#', $valor, $m)) {
            [$d, $mes, $a] = [(int) $m[1], (int) $m[2], (int) $m[3]];
            if (strlen($m[3]) === 2) $a += $a > (int) now()->format('y') ? 1900 : 2000;
        } elseif (preg_match('#^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$#', $valor, $m)) {
            [$a, $mes, $d] = [(int) $m[1], (int) $m[2], (int) $m[3]];
        } else {
            return null;
        }
        return checkdate($mes, $d, $a) ? sprintf('%04d-%02d-%02d', $a, $mes, $d) : null;
    }
}
