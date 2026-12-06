<?php

namespace App\Support;

use App\Models\CategoriaSocio;
use App\Models\HistorialCategoria;
use App\Models\Socio;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Importación masiva de socios desde Excel/CSV.
 *
 * - Lee todas las hojas. Es común tener una hoja por categoría ("SOLO COMUNEROS", "JUBILADOS SSC"…):
 *   la categoría se toma de la columna Categoría, del título "Categoría: …" o del nombre de la hoja.
 * - Reconoce las columnas por su título, en cualquier orden y fila.
 * - Revisa cada fila y solo guarda las correctas. Las cédulas ya registradas se omiten.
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
        'genero'            => 'Género',
        'lugar_nacimiento'  => 'Lugar de nacimiento',
        'fecha_ingreso'     => 'Fecha de ingreso',
    ];

    /** Datos que se pueden completar en socios ya registrados (solo si están vacíos) */
    public const COMPLETABLES = [
        'telefono' => 'Teléfono', 'direccion' => 'Dirección', 'correo_personal' => 'Correo',
        'fecha_nacimiento' => 'Fecha de nacimiento', 'genero' => 'Género', 'lugar_nacimiento' => 'Lugar de nacimiento',
        'fecha_ingreso' => 'Fecha de ingreso',
    ];

    private const MESES = [
        'ene' => 1, 'jan' => 1, 'feb' => 2, 'mar' => 3, 'abr' => 4, 'apr' => 4, 'may' => 5, 'jun' => 6,
        'jul' => 7, 'ago' => 8, 'aug' => 8, 'sep' => 9, 'set' => 9, 'oct' => 10, 'nov' => 11, 'dic' => 12, 'dec' => 12,
    ];

    /** @var array<string, CategoriaSocio> [nombreNormalizado => categoría] */
    private array $categorias;

    /**
     * @param array<string, int> $categoriasHojas categoría elegida a mano para cada hoja [nombre de hoja => id]
     */
    public function __construct(
        private ?int $idCategoriaDefecto = null,
        private ?string $fechaIngresoDefecto = null,
        private array $categoriasHojas = [],
    ) {
        $this->categorias = CategoriaSocio::where('estado_activo', true)->orderBy('id')->get()
            ->keyBy(fn($c) => self::normalizar($c->nombre_categoria))->all();
        // Sin fecha de ingreso en el archivo ni elegida: queda en blanco para que la secretaria la complete
    }

    /** Revisa todas las hojas sin guardar nada */
    public function revisar(array $hojas): array
    {
        $existentes = Socio::get(['id', 'cedula', 'nombres_completos', ...array_keys(self::COMPLETABLES)])->keyBy('cedula');
        $vistas = [];          // cédula => dónde apareció primero
        $resultado = [];
        $infoHojas = [];
        $sinDatos = [];
        $detectadas = [];
        $hayTitulos = false;

        foreach ($hojas as ['nombre' => $nombreHoja, 'filas' => $filas]) {
            [$indiceTitulos, $columnas] = $this->detectarColumnas($filas);
            if ($indiceTitulos === null) continue; // hojas sin tabla de socios (instrucciones, resúmenes…)
            $hayTitulos = true;

            $filasDatos = array_filter($filas, fn($k) => $k > $indiceTitulos, ARRAY_FILTER_USE_KEY);
            $hoja = $this->categoriaDeHoja($nombreHoja, $filas, $indiceTitulos);
            $cuantas = 0;

            foreach ($filasDatos as $i => $celdas) {
                $valor = fn($campo) => isset($columnas[$campo]) ? trim((string) ($celdas[$columnas[$campo]] ?? '')) : '';
                $nombre = $valor('nombres_completos');
                if (isset($columnas['apellidos'])) {
                    $nombre = trim($valor('apellidos') . ' ' . $nombre);
                }
                // Filas sin cédula ni nombre (totales, notas, separadores) se ignoran
                if ($valor('cedula') === '' && $nombre === '') continue;
                $cuantas++;

                $fila = $this->revisarFila($nombreHoja, $i + 1, $valor, $nombre, $hoja);

                $cedula = $fila['datos']['cedula'];
                if (self::cedulaValida($cedula)) {
                    if (isset($vistas[$cedula])) {
                        $fila['estado'] = 'error';
                        $fila['problemas'][] = "Cédula repetida: ya aparece en {$vistas[$cedula]}";
                    } elseif ($registrado = $existentes->get($cedula)) {
                        // Ya registrado: no se crea; solo se pueden completar sus datos vacíos
                        $fila['estado'] = 'existente';
                        $fila['problemas'] = [];
                        $fila['avisos'] = ['Ya está registrado como ' . $registrado->nombres_completos];
                        $fila['id_socio'] = $registrado->id;
                        $fila['completar'] = array_keys(array_filter(self::COMPLETABLES, fn($n, $campo) =>
                            ($registrado->{$campo} === null || $registrado->{$campo} === '') && $fila['datos'][$campo] !== null
                            // la fecha de ingreso solo se completa si viene en el archivo (no la elegida "por defecto")
                            && ($campo !== 'fecha_ingreso' || $fila['ingreso_del_archivo']),
                            ARRAY_FILTER_USE_BOTH));
                        if ($fila['completar']) {
                            $fila['avisos'][] = 'Le faltan datos que están en el archivo: '
                                . implode(', ', array_map(fn($c) => self::COMPLETABLES[$c], $fila['completar']));
                        }
                    }
                    $vistas[$cedula] ??= self::ubicacion($nombreHoja, $i + 1);
                }
                $resultado[] = $fila;
            }

            if ($cuantas === 0) {
                if ($nombreHoja !== '') $sinDatos[] = $nombreHoja;
                continue;
            }
            foreach ($columnas as $campo => $col) {
                $detectadas[$campo] ??= $filas[$indiceTitulos][$col] ?? '';
            }
            $infoHojas[] = [
                'nombre'       => $nombreHoja,
                'socios'       => $cuantas,
                'id_categoria' => $hoja['categoria']?->id,
                'categoria'    => $hoja['categoria']?->nombre_categoria,
                'origen'       => $hoja['origen'],
                'problema'     => $hoja['problema'],
                'tiene_columna_categoria' => isset($columnas['categoria']),
            ];
        }

        if (!$hayTitulos) {
            throw new \DomainException('No se encontraron las columnas "Cédula" y "Nombres" en el archivo. Revisa que la tabla tenga una fila de títulos, o usa la plantilla como guía.');
        }

        $conteo = collect($resultado)->countBy('estado');
        unset($detectadas['apellidos']);
        $presentes = $detectadas + ['cedula' => 1, 'nombres_completos' => 1];
        if ($infoHojas && collect($infoHojas)->every(fn($h) => $h['id_categoria'])) {
            $presentes['categoria'] = 1; // la categoría sale de cada hoja
        }

        return [
            'resumen' => [
                'total'      => count($resultado),
                'nuevos'     => $conteo['nuevo'] ?? 0,
                'existentes' => $conteo['existente'] ?? 0,
                'errores'    => $conteo['error'] ?? 0,
                'con_avisos' => collect($resultado)->where('estado', 'nuevo')->filter(fn($f) => $f['avisos'])->count(),
                'por_completar' => collect($resultado)->filter(fn($f) => !empty($f['completar']))->count(),
            ],
            'hojas'           => $infoHojas,
            'hojas_sin_datos' => $sinDatos,
            'columnas' => [
                'detectadas' => $detectadas,
                'faltantes'  => array_values(array_diff_key(self::CAMPOS, $presentes)),
            ],
            'filas' => $resultado,
        ];
    }

    /**
     * Guarda los socios nuevos y, si se pide, completa los datos vacíos de los ya registrados.
     * Las filas con errores no se tocan y nunca se reemplaza un dato que ya existe.
     * @return array{creados: int, completados: int}
     */
    public function importar(array $revision, bool $completar = false): array
    {
        $filas = collect($revision['filas']);
        $nuevos = $filas->where('estado', 'nuevo');
        $porCompletar = $completar ? $filas->filter(fn($f) => !empty($f['completar'])) : collect();

        return DB::transaction(function () use ($nuevos, $porCompletar) {
            $completados = 0;
            foreach ($porCompletar as $fila) {
                $socio = Socio::find($fila['id_socio']);
                if (!$socio) continue;
                $cambios = [];
                foreach ($fila['completar'] as $campo) {
                    if ($socio->{$campo} === null || $socio->{$campo} === '') $cambios[$campo] = $fila['datos'][$campo];
                }
                if ($cambios) {
                    $socio->update($cambios);
                    $completados++;
                }
            }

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
                    'genero'              => $d['genero'],
                    'lugar_nacimiento'    => $d['lugar_nacimiento'],
                    'fecha_ingreso'       => $d['fecha_ingreso'],
                    'estado_actividad'    => 'Activo',
                ]);
                HistorialCategoria::create([
                    'id_socio'      => $socio->id,
                    'id_categoria'  => $d['id_categoria'],
                    'fecha_inicio'  => $d['fecha_ingreso'] ?? now()->toDateString(),
                    'motivo_cambio' => 'Ingreso inicial del socio (importado desde Excel)',
                ]);
                $creados++;
            }
            return ['creados' => $creados, 'completados' => $completados];
        });
    }

    // ── Categoría de cada hoja ──────────────────────────────────

    /**
     * Categoría que corresponde a las filas de una hoja que no traen su propia categoría.
     * Prioridad: elegida a mano → título "Categoría: …" → nombre de la hoja → categoría por defecto.
     */
    private function categoriaDeHoja(string $nombreHoja, array $filas, int $indiceTitulos): array
    {
        $porId = fn($id) => collect($this->categorias)->firstWhere('id', (int) $id);

        if ($nombreHoja !== '' && !empty($this->categoriasHojas[$nombreHoja]) && ($c = $porId($this->categoriasHojas[$nombreHoja]))) {
            return ['categoria' => $c, 'origen' => 'elegida', 'problema' => null];
        }

        // Título encima de la tabla, como en la plantilla: "CATEGORÍA: Comuneros · APORTACIÓN $2.00"
        foreach ($filas as $i => $celdas) {
            if ($i >= $indiceTitulos) break;
            foreach ($celdas as $texto) {
                if (preg_match('/categor[ií]a\s*:\s*([^·|\/]+)/iu', $texto, $m)) {
                    [$c] = $this->buscarCategoria(trim($m[1]));
                    if ($c) return ['categoria' => $c, 'origen' => 'titulo', 'problema' => null];
                }
            }
        }

        $problema = null;
        if ($nombreHoja !== '' && (isset($this->categorias[self::normalizar($nombreHoja)]) || self::conceptos($nombreHoja))) {
            [$c, $error] = $this->buscarCategoria($nombreHoja);
            if ($c) return ['categoria' => $c, 'origen' => 'hoja', 'problema' => null];
            $problema = $error;
        }

        if ($this->idCategoriaDefecto && ($c = $porId($this->idCategoriaDefecto))) {
            return ['categoria' => $c, 'origen' => 'defecto', 'problema' => $problema];
        }
        return ['categoria' => null, 'origen' => null, 'problema' => $problema];
    }

    /**
     * Busca la categoría por su nombre, tolerando tildes, mayúsculas, plurales y abreviaturas
     * ("SSC Y COMUNEROS" → "Comuneros y Seguridad Social", "JUBILADOS SSC" → "Jubilado - Seguro Social Campesino").
     * @return array{0: ?CategoriaSocio, 1: ?string}
     */
    private function buscarCategoria(string $texto): array
    {
        $n = self::normalizar($texto);
        if (isset($this->categorias[$n])) return [$this->categorias[$n], null];
        if (isset($this->categorias[$n . 's'])) return [$this->categorias[$n . 's'], null]; // "Comunero" → "Comuneros"

        // Por conceptos: comunero, seguro campesino, jubilado, cargas familiares
        if ($buscados = self::conceptos($texto)) {
            $iguales = collect($this->categorias)->filter(fn($c) => self::conceptos($c->nombre_categoria) === $buscados);
            if ($iguales->count() === 1) return [$iguales->first(), null];

            $contienen = collect($this->categorias)->filter(fn($c) => !array_diff($buscados, self::conceptos($c->nombre_categoria)));
            if ($contienen->count() === 1) return [$contienen->first(), null];
            if ($contienen->count() > 1) {
                return [null, "Categoría \"{$texto}\" ambigua: puede ser " . $contienen->pluck('nombre_categoria')->implode(' o ')];
            }

            // Todo jubilado va a la única categoría de jubilados (p. ej. "SEGURO Y COMUNA JUVILADOS")
            if (in_array('jubilado', $buscados, true)) {
                $jubilados = collect($this->categorias)->filter(fn($c) => in_array('jubilado', self::conceptos($c->nombre_categoria), true));
                if ($jubilados->count() === 1) return [$jubilados->first(), null];
            }
        }

        // Categorías con otros nombres (creadas por la Directiva): coincidencia por texto
        $parecidas = collect($this->categorias)->filter(fn($c, $clave) => str_contains($clave, $n) || str_contains($n, $clave));
        if ($parecidas->count() === 1) return [$parecidas->first(), null];
        if ($parecidas->count() > 1) {
            return [null, "Categoría \"{$texto}\" ambigua: puede ser " . $parecidas->pluck('nombre_categoria')->implode(' o ')];
        }
        return [null, "\"{$texto}\" no coincide con ninguna categoría del sistema"];
    }

    /** Ideas clave de un nombre de categoría, para comparar nombres escritos de distinta forma */
    private static function conceptos(string $texto): array
    {
        $n = self::normalizar($texto);
        $c = [];
        if (preg_match('/jubilad|juvilad|jubilacion/', $n)) $c[] = 'jubilado';
        if (preg_match('/comuner|comuna/', $n)) $c[] = 'comunero';
        if (preg_match('/ssc|seguro|seguridad|campes|afiliad/', $n)) $c[] = 'seguro';
        if (preg_match('/carga/', $n)) $c[] = 'cargas';
        return $c;
    }

    // ── Revisión de cada fila ───────────────────────────────────

    private function revisarFila(string $hoja, int $numero, \Closure $valor, string $nombre, array $infoHoja): array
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

        // Categoría: la de la fila; si no tiene, la de su hoja
        $categoria = null;
        $textoCategoria = $valor('categoria');
        if ($textoCategoria !== '') {
            [$categoria, $error] = $this->buscarCategoria($textoCategoria);
            if ($error) $problemas[] = $error;
        } elseif ($infoHoja['categoria']) {
            $categoria = $infoHoja['categoria'];
        } else {
            $problemas[] = $hoja !== ''
                ? "Falta la categoría: elígela para la hoja \"{$hoja}\"" . ($infoHoja['problema'] ? " ({$infoHoja['problema']})" : '')
                : 'Falta la categoría';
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
            } elseif (($edad = Carbon::parse($nacimiento)->age) < 18) {
                $avisos[] = 'La fecha de nacimiento (' . Carbon::parse($nacimiento)->format('d/m/Y') . ") indica {$edad} "
                    . ($edad === 1 ? 'año' : 'años') . ': revísala en el Excel o corrígela después en la ficha';
            }
        }
        $ingreso = $this->fechaIngresoDefecto;
        $ingresoDelArchivo = false;
        if (($t = $valor('fecha_ingreso')) !== '') {
            $f = self::fecha($t);
            if ($f && $f <= now()->toDateString() && $f >= '1950-01-01') {
                $ingreso = $f;
                $ingresoDelArchivo = true;
            } else {
                $avisos[] = "Fecha de ingreso no válida ({$t}): "
                    . ($ingreso ? 'se usa ' . Carbon::parse($ingreso)->format('d/m/Y') : 'se deja en blanco');
            }
        }

        // Género: M/F, Masculino/Femenino, Hombre/Mujer…
        $genero = null;
        if (($t = $valor('genero')) !== '') {
            $genero = self::genero($t);
            if (!$genero) $avisos[] = "Género no reconocido ({$t}): se deja en blanco";
        }

        // Lugar de nacimiento: "portoviejo" → "Portoviejo"
        $lugar = self::nombrePropio($valor('lugar_nacimiento')) ?: null;
        if ($lugar && mb_strlen($lugar) > 100) $lugar = mb_substr($lugar, 0, 100);

        $direccion = $valor('direccion');
        if (mb_strlen($direccion) > 250) {
            $direccion = mb_substr($direccion, 0, 250);
            $avisos[] = 'La dirección se recortó a 250 letras';
        }

        return [
            'hoja'      => $hoja,
            'fila'      => $numero,
            'estado'    => $problemas ? 'error' : 'nuevo',
            'problemas' => $problemas,
            'avisos'    => $avisos,
            'ingreso_del_archivo' => $ingresoDelArchivo,
            'datos'     => [
                'cedula'            => $cedula ?: $valor('cedula'),
                'nombres_completos' => $nombre,
                'id_categoria'      => $categoria?->id,
                'categoria'         => $categoria?->nombre_categoria ?? $textoCategoria,
                'telefono'          => $telefono,
                'direccion'         => $direccion ?: null,
                'correo_personal'   => $correo,
                'fecha_nacimiento'  => $nacimiento,
                'genero'            => $genero,
                'lugar_nacimiento'  => $lugar,
                'fecha_ingreso'     => $ingreso,
            ],
        ];
    }

    private static function ubicacion(string $hoja, int $fila): string
    {
        return $hoja !== '' ? "la hoja \"{$hoja}\", fila {$fila}" : "la fila {$fila}";
    }

    // ── Columnas ────────────────────────────────────────────────

    /** Busca la fila de títulos (entre las 10 primeras con contenido) y la posición de cada campo */
    private function detectarColumnas(array $filas): array
    {
        foreach (array_slice($filas, 0, 10, true) as $i => $celdas) {
            $columnas = [];
            foreach ($celdas as $col => $titulo) {
                $campo = self::campoDeTitulo((string) $titulo);
                if ($campo && !isset($columnas[$campo])) $columnas[$campo] = $col;
            }
            if (isset($columnas['cedula']) && (isset($columnas['nombres_completos']) || isset($columnas['apellidos']))) {
                if (!isset($columnas['nombres_completos'])) { // solo "Apellidos": se usa como nombre completo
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
        if ($t === '' || strlen($t) > 60) return null; // los títulos largos son frases, no encabezados
        $tiene = fn(string ...$palabras) => collect($palabras)->contains(fn($p) => str_contains($t, $p));

        return match (true) {
            $tiene('aportacion', 'observacion', 'firma')           => null, // datos que el sistema no guarda
            $tiene('genero', 'sexo')                               => 'genero',
            $tiene('lugar', 'procedencia', 'natural')              => 'lugar_nacimiento', // antes que "nacimiento" (fecha)
            $tiene('cedula', 'identificacion') || in_array($t, ['ci', 'cc', 'nci', 'noci', 'numeroci'], true) => 'cedula',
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

    public static function genero(string $valor): ?string
    {
        $n = self::normalizar($valor);
        return match (true) {
            in_array($n, ['m', 'masculino', 'masculuno', 'hombre', 'h', 'varon', 'v'], true) => 'Masculino',
            in_array($n, ['f', 'femenino', 'mujer'], true) => 'Femenino',
            default => null,
        };
    }

    /** Si el texto viene todo en minúsculas o todo en mayúsculas, lo deja como nombre propio */
    public static function nombrePropio(string $valor): string
    {
        $valor = trim(preg_replace('/s+/u', ' ', $valor));
        if ($valor === mb_strtolower($valor) || $valor === mb_strtoupper($valor)) {
            $valor = mb_convert_case(mb_strtolower($valor), MB_CASE_TITLE);
            $valor = preg_replace_callback('/ (De|Del|La|Las|Los|Y) /u', fn($m) => ' ' . mb_strtolower($m[1]) . ' ', $valor);
        }
        return $valor;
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

    /**
     * Fecha en los formatos que se usan en el Ecuador → Y-m-d.
     * Acepta: número de serie de Excel, 15/03/1970, 15-03-70, 1970-03-15, 26-jul-71, 27-sept-78, 15 de marzo de 1970.
     */
    public static function fecha(string $valor): ?string
    {
        $valor = trim($valor);
        if (preg_match('/^\d+(\.\d+)?$/', $valor) && (float) $valor > 1000 && (float) $valor < 80000) {
            return Carbon::create(1899, 12, 30)->addDays((int) $valor)->toDateString();
        }
        $valor = preg_replace('/[ T]\d{1,2}:\d{2}(:\d{2})?$/', '', $valor); // quita la hora

        if (preg_match('#^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$#', $valor, $m)) {
            [$d, $mes, $a] = [(int) $m[1], (int) $m[2], $m[3]];
        } elseif (preg_match('#^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$#', $valor, $m)) {
            [$a, $mes, $d] = [$m[1], (int) $m[2], (int) $m[3]];
        } elseif (preg_match('#^(\d{1,2})(?:\s+de\s+|[\s/.-]+)([a-záéíóú]+)\.?(?:\s+de\s+|\s+del\s+|[\s/.-]+)(\d{4}|\d{2})$#iu', $valor, $m)) {
            $clave = substr(self::normalizar($m[2]), 0, 3);
            if (!isset(self::MESES[$clave])) return null;
            [$d, $mes, $a] = [(int) $m[1], self::MESES[$clave], $m[3]];
        } else {
            return null;
        }

        $anio = (int) $a;
        if (strlen((string) $a) === 2) $anio += $anio > (int) now()->format('y') ? 1900 : 2000;
        return checkdate($mes, $d, $anio) ? sprintf('%04d-%02d-%02d', $anio, $mes, $d) : null;
    }
}
