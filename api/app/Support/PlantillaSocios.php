<?php

namespace App\Support;

use App\Models\CategoriaSocio;
use App\Models\Configuracion;

/**
 * Plantilla de Excel (.xlsx) para importar socios, con el mismo estilo que usa la organización:
 * una hoja de instrucciones y luego una hoja por categoría, con su aportación mensual en el título.
 * Cédula, teléfono y fechas van en formato texto para que Excel no borre el cero inicial ni cambie las fechas.
 */
class PlantillaSocios
{
    private const COLUMNAS = [
        // [título, ancho, formato texto]
        ['Nº Cédula', 14, true],
        ['Nombres y apellidos', 40, false],
        ['Fecha de nacimiento', 16, true],
        ['Género', 13, false],
        ['Lugar de nacimiento', 20, false],
        ['Teléfono', 14, true],
        ['Correo', 28, false],
        ['Dirección', 30, false],
        ['Fecha de ingreso', 16, true],
    ];

    private const FILAS_CON_FORMATO = 300;

    // Estilos (índices de cellXfs)
    private const NORMAL = 0, TEXTO = 1, ENCABEZADO = 2, MONEDA = 3, TITULO = 4, NOTA = 5, BORDE_TEXTO = 6, BORDE = 7, SUBTITULO = 8;

    public static function generar(): string
    {
        $categorias = CategoriaSocio::where('estado_activo', true)->orderBy('id')->get();
        $org = Configuracion::valor('org_nombre', 'Seguro Social Campesino');

        $hojas = [['Instrucciones', self::hojaInstrucciones($categorias, $org)]];
        $usados = ['instrucciones' => true];
        foreach ($categorias as $c) {
            $hojas[] = [self::nombreHoja($c->nombre_categoria, $usados), self::hojaCategoria($c)];
        }

        return self::empaquetar($hojas);
    }

    // ── Hojas ───────────────────────────────────────────────────

    private static function hojaInstrucciones($categorias, string $org): string
    {
        $filas = [];
        $filas[] = [self::celda('A1', 'IMPORTAR SOCIOS — ' . mb_strtoupper($org), self::TITULO)];
        $filas[] = [self::celda('A2', 'Llena una hoja por categoría (las pestañas de abajo). Cada fila es un socio.', self::NOTA)];
        $pasos = [
            '1. Escribe la cédula con sus 10 dígitos (si empieza con 0, déjalo).',
            '2. Nombres y apellidos completos.',
            '3. Fechas como día/mes/año, por ejemplo 15/03/1970. Si no sabes la fecha de ingreso, déjala vacía.',
            '4. Género: elige Masculino o Femenino en la lista (también vale escribir M o F).',
            '5. Lugar de nacimiento, teléfono, correo y dirección son opcionales.',
            '6. En el sistema: Socios → Importar → elige este archivo y revisa antes de guardar.',
        ];
        foreach ($pasos as $i => $p) $filas[] = [self::celda('A' . ($i + 3), $p)];

        $r = count($filas) + 2;
        $filas[$r - 1] = [self::celda("A{$r}", 'Categoría', self::ENCABEZADO), self::celda("B{$r}", 'Aportación mensual', self::ENCABEZADO)];
        foreach ($categorias as $c) {
            $r++;
            $filas[$r - 1] = [
                self::celda("A{$r}", $c->nombre_categoria, self::BORDE),
                "<c r=\"B{$r}\" s=\"" . self::MONEDA . '"><v>' . (float) $c->cuota_mensual . '</v></c>',
            ];
        }

        return self::hoja(
            '<cols><col min="1" max="1" width="62" customWidth="1"/><col min="2" max="2" width="20" customWidth="1"/></cols>',
            $filas
        );
    }

    private static function hojaCategoria(CategoriaSocio $c): string
    {
        $ultima = chr(64 + count(self::COLUMNAS));
        $cuota = number_format((float) $c->cuota_mensual, 2);
        $filas = [
            [self::celda('A1', 'CATEGORÍA: ' . $c->nombre_categoria . ' · APORTACIÓN MENSUAL $' . $cuota, self::TITULO)],
            [self::celda('A2', 'Una fila por socio · Fechas como día/mes/año (15/03/1970) · No cambies los títulos de la fila 3', self::SUBTITULO)],
        ];

        $titulos = [];
        foreach (self::COLUMNAS as $i => [$titulo]) $titulos[] = self::celda(chr(65 + $i) . '3', $titulo, self::ENCABEZADO);
        $filas[] = $titulos;

        // Filas vacías con bordes y formato texto donde corresponde (como el formato de la organización)
        for ($r = 4; $r < 4 + self::FILAS_CON_FORMATO; $r++) {
            $celdas = [];
            foreach (self::COLUMNAS as $i => [, , $texto]) {
                $celdas[] = '<c r="' . chr(65 + $i) . $r . '" s="' . ($texto ? self::BORDE_TEXTO : self::BORDE) . '"/>';
            }
            $filas[] = $celdas;
        }

        $cols = '';
        foreach (self::COLUMNAS as $i => [, $ancho, $texto]) {
            $n = $i + 1;
            $cols .= "<col min=\"{$n}\" max=\"{$n}\" width=\"{$ancho}\" customWidth=\"1\"" . ($texto ? ' style="' . self::TEXTO . '"' : '') . '/>';
        }

        return self::hoja(
            '<sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            . "<cols>{$cols}</cols>",
            $filas,
            "<mergeCells count=\"2\"><mergeCell ref=\"A1:{$ultima}1\"/><mergeCell ref=\"A2:{$ultima}2\"/></mergeCells>"
            . self::listaGenero(),
            [1 => 24, 3 => 32]
        );
    }

    /** Lista desplegable Masculino/Femenino en la columna Género */
    private static function listaGenero(): string
    {
        $col = chr(65 + array_search('Género', array_column(self::COLUMNAS, 0), true));
        $fin = 3 + self::FILAS_CON_FORMATO;
        return '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" '
            . 'errorTitle="Género" error="Elige Masculino o Femenino" '
            . "sqref=\"{$col}4:{$col}{$fin}\"><formula1>\"Masculino,Femenino\"</formula1></dataValidation></dataValidations>";
    }

    /** Nombre de pestaña válido para Excel: máximo 31 letras, sin []:*?/\ y sin repetir */
    private static function nombreHoja(string $nombre, array &$usados): string
    {
        $base = trim(mb_substr(str_replace(['[', ']', ':', '*', '?', '/', '\\'], ' ', $nombre), 0, 31));
        $final = $base;
        for ($i = 2; isset($usados[mb_strtolower($final)]); $i++) {
            $final = mb_substr($base, 0, 31 - strlen(" ({$i})")) . " ({$i})";
        }
        $usados[mb_strtolower($final)] = true;
        return $final;
    }

    // ── XML ─────────────────────────────────────────────────────

    private static function hoja(string $antes, array $filas, string $despues = '', array $altos = []): string
    {
        $xml = '';
        ksort($filas);
        foreach ($filas as $i => $celdas) {
            $r = $i + 1;
            $alto = isset($altos[$r]) ? " ht=\"{$altos[$r]}\" customHeight=\"1\"" : '';
            $xml .= "<row r=\"{$r}\"{$alto}>" . implode('', $celdas) . '</row>';
        }
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . $antes . "<sheetData>{$xml}</sheetData>" . $despues . '</worksheet>';
    }

    private static function celda(string $ref, string $texto, int $estilo = self::NORMAL): string
    {
        $t = htmlspecialchars($texto, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        return "<c r=\"{$ref}\" t=\"inlineStr\"" . ($estilo ? " s=\"{$estilo}\"" : '') . "><is><t>{$t}</t></is></c>";
    }

    private static function empaquetar(array $hojas): string
    {
        $ct = '';
        $sheets = '';
        $rels = '';
        foreach ($hojas as $i => [$nombre]) {
            $n = $i + 1;
            $ct .= "<Override PartName=\"/xl/worksheets/sheet{$n}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
            $sheets .= '<sheet name="' . htmlspecialchars($nombre, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "\" sheetId=\"{$n}\" r:id=\"rId{$n}\"/>";
            $rels .= "<Relationship Id=\"rId{$n}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet{$n}.xml\"/>";
        }
        $idEstilos = count($hojas) + 1;

        $ruta = tempnam(sys_get_temp_dir(), 'plantilla');
        $zip = new \ZipArchive();
        $zip->open($ruta, \ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            . $ct . '</Types>');
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            . '</Relationships>');
        $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . '<bookViews><workbookView activeTab="1"/></bookViews>'
            . "<sheets>{$sheets}</sheets></workbook>");
        $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' . $rels
            . "<Relationship Id=\"rId{$idEstilos}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>"
            . '</Relationships>');
        $zip->addFromString('xl/styles.xml', self::estilos());
        foreach ($hojas as $i => [, $contenido]) {
            $zip->addFromString('xl/worksheets/sheet' . ($i + 1) . '.xml', $contenido);
        }
        $zip->close();

        $contenido = file_get_contents($ruta);
        @unlink($ruta);
        return $contenido;
    }

    /** 0 normal · 1 texto · 2 encabezado · 3 moneda · 4 título · 5 nota · 6 celda con borde (texto) · 7 celda con borde · 8 subtítulo */
    private static function estilos(): string
    {
        $borde = 'borderId="1" applyBorder="1"';
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts>'
            . '<fonts count="5">'
            . '<font><sz val="11"/><name val="Calibri"/></font>'
            . '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
            . '<font><b/><sz val="13"/><color rgb="FF0A2540"/><name val="Calibri"/></font>'
            . '<font><i/><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/></font>'
            . '<font><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/></font>'
            . '</fonts>'
            . '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FFE6EEFF"/><bgColor indexed="64"/></patternFill></fill></fills>'
            . '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
            . '<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right>'
            . '<top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border></borders>'
            . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            . '<cellXfs count="9">'
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            . '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
            . '<xf numFmtId="49" fontId="1" fillId="2" ' . $borde . ' xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
            . '<xf numFmtId="164" fontId="0" fillId="0" ' . $borde . ' xfId="0" applyNumberFormat="1"/>'
            . '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
            . '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            . '<xf numFmtId="49" fontId="0" fillId="0" ' . $borde . ' xfId="0" applyNumberFormat="1"/>'
            . '<xf numFmtId="0" fontId="0" fillId="0" ' . $borde . ' xfId="0"/>'
            . '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center"/></xf>'
            . '</cellXfs></styleSheet>';
    }
}
