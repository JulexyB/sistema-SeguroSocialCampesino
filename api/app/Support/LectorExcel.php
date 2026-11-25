<?php

namespace App\Support;

/**
 * Lee todas las hojas de un Excel (.xlsx) o un archivo CSV y devuelve sus filas como texto.
 * No necesita librerías: un .xlsx es un ZIP con XML adentro.
 */
class LectorExcel
{
    public const MAX_FILAS = 3000;

    /**
     * @return array<int, array{nombre: string, filas: array<int, array<int, string>>}>
     *         Hojas visibles en orden. En "filas", el índice 0 es la fila 1 de Excel.
     */
    public static function leer(string $ruta, string $extension): array
    {
        return strtolower($extension) === 'xlsx'
            ? self::leerXlsx($ruta)
            : [['nombre' => '', 'filas' => self::leerCsv($ruta)]];
    }

    private static function leerXlsx(string $ruta): array
    {
        $zip = new \ZipArchive();
        if ($zip->open($ruta) !== true) {
            throw new \RuntimeException('No se pudo abrir el archivo. Asegúrate de que sea un Excel (.xlsx) válido.');
        }

        try {
            // Textos compartidos: Excel guarda cada texto una sola vez y las celdas lo referencian por número
            $textos = [];
            if (($xml = $zip->getFromName('xl/sharedStrings.xml')) !== false) {
                foreach (self::xml($xml)->si as $si) {
                    $textos[] = self::textoDe($si);
                }
            }

            $hojas = [];
            $total = 0;
            foreach (self::hojasDelLibro($zip) as ['nombre' => $nombre, 'ruta' => $rutaHoja]) {
                $contenido = $zip->getFromName($rutaHoja);
                if ($contenido === false) continue;
                $filas = self::filasDeHoja(self::xml($contenido), $textos, self::MAX_FILAS + 20 - $total);
                $total += count($filas);
                $hojas[] = ['nombre' => $nombre, 'filas' => $filas];
            }
            if (!$hojas) {
                throw new \RuntimeException('El archivo de Excel no tiene hojas con datos.');
            }
            return $hojas;
        } finally {
            $zip->close();
        }
    }

    private static function filasDeHoja(\SimpleXMLElement $hoja, array $textos, int $limite): array
    {
        $filas = [];
        $siguiente = 1;
        foreach ($hoja->sheetData->row as $row) {
            // Excel no guarda las filas vacías: se usa el número real de fila para no descuadrar
            $numero = isset($row['r']) ? (int) $row['r'] : $siguiente;
            $siguiente = $numero + 1;

            $fila = [];
            $col = 0;
            foreach ($row->c as $c) {
                $col = isset($c['r']) ? self::indiceColumna((string) $c['r']) : $col + 1;
                $valor = match ((string) $c['t']) {
                    's'         => $textos[(int) $c->v] ?? '',
                    'inlineStr' => self::textoDe($c->is),
                    'b'         => ((string) $c->v) === '1' ? 'VERDADERO' : 'FALSO',
                    default     => (string) $c->v,
                };
                $fila[$col] = trim(preg_replace('/\s+/u', ' ', $valor));
            }
            if (!array_filter($fila, fn($v) => $v !== '')) continue; // filas con solo bordes o formato

            $max = max(array_keys($fila));
            $filas[$numero - 1] = array_map(fn($i) => $fila[$i] ?? '', range(0, $max));
            if (count($filas) >= $limite) break;
        }
        return $filas;
    }

    /** Hojas visibles del libro, en el orden de las pestañas */
    private static function hojasDelLibro(\ZipArchive $zip): array
    {
        $libro = $zip->getFromName('xl/workbook.xml');
        $rels = $zip->getFromName('xl/_rels/workbook.xml.rels');
        if ($libro === false || $rels === false) {
            return [['nombre' => 'Hoja1', 'ruta' => 'xl/worksheets/sheet1.xml']];
        }

        $destinos = [];
        foreach (self::xml($rels)->Relationship as $r) {
            $destino = ltrim((string) $r['Target'], '/');
            $destinos[(string) $r['Id']] = str_starts_with($destino, 'xl/') ? $destino : 'xl/' . $destino;
        }

        $hojas = [];
        foreach (self::xml($libro)->sheets->sheet as $s) {
            if (in_array((string) $s['state'], ['hidden', 'veryHidden'], true)) continue;
            $rid = (string) $s->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id'];
            if (isset($destinos[$rid])) {
                $hojas[] = ['nombre' => trim((string) $s['name']), 'ruta' => $destinos[$rid]];
            }
        }
        return $hojas;
    }

    private static function xml(string $contenido): \SimpleXMLElement
    {
        $xml = simplexml_load_string($contenido, \SimpleXMLElement::class, LIBXML_NONET | LIBXML_COMPACT);
        if ($xml === false) {
            throw new \RuntimeException('El archivo de Excel está dañado o no se puede leer.');
        }
        return $xml;
    }

    /** Texto de una celda (puede venir en partes con distinto formato: <r><t>…</t></r>) */
    private static function textoDe(?\SimpleXMLElement $nodo): string
    {
        if (!$nodo) return '';
        if (isset($nodo->t)) return (string) $nodo->t;
        $texto = '';
        foreach ($nodo->r as $r) $texto .= (string) $r->t;
        return $texto;
    }

    /** "C7" → 2 */
    private static function indiceColumna(string $ref): int
    {
        $letras = preg_replace('/\d+/', '', strtoupper($ref));
        $n = 0;
        foreach (str_split($letras) as $l) $n = $n * 26 + (ord($l) - 64);
        return max(0, $n - 1);
    }

    private static function leerCsv(string $ruta): array
    {
        $contenido = file_get_contents($ruta);
        $contenido = preg_replace('/^\xEF\xBB\xBF/', '', $contenido); // BOM
        if (!mb_check_encoding($contenido, 'UTF-8')) {
            // Excel en Windows guarda los CSV en "ANSI": se convierten para no perder tildes ni la ñ
            $contenido = mb_convert_encoding($contenido, 'UTF-8', 'Windows-1252');
        }

        $primera = strtok($contenido, "\n");
        $separador = substr_count($primera, ';') >= substr_count($primera, ',') ? ';' : ',';

        $flujo = fopen('php://temp', 'r+');
        fwrite($flujo, $contenido);
        rewind($flujo);
        $filas = [];
        $numero = 0;
        while (($fila = fgetcsv($flujo, 0, $separador, '"', '')) !== false) {
            $fila = array_map(fn($v) => trim((string) $v), $fila);
            if (array_filter($fila, fn($v) => $v !== '')) $filas[$numero] = $fila;
            $numero++;
            if (count($filas) > self::MAX_FILAS + 1) break;
        }
        fclose($flujo);
        return $filas;
    }
}
