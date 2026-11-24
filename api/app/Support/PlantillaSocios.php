<?php

namespace App\Support;

use App\Models\CategoriaSocio;

/**
 * Genera la plantilla de Excel (.xlsx) para importar socios.
 * Las columnas de cédula y teléfono van en formato texto para que Excel no borre el cero inicial.
 * Una segunda hoja lista las categorías válidas.
 */
class PlantillaSocios
{
    private const COLUMNAS = [
        // [título, ancho, formato texto]
        ['Cédula', 14, true],
        ['Apellidos y nombres', 38, false],
        ['Categoría', 34, false],
        ['Teléfono', 14, true],
        ['Dirección', 30, false],
        ['Correo', 28, false],
        ['Fecha de nacimiento', 20, true],
        ['Fecha de ingreso', 18, true],
    ];

    public static function generar(): string
    {
        $categorias = CategoriaSocio::where('estado_activo', true)->orderBy('id')->get();

        // Hoja 1: Socios (títulos + filas vacías con formato texto donde corresponde)
        $cols = '';
        foreach (self::COLUMNAS as $i => [$titulo, $ancho, $texto]) {
            $n = $i + 1;
            $cols .= "<col min=\"{$n}\" max=\"{$n}\" width=\"{$ancho}\" customWidth=\"1\"" . ($texto ? ' style="1"' : '') . '/>';
        }
        $titulos = '';
        foreach (self::COLUMNAS as $i => [$titulo]) {
            $titulos .= self::celda(chr(65 + $i) . '1', $titulo, 2);
        }
        $hojaSocios = self::hoja(
            '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            . "<cols>{$cols}</cols><sheetData><row r=\"1\">{$titulos}</row></sheetData>"
        );

        // Hoja 2: Categorías
        $filas = '<row r="1">' . self::celda('A1', 'Categorías válidas (escribe el nombre tal cual)', 2) . self::celda('B1', 'Cuota mensual', 2) . '</row>';
        foreach ($categorias as $i => $c) {
            $r = $i + 2;
            $filas .= "<row r=\"{$r}\">" . self::celda("A{$r}", $c->nombre_categoria)
                . "<c r=\"B{$r}\" s=\"3\"><v>" . (float) $c->cuota_mensual . '</v></c></row>';
        }
        $r = $categorias->count() + 3;
        $filas .= "<row r=\"{$r}\">" . self::celda("A{$r}", 'Las fechas van como día/mes/año, por ejemplo 15/03/2020.') . '</row>';
        $hojaCategorias = self::hoja('<cols><col min="1" max="1" width="48" customWidth="1"/><col min="2" max="2" width="16" customWidth="1"/></cols>'
            . "<sheetData>{$filas}</sheetData>");

        $ruta = tempnam(sys_get_temp_dir(), 'plantilla');
        $zip = new \ZipArchive();
        $zip->open($ruta, \ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            . '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            . '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            . '</Types>');
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            . '</Relationships>');
        $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . '<sheets><sheet name="Socios" sheetId="1" r:id="rId1"/><sheet name="Categorías" sheetId="2" r:id="rId2"/></sheets></workbook>');
        $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            . '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>'
            . '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            . '</Relationships>');
        // Estilos: 0 normal, 1 texto (@), 2 título en negrita con fondo, 3 moneda
        $zip->addFromString('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts>'
            . '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
            . '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill></fills>'
            . '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
            . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            . '<cellXfs count="4">'
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            . '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
            . '<xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>'
            . '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
            . '</cellXfs></styleSheet>');
        $zip->addFromString('xl/worksheets/sheet1.xml', $hojaSocios);
        $zip->addFromString('xl/worksheets/sheet2.xml', $hojaCategorias);
        $zip->close();

        $contenido = file_get_contents($ruta);
        @unlink($ruta);
        return $contenido;
    }

    private static function hoja(string $contenido): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' . $contenido . '</worksheet>';
    }

    private static function celda(string $ref, string $texto, int $estilo = 0): string
    {
        $t = htmlspecialchars($texto, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        return "<c r=\"{$ref}\" t=\"inlineStr\"" . ($estilo ? " s=\"{$estilo}\"" : '') . "><is><t>{$t}</t></is></c>";
    }
}
