<?php

namespace App\Support;

use App\Models\CategoriaSocio;
use App\Models\HistorialCategoria;
use App\Models\Socio;
use Illuminate\Support\Facades\DB;

/**
 * Importa el padrón físico de la organización ("Cuadro de control de aportes"), tal cual está:
 *
 *   Hoja de activos:    N° | APELLIDOS Y NOMBRES | N° DE ENCUESTA | meses… | OBSERVACIÓN
 *   Hoja de jubilados:  N° | APELLIDOS Y NOMBRES | N° DE CARPETA  | meses… | OBSERVACIÓN
 *
 * - El N° de activos es el Nº de socio; el de jubilados, el Nº de jubilado (cada hoja tiene su numeración).
 * - Quien está en las dos hojas (pasó a jubilado) queda como UNA persona con los dos números.
 * - No trae cédula ni categoría: los activos quedan con la categoría "por confirmar" (sin cuotas hasta confirmarla);
 *   los jubilados van a la categoría de jubilados.
 * - La observación se guarda tal cual; solo FALLECIDO/A y RETIRADO/A cambian el estado.
 * - A los socios ya registrados (se reconocen por su número o por su nombre) solo se les completan los datos vacíos.
 */
class ImportadorPadron
{
    private const SIN_VALOR = ['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'HIJA', 'HIJO'];

    /** ¿El archivo tiene la forma del padrón? (columnas N°, nombres y encuesta o carpeta, sin cédula) */
    public static function esPadron(array $hojas): bool
    {
        foreach ($hojas as $hoja) {
            if (self::columnas($hoja['filas'])[0] !== null) return true;
        }
        return false;
    }

    public function revisar(array $hojas): array
    {
        $activos = $jubilados = [];
        $infoHojas = [];

        foreach ($hojas as ['nombre' => $nombreHoja, 'filas' => $filas]) {
            [$titulos, $col] = self::columnas($filas);
            if ($titulos === null) continue;

            $encabezado = implode(' ', array_map(fn($f) => implode(' ', $f), array_slice($filas, 0, max(1, $titulos), true)));
            $esJubilados = str_contains(ImportadorSocios::normalizar($nombreHoja . ' ' . $encabezado), 'jubilad')
                || (isset($col['carpeta']) && !isset($col['encuesta']));

            $vistos = [];
            $cuantas = 0;
            foreach ($filas as $i => $celdas) {
                if ($i <= $titulos) continue;
                $nombre = trim(preg_replace('/\s+/u', ' ', $celdas[$col['nombre']] ?? ''));
                if ($nombre === '') continue; // filas numeradas en blanco, reservadas para socios nuevos
                $cuantas++;

                $numero = trim($celdas[$col['numero']] ?? '');
                $numero = preg_match('/^\d+(\.0+)?$/', $numero) ? (int) $numero : null;
                $avisos = [];
                if ($numero !== null && isset($vistos[$numero])) {
                    $avisos[] = "El N° {$numero} está repetido en la hoja (también lo tiene {$vistos[$numero]}): queda sin número para asignárselo a mano";
                    $numero = null;
                } elseif ($numero !== null) {
                    $vistos[$numero] = $nombre;
                }

                $codigo = isset($col[$esJubilados ? 'carpeta' : 'encuesta']) ? preg_replace('/\.0+$/', '', trim($celdas[$col[$esJubilados ? 'carpeta' : 'encuesta']] ?? '')) : '';
                $registro = [
                    'hoja' => $nombreHoja, 'fila' => $i + 1, 'numero' => $numero, 'nombre' => $nombre,
                    'codigo' => preg_match('/^\d{1,20}$/', $codigo) ? $codigo : null,
                    'observacion' => isset($col['observacion']) ? (trim($celdas[$col['observacion']] ?? '') ?: null) : null,
                    'avisos' => $avisos, 'palabras' => self::palabras($nombre),
                ];
                $esJubilados ? $jubilados[] = $registro : $activos[] = $registro;
            }
            $infoHojas[] = ['nombre' => $nombreHoja, 'tipo' => $esJubilados ? 'jubilados' : 'activos', 'socios' => $cuantas];
        }

        if (!$infoHojas) {
            throw new \DomainException('No se reconoció el padrón: faltan las columnas N°, Apellidos y nombres y N° de encuesta (o de carpeta).');
        }

        // 1) Quien pasó a jubilado aparece en las dos hojas: se une en una sola persona
        $personas = [];
        $unidoA = [];
        foreach ($jubilados as $j => $jub) {
            [$idx, $tipo] = self::buscarUnico($jub['palabras'], $activos, fn($k) => !isset($unidoA[$k]));
            if ($idx !== null) {
                $unidoA[$idx] = $j;
                if ($tipo === 'parecido') {
                    $jubilados[$j]['avisos'][] = "Se unió con el N° {$activos[$idx]['numero']} de activos, \"{$activos[$idx]['nombre']}\": revisa que sea la misma persona";
                }
            }
        }
        foreach ($activos as $a => $act) {
            $personas[] = ['activo' => $act, 'jubilado' => isset($unidoA[$a]) ? $jubilados[$unidoA[$a]] : null];
        }
        $unidosJ = array_flip($unidoA);
        foreach ($jubilados as $j => $jub) {
            if (!isset($unidosJ[$j])) $personas[] = ['activo' => null, 'jubilado' => $jub];
        }

        // 2) Cada persona se compara con los socios ya registrados
        $categorias = CategoriaSocio::where('estado_activo', true)->orderBy('cuota_mensual')->get();
        $catJubilado = $categorias->first(fn($c) => str_contains(ImportadorSocios::normalizar($c->nombre_categoria), 'jubilad'));
        $catProvisional = $categorias->first(fn($c) => $c->id !== $catJubilado?->id);

        $existentes = Socio::with('categoria')->get();
        $porNumero = $existentes->whereNotNull('numero_socio')->keyBy('numero_socio');
        $porJubilado = $existentes->whereNotNull('numero_jubilado')->keyBy('numero_jubilado');
        $porAfiliacion = $existentes->whereNotNull('numero_afiliacion')->keyBy('numero_afiliacion');
        $listaExistentes = $existentes->map(fn($s) => ['id' => $s->id, 'palabras' => self::palabras($s->nombres_completos)])->all();
        $reclamados = [];
        $afiliacionesUsadas = [];

        $resultado = [];
        foreach ($personas as ['activo' => $a, 'jubilado' => $j]) {
            $avisos = array_merge($a['avisos'] ?? [], $j['avisos'] ?? []);
            $datos = [
                'nombres_completos' => ($a ?? $j)['nombre'],
                'numero_socio'      => $a['numero'] ?? null,
                'numero_afiliacion' => $a['codigo'] ?? null,
                'numero_jubilado'   => $j['numero'] ?? null,
                'numero_carpeta'    => $j['codigo'] ?? null,
                'observacion'       => self::unirObservaciones($a['observacion'] ?? null, $j['observacion'] ?? null),
            ];
            $estado = self::estadoDe($datos['observacion']);

            // ¿Ya registrado? Primero por número, luego por nombre
            $socio = ($datos['numero_socio'] !== null ? $porNumero->get($datos['numero_socio']) : null)
                ?? ($datos['numero_jubilado'] !== null ? $porJubilado->get($datos['numero_jubilado']) : null);
            if ($socio && !self::coinciden(self::palabras($socio->nombres_completos), self::palabras($datos['nombres_completos']))) {
                $avisos[] = "Su número ya lo tiene {$socio->nombres_completos} en el sistema: no se importa para no confundirlos";
                $resultado[] = self::fila('error', $a, $j, $datos, $estado, null, $avisos);
                continue;
            }
            if (!$socio) {
                [$idx, $tipo] = self::buscarUnico(self::palabras($datos['nombres_completos']), $listaExistentes, fn($k) => !isset($reclamados[$listaExistentes[$k]['id']]));
                if ($idx !== null) {
                    $socio = $existentes->firstWhere('id', $listaExistentes[$idx]['id']);
                    if ($tipo === 'parecido') $avisos[] = "Se reconoció como \"{$socio->nombres_completos}\", ya registrado: revisa que sea la misma persona";
                }
            }

            // Un Nº de afiliación solo puede pertenecer a una persona
            if ($datos['numero_afiliacion'] !== null) {
                $duenio = $porAfiliacion->get($datos['numero_afiliacion']);
                if (isset($afiliacionesUsadas[$datos['numero_afiliacion']]) || ($duenio && $duenio->id !== $socio?->id)) {
                    $avisos[] = "El N° de encuesta {$datos['numero_afiliacion']} ya pertenece a "
                        . ($afiliacionesUsadas[$datos['numero_afiliacion']] ?? $duenio->nombres_completos) . ': se deja en blanco';
                    $datos['numero_afiliacion'] = null;
                } else {
                    $afiliacionesUsadas[$datos['numero_afiliacion']] = $datos['nombres_completos'];
                }
            }

            if ($socio) {
                $reclamados[$socio->id] = true;
                $completar = array_keys(array_filter(
                    array_intersect_key($datos, array_flip(['numero_socio', 'numero_afiliacion', 'numero_jubilado', 'numero_carpeta', 'observacion'])),
                    fn($v, $campo) => $v !== null && ($socio->{$campo} === null || $socio->{$campo} === ''),
                    ARRAY_FILTER_USE_BOTH,
                ));
                if ($j && $catJubilado && $socio->id_categoria_actual !== $catJubilado->id) {
                    $avisos[] = "En el padrón está como jubilado, pero en el sistema tiene la categoría {$socio->categoria?->nombre_categoria}: cámbiala en su ficha si corresponde";
                }
                if ($estado !== 'Activo' && $socio->estado_actividad !== $estado) {
                    $avisos[] = "En el padrón figura como {$estado}; en el sistema está {$socio->estado_actividad}: cámbialo en su ficha si corresponde";
                }
                $resultado[] = self::fila('existente', $a, $j, $datos, $socio->estado_actividad, $socio, $avisos, $completar);
                continue;
            }

            $categoria = $j ? $catJubilado : $catProvisional;
            $datos['id_categoria'] = $categoria?->id;
            $datos['categoria'] = $j ? $categoria?->nombre_categoria : 'Por confirmar';
            $datos['categoria_por_confirmar'] = !$j;
            if (!$categoria) {
                $avisos[] = 'No hay una categoría disponible para registrarlo';
                $resultado[] = self::fila('error', $a, $j, $datos, $estado, null, $avisos);
                continue;
            }
            $resultado[] = self::fila('nuevo', $a, $j, $datos, $estado, null, $avisos);
        }

        $c = collect($resultado);
        return [
            'formato' => 'padron',
            'hojas'   => $infoHojas,
            'resumen' => [
                'personas'      => $c->count(),
                'nuevos'        => $c->where('estado', 'nuevo')->count(),
                'existentes'    => $c->where('estado', 'existente')->count(),
                'por_completar' => $c->filter(fn($f) => !empty($f['completar']))->count(),
                'errores'       => $c->where('estado', 'error')->count(),
                'unidos'        => count($unidoA),
                'jubilados'     => $c->where('estado', 'nuevo')->filter(fn($f) => $f['datos']['numero_jubilado'] !== null)->count(),
                'por_confirmar' => $c->where('estado', 'nuevo')->filter(fn($f) => $f['datos']['categoria_por_confirmar'] ?? false)->count(),
                'fallecidos'    => $c->where('estado', 'nuevo')->where('estado_actividad', 'Fallecido')->count(),
                'retirados'     => $c->where('estado', 'nuevo')->where('estado_actividad', 'Retirado')->count(),
                'con_avisos'    => $c->filter(fn($f) => $f['avisos'])->count(),
            ],
            'filas' => $resultado,
        ];
    }

    /** Crea los socios nuevos y completa los datos vacíos de los ya registrados */
    public function importar(array $revision): array
    {
        return DB::transaction(function () use ($revision) {
            $creados = $completados = 0;
            $hoy = now()->toDateString();

            foreach ($revision['filas'] as $f) {
                $d = $f['datos'];
                if ($f['estado'] === 'existente') {
                    $socio = Socio::find($f['id_socio']);
                    if (!$socio) continue;
                    $cambios = [];
                    foreach ($f['completar'] ?? [] as $campo) {
                        if (($socio->{$campo} === null || $socio->{$campo} === '') && !self::numeroOcupado($campo, $d[$campo], $socio->id)) {
                            $cambios[$campo] = $d[$campo];
                        }
                    }
                    if ($cambios) { $socio->update($cambios); $completados++; }
                    continue;
                }
                if ($f['estado'] !== 'nuevo') continue;

                foreach (['numero_socio', 'numero_afiliacion', 'numero_jubilado'] as $campo) {
                    if ($d[$campo] !== null && self::numeroOcupado($campo, $d[$campo])) $d[$campo] = null; // registrado mientras tanto
                }
                $socio = Socio::create([
                    'nombres_completos'       => $d['nombres_completos'],
                    'numero_socio'            => $d['numero_socio'],
                    'numero_afiliacion'       => $d['numero_afiliacion'],
                    'numero_jubilado'         => $d['numero_jubilado'],
                    'numero_carpeta'          => $d['numero_carpeta'],
                    'observacion'             => $d['observacion'],
                    'id_categoria_actual'     => $d['id_categoria'],
                    'categoria_por_confirmar' => $d['categoria_por_confirmar'],
                    'estado_actividad'        => $f['estado_actividad'],
                ]);
                HistorialCategoria::create([
                    'id_socio' => $socio->id, 'id_categoria' => $d['id_categoria'], 'fecha_inicio' => $hoy,
                    'motivo_cambio' => $d['categoria_por_confirmar']
                        ? 'Importado del padrón: categoría por confirmar'
                        : 'Importado del padrón de jubilados',
                ]);
                $creados++;
            }
            return ['creados' => $creados, 'completados' => $completados];
        });
    }

    // ── Apoyo ───────────────────────────────────────────────────

    private static function fila(string $estado, ?array $a, ?array $j, array $datos, string $estadoActividad, ?Socio $socio, array $avisos, array $completar = []): array
    {
        return [
            'estado'           => $estado,
            'ubicacion'        => implode(' · ', array_filter([
                $a ? "{$a['hoja']}, fila {$a['fila']}" : null,
                $j ? "{$j['hoja']}, fila {$j['fila']}" : null,
            ])),
            'datos'            => $datos,
            'estado_actividad' => $estadoActividad,
            'id_socio'         => $socio?->id,
            'registrado_como'  => $socio?->nombres_completos,
            'completar'        => $completar,
            'avisos'           => array_values(array_unique($avisos)),
        ];
    }

    /** Fila de títulos y posición de las columnas del padrón (entre las 10 primeras filas) */
    private static function columnas(array $filas): array
    {
        foreach (array_slice($filas, 0, 10, true) as $i => $celdas) {
            $col = [];
            foreach ($celdas as $k => $titulo) {
                $t = ImportadorSocios::normalizar((string) $titulo);
                $campo = match (true) {
                    in_array($t, ['n', 'no', 'nro', 'num', 'numero', 'nsocio', 'numerodesocio'], true) => 'numero',
                    str_contains($t, 'cedula')                                  => 'cedula',
                    str_contains($t, 'nombre') || str_contains($t, 'apellido') => 'nombre',
                    str_contains($t, 'encuesta') || str_contains($t, 'afiliacion') => 'encuesta',
                    str_contains($t, 'carpeta')                                 => 'carpeta',
                    str_contains($t, 'observacion')                             => 'observacion',
                    default => null,
                };
                if ($campo && !isset($col[$campo])) $col[$campo] = $k;
            }
            if (isset($col['numero'], $col['nombre']) && !isset($col['cedula']) && (isset($col['encuesta']) || isset($col['carpeta']))) {
                return [$i, $col];
            }
        }
        return [null, []];
    }

    /** Palabras de un nombre, sin tildes ni conectores ("Pico Macías de Teobaldo" → PICO MACIAS TEOBALDO) */
    private static function palabras(string $nombre): array
    {
        $n = strtr(mb_strtoupper($nombre), ['Á' => 'A', 'É' => 'E', 'Í' => 'I', 'Ó' => 'O', 'Ú' => 'U', 'Ü' => 'U', 'Ñ' => 'N']);
        $p = preg_split('/[^A-Z]+/', $n, -1, PREG_SPLIT_NO_EMPTY);
        return array_values(array_diff($p, self::SIN_VALOR));
    }

    /** Dos palabras son la misma si son iguales o difieren en una letra (GILSES/GILCES, MELQUIADES/MELQUIADEZ) */
    private static function mismaPalabra(string $a, string $b): bool
    {
        return $a === $b || (strlen($a) >= 5 && strlen($b) >= 5 && levenshtein($a, $b) <= 1);
    }

    /** 'exacto' si tienen las mismas palabras; 'parecido' si uno contiene al otro (≥ 3 palabras); null si no */
    private static function comparar(array $x, array $y): ?string
    {
        if (!$x || !$y || $x[0][0] !== $y[0][0] && count(array_intersect($x, $y)) === 0) return null; // descarte rápido
        $cubiertas = function (array $de, array $en): int {
            $n = 0;
            foreach ($de as $p) {
                foreach ($en as $q) {
                    if (self::mismaPalabra($p, $q)) { $n++; break; }
                }
            }
            return $n;
        };
        $enX = $cubiertas($x, $y);
        $enY = $cubiertas($y, $x);
        if ($enX === count($x) && $enY === count($y)) return 'exacto';
        if (min(count($x), count($y)) >= 3 && ($enX === count($x) || $enY === count($y))) return 'parecido';
        return null;
    }

    private static function coinciden(array $x, array $y): bool
    {
        return self::comparar($x, $y) !== null;
    }

    /** Busca una sola coincidencia (primero exacta, luego parecida); si hay varias, no elige ninguna */
    private static function buscarUnico(array $palabras, array $lista, \Closure $disponible): array
    {
        $exactos = $parecidos = [];
        foreach ($lista as $k => $item) {
            if (!$disponible($k)) continue;
            $t = self::comparar($palabras, $item['palabras']);
            if ($t === 'exacto') $exactos[] = $k;
            elseif ($t === 'parecido') $parecidos[] = $k;
        }
        if (count($exactos) === 1) return [$exactos[0], 'exacto'];
        if (!$exactos && count($parecidos) === 1) return [$parecidos[0], 'parecido'];
        return [null, null];
    }

    private static function unirObservaciones(?string $activo, ?string $jubilado): ?string
    {
        $partes = array_filter([$activo, $jubilado ? "Jubilados: {$jubilado}" : null]);
        return $partes ? mb_substr(implode(' · ', $partes), 0, 255) : null;
    }

    /** Solo FALLECIDO/A y RETIRADO/A tienen un significado claro; las demás letras se guardan como texto */
    private static function estadoDe(?string $observacion): string
    {
        $n = mb_strtoupper((string) $observacion);
        return match (true) {
            (bool) preg_match('/FALLECID/u', $n) => 'Fallecido',
            (bool) preg_match('/RETIRAD/u', $n)  => 'Retirado',
            default => 'Activo',
        };
    }

    private static function numeroOcupado(string $campo, $valor, ?int $excepto = null): bool
    {
        if (!in_array($campo, ['numero_socio', 'numero_afiliacion', 'numero_jubilado'], true) || $valor === null) return false;
        return Socio::where($campo, $valor)->when($excepto, fn($q) => $q->where('id', '!=', $excepto))->exists();
    }
}
