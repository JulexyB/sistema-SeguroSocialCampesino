<?php

namespace App\Support;

/**
 * Lee la primera hoja de un Excel (.xlsx) o un archivo CSV y devuelve sus filas
 * como arreglos de texto. No necesita librerías: un .xlsx es un ZIP con XML adentro.
 */
class LectorExcel
{
    public const MAX_FILAS = 3000;

    /** @return array<int, array<int, string>> filas (cada una con sus celdas, empezando en la columna 0) */
    public static function leer(string $ruta, string $extension): array
    {
        $filas = strtolower($extension) === 'xlsx' ? self::leerXlsx($ruta) : self::leerCsv($ruta);
        return $filas; // los lectores se detienen poco después de MAX_FILAS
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

            $hoja = $zip->getFromName(self::rutaPrimeraHoja($zip));
            if ($hoja === false) {
                throw new \RuntimeException('El archivo de Excel no tiene hojas con datos.');
            }

            $filas = [];
            foreach (self::xml($hoja)->sheetData->row as $row) {
                $fila = [];
                foreach ($row->c as $c) {
                    $col = self::indiceColumna((string) $c['r']);
                    $tipo = (string) $c['t'];
                    $valor = match ($tipo) {
                        's'         => $textos[(int) $c->v] ?? '',
                        'inlineStr' => self::textoDe($c->is),
                        'b'         => ((string) $c->v) === '1' ? 'VERDADERO' : 'FALSO',
                        default     => (string) $c->v,
                    };
                    $fila[$col] = trim($valor);
                }
                if ($fila) {
                    $max = max(array_keys($fila));
                    $filas[] = array_map(fn($i) => $fila[$i] ?? '', range(0, $max));
                } else {
                    $filas[] = [];
                }
                if (count($filas) > self::MAX_FILAS + 1) break;
            }
            return $filas;
        } finally {
            $zip->close();
        }
    }

    /** Ruta de la primera hoja según el libro (no siempre es sheet1.xml) */
    private static function rutaPrimeraHoja(\ZipArchive $zip): string
    {
        $libro = $zip->getFromName('xl/workbook.xml');
        $rels = $zip->getFromName('xl/_rels/workbook.xml.rels');
        if ($libro !== false && $rels !== false) {
            $wb = self::xml($libro);
            $hoja = $wb->sheets->sheet[0] ?? null;
            $rid = $hoja?->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id'] ?? null;
            if ($rid) {
                foreach (self::xml($rels)->Relationship as $r) {
                    if ((string) $r['Id'] === (string) $rid) {
                        $destino = ltrim((string) $r['Target'], '/');
                        return str_starts_with($destino, 'xl/') ? $destino : 'xl/' . $destino;
                    }
                }
            }
        }
        return 'xl/worksheets/sheet1.xml';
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
        while (($fila = fgetcsv($flujo, 0, $separador, '"', '')) !== false) {
            $filas[] = array_map(fn($v) => trim((string) $v), $fila);
            if (count($filas) > self::MAX_FILAS + 1) break;
        }
        fclose($flujo);
        return $filas;
    }
}
