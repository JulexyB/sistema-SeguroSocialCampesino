<?php

namespace App\Support;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;

/**
 * Copias de seguridad de la base de datos PostgreSQL con pg_dump.
 * Formato "custom" (comprimido). Para restaurar:
 *   pg_restore -h localhost -U postgres -d ssc_estancia_vieja --clean --if-exists ARCHIVO.dump
 */
class Respaldo
{
    public static function carpeta(): string
    {
        $dir = storage_path('app/respaldos');
        File::ensureDirectoryExists($dir);
        return $dir;
    }

    /** Ruta de pg_dump: variable PG_DUMP_PATH, o búsqueda en las carpetas habituales de PostgreSQL */
    public static function pgDump(): string
    {
        if ($ruta = config('respaldos.pg_dump')) return $ruta;
        $candidatos = array_merge(
            glob('C:\\Program Files\\PostgreSQL\\*\\bin\\pg_dump.exe') ?: [],
            ['/usr/bin/pg_dump', '/usr/local/bin/pg_dump']
        );
        rsort($candidatos); // la versión más reciente primero
        foreach ($candidatos as $c) {
            if (is_file($c)) return $c;
        }
        return 'pg_dump'; // que lo resuelva el PATH
    }

    /** Crea un respaldo y devuelve sus datos. Lanza excepción si falla. */
    public static function crear(string $origen = 'manual'): array
    {
        $db = config('database.connections.' . config('database.default'));
        if (($db['driver'] ?? '') !== 'pgsql') {
            throw new \RuntimeException('Los respaldos automáticos solo están disponibles para PostgreSQL.');
        }

        $nombre = 'respaldo-' . now()->format('Y-m-d_His') . "-{$origen}.dump";
        $ruta = self::carpeta() . DIRECTORY_SEPARATOR . $nombre;

        $resultado = Process::timeout(300)
            ->env(['PGPASSWORD' => (string) $db['password']])
            ->run([
                self::pgDump(),
                '-h', $db['host'], '-p', (string) $db['port'], '-U', $db['username'],
                '-F', 'c', '--no-owner', '-f', $ruta, $db['database'],
            ]);

        if (!$resultado->successful() || !is_file($ruta) || filesize($ruta) === 0) {
            @unlink($ruta);
            throw new \RuntimeException('pg_dump falló: ' . trim($resultado->errorOutput() ?: 'sin detalle'));
        }

        self::limpiarAntiguos();
        return self::info($ruta);
    }

    /** Conserva solo los N respaldos más recientes (RESPALDOS_CONSERVAR, por defecto 30) */
    public static function limpiarAntiguos(): void
    {
        $conservar = max(3, (int) config('respaldos.conservar'));
        $archivos = self::listar();
        foreach (array_slice($archivos, $conservar) as $a) {
            @unlink(self::carpeta() . DIRECTORY_SEPARATOR . $a['nombre']);
        }
    }

    public static function listar(): array
    {
        $archivos = glob(self::carpeta() . DIRECTORY_SEPARATOR . 'respaldo-*.dump') ?: [];
        $lista = array_map([self::class, 'info'], $archivos);
        usort($lista, fn($a, $b) => strcmp($b['nombre'], $a['nombre']));
        return $lista;
    }

    public static function info(string $ruta): array
    {
        return [
            'nombre' => basename($ruta),
            'bytes'  => filesize($ruta),
            'fecha'  => date('Y-m-d H:i:s', filemtime($ruta)),
            'origen' => str_contains(basename($ruta), '-automatico') ? 'Automático' : 'Manual',
        ];
    }

    /** Ruta segura de un respaldo por nombre (evita acceder a otros archivos) */
    public static function ruta(string $nombre): ?string
    {
        if (!preg_match('/^respaldo-[\w\-]+\.dump$/', $nombre)) return null;
        $ruta = self::carpeta() . DIRECTORY_SEPARATOR . $nombre;
        return is_file($ruta) ? $ruta : null;
    }
}
