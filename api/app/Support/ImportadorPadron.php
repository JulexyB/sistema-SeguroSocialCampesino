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
                $textoValor = isset($col['valor']) ? trim($celdas[$col['valor']] ?? '') : '';
                $valor = self::valor($textoValor);
                if ($textoValor !== '' && $valor === null) {
                    $avisos[] = "No se entiende el valor que paga (\"{$textoValor}\"): queda por confirmar";
                }
                $registro = [
                    'hoja' => $nombreHoja, 'fila' => $i + 1, 'numero' => $numero, 'nombre' => $nombre,
                    'codigo' => preg_match('/^\d{1,20}$/', $codigo) ? $codigo : null,
                    'observacion' => isset($col['observacion']) ? (trim($celdas[$col['observacion']] ?? '') ?: null) : null,
                    'nota' => isset($col['nota']) ? (trim($celdas[$col['nota']] ?? '') ?: null) : null,
                    'valor' => $valor,
                    'color' => isset($col['color']) ? self::color($celdas[$col['color']] ?? '') : null,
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
        // La hoja de activos es de quienes pagan $5,75 (Comuneros y Seguridad Social)
        $catSeguro = $categorias->first(fn($c) => str_contains($n = ImportadorSocios::normalizar($c->nombre_categoria), 'comuner') && str_contains($n, 'segur'));
        // La otra hoja mezcla a quienes pagan $2 (Comuneros) y $1,75 (jubilados): si la columna
        // "Valor que paga" lo indica, va a la categoría de ese valor; si está vacía, queda por confirmar
        $catProvisional = $catJubilado ?? $categorias->first();
        $categoriaDeValor = function (?float $valor) use ($categorias) {
            if ($valor === null) return null;
            $conEseValor = $categorias->filter(fn($c) => abs((float) $c->cuota_mensual - $valor) < 0.001);
            return $conEseValor->count() === 1 ? $conEseValor->first() : null;
        };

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
                // Si está en las dos hojas, queda el nombre más completo ("ALCIVAR CAMPOS EFREN" → "... EFREN EUDORO")
                'nombres_completos' => ($a && $j && count($j['palabras']) > count($a['palabras'])) ? $j['nombre'] : ($a ?? $j)['nombre'],
                'numero_socio'      => $a['numero'] ?? null,
                'numero_afiliacion' => $a['codigo'] ?? null,
                'numero_jubilado'   => $j['numero'] ?? null,
                'numero_carpeta'    => $j['codigo'] ?? null,
                'observacion'       => self::unirObservaciones($a['observacion'] ?? null,
                    implode(' · ', array_filter([$j['observacion'] ?? null, $j['nota'] ?? null])) ?: null),
                // Color con que aparece en el listado físico (el de la hoja más reciente manda)
                'color_listado'     => $j['color'] ?? $a['color'] ?? null,
            ];
            // La observación de la hoja de jubilados es la más reciente; si no está ahí, vale la de activos.
            // La nota (lo anotado en el cuaderno de pagos) también cuenta: "Fallecida", "Se retira"…
            $codigoA = self::codigo($a['observacion'] ?? null);
            $codigoJ = self::codigo($j['observacion'] ?? null) ?? self::codigo($j['nota'] ?? null);
            $valor = $j['valor'] ?? null;
            $catDelValor = $categoriaDeValor($valor);
            if ($valor !== null && !$catDelValor) {
                $avisos[] = 'Ninguna categoría tiene la cuota de $' . number_format($valor, 2, ',', '') . ': queda por confirmar';
            }
            $estado = self::estadoDe($j ? $codigoJ : $codigoA);
            if (!$j && $codigoA === 'A') {
                $avisos[] = 'Tiene la letra "A" en la observación, cuyo significado aún no está confirmado: se registra como activo';
            }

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
                    array_intersect_key($datos, array_flip(['numero_socio', 'numero_afiliacion', 'numero_jubilado', 'numero_carpeta', 'observacion', 'color_listado'])),
                    fn($v, $campo) => $v !== null && ($socio->{$campo} === null || $socio->{$campo} === ''),
                    ARRAY_FILTER_USE_BOTH,
                ));
                if ($catDelValor && $socio->id_categoria_actual !== $catDelValor->id) {
                    $avisos[] = 'En el cuaderno paga $' . number_format($valor, 2, ',', '') . " ({$catDelValor->nombre_categoria}), pero en el sistema tiene la categoría {$socio->categoria?->nombre_categoria}: cámbiala en su ficha si corresponde";
                } elseif (!$catDelValor && $j && $catSeguro && $socio->id_categoria_actual === $catSeguro->id) {
                    $avisos[] = "Está en la hoja de quienes pagan \$2 o \$1,75, pero en el sistema tiene la categoría {$socio->categoria?->nombre_categoria}: cámbiala en su ficha si corresponde";
                } elseif (!$j && $catSeguro && $socio->id_categoria_actual !== $catSeguro->id && $estado === 'Activo' && $codigoA !== 'jubilado') {
                    $avisos[] = "Está en la hoja de quienes pagan \$5,75, pero en el sistema tiene la categoría {$socio->categoria?->nombre_categoria}: cámbiala en su ficha si corresponde";
                }
                if ($estado !== 'Activo' && $socio->estado_actividad !== $estado) {
                    $avisos[] = "En el padrón figura como {$estado}; en el sistema está {$socio->estado_actividad}: cámbialo en su ficha si corresponde";
                }
                $resultado[] = self::fila('existente', $a, $j, $datos, $socio->estado_actividad, $socio, $avisos, $completar);
                continue;
            }

            // Categoría: la hoja de activos paga $5,75; la otra hoja ($2 o $1,75) queda por confirmar,
            // igual que quien figura como jubilado en activos pero no aparece en la otra hoja
            $porConfirmar = ($j !== null && !$catDelValor) || (!$j && $codigoA === 'jubilado');
            if (!$j && $codigoA === 'jubilado') {
                $avisos[] = 'En activos figura como jubilado (J.P.), pero no aparece en la hoja de jubilados: confirma su categoría';
            }
            $categoria = $porConfirmar ? $catProvisional : ($catDelValor ?? $catSeguro);
            $datos['id_categoria'] = $categoria?->id;
            $datos['categoria'] = $porConfirmar ? 'Por confirmar' : $categoria?->nombre_categoria;
            $datos['categoria_por_confirmar'] = $porConfirmar;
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
                'cuota_575'     => $c->where('estado', 'nuevo')->where('estado_actividad', 'Activo')->filter(fn($f) => !($f['datos']['categoria_por_confirmar'] ?? true) && ($f['datos']['id_categoria'] ?? null) === $catSeguro?->id)->count(),
                'por_categoria' => $c->where('estado', 'nuevo')->groupBy(fn($f) => ($f['datos']['categoria_por_confirmar'] ?? false) ? 'Por confirmar' : $f['datos']['categoria'])
                    ->map->count()->all(),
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
                    'color_listado'           => $d['color_listado'] ?? null,
                    'id_categoria_actual'     => $d['id_categoria'],
                    'categoria_por_confirmar' => $d['categoria_por_confirmar'],
                    'estado_actividad'        => $f['estado_actividad'],
                ]);
                HistorialCategoria::create([
                    'id_socio' => $socio->id, 'id_categoria' => $d['id_categoria'], 'fecha_inicio' => $hoy,
                    'motivo_cambio' => $d['categoria_por_confirmar']
                        ? 'Importado del padrón: categoría por confirmar'
                        : ($d['numero_jubilado'] !== null ? 'Importado del padrón: valor que paga según el cuaderno' : 'Importado del padrón de activos'),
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
                    str_contains($t, 'valor') || str_contains($t, 'paga')       => 'valor',
                    str_starts_with($t, 'nota')                                 => 'nota',
                    str_starts_with($t, 'color')                                => 'color',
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

    /** Color del listado: amarillo (o naranja/anaranjado, como se ve resaltado) o rojo; otro valor → null */
    private static function color(string $texto): ?string
    {
        $t = ImportadorSocios::normalizar($texto);
        return match (true) {
            str_contains($t, 'amarill') || str_contains($t, 'naranj') => 'amarillo',
            str_contains($t, 'roj')                                     => 'rojo',
            default => null,
        };
    }

    /** "2", "2,00", "$ 1.75" → 2.0 / 1.75; vacío o texto → null */
    private static function valor(string $texto): ?float
    {
        $t = str_replace([',', '$', ' '], ['.', '', ''], $texto);
        return preg_match('/^\d+(\.\d+)?$/', $t) && (float) $t > 0 ? round((float) $t, 2) : null;
    }

    private static function unirObservaciones(?string $activo, ?string $jubilado): ?string
    {
        $partes = array_filter([$activo, $jubilado ? "Jubilados: {$jubilado}" : null]);
        return $partes ? mb_substr(implode(' · ', $partes), 0, 255) : null;
    }

    /**
     * Significado de la observación, según la Directiva:
     *   F / FALLECIDO → fallecido · RETIRADO / R.I. → retirado · E / EGRESADO → egresado (lo sacaron)
     *   J / J.P. → jubilado · A → aún sin confirmar. Las fechas solas no cambian nada.
     */
    private static function codigo(?string $observacion): ?string
    {
        $n = mb_strtoupper(trim((string) $observacion));
        if ($n === '') return null;
        return match (true) {
            (bool) preg_match('/FALLEC|^F\b/u', $n)              => 'fallecido',
            (bool) preg_match('/RETIRAD|R\.\s?I\b|^R\b|^R\./u', $n) => 'retirado',
            (bool) preg_match('/EGRESAD|^E\b|^E\./u', $n)        => 'egresado',
            (bool) preg_match('/JUBILAD|J\.?\s?P|^J\b|^J\./u', $n) => 'jubilado',
            (bool) preg_match('/^A\b|^A\./u', $n)                => 'A',
            default => null,
        };
    }

    /** Fallecido y retirado se registran así; a quien egresó (lo sacaron) se lo registra como retirado */
    private static function estadoDe(?string $codigo): string
    {
        return match ($codigo) {
            'fallecido'             => 'Fallecido',
            'retirado', 'egresado'  => 'Retirado',
            default                 => 'Activo',
        };
    }

    private static function numeroOcupado(string $campo, $valor, ?int $excepto = null): bool
    {
        if (!in_array($campo, ['numero_socio', 'numero_afiliacion', 'numero_jubilado'], true) || $valor === null) return false;
        return Socio::where($campo, $valor)->when($excepto, fn($q) => $q->where('id', '!=', $excepto))->exists();
    }
}
