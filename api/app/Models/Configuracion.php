<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

/** Datos de la organización editables desde la web (clave → valor) */
class Configuracion extends Model
{
    protected $table = 'configuraciones';
    protected $primaryKey = 'clave';
    public $incrementing = false;
    protected $keyType = 'string';
    protected $fillable = ['clave', 'valor'];

    /** Claves que cualquiera puede ver (app móvil, login, recibos) */
    public const PUBLICAS = [
        'org_nombre', 'org_sector', 'org_parroquia', 'org_direccion', 'org_telefono',
        'org_whatsapp', 'org_correo', 'org_horario',
        'pago_banco', 'pago_tipo_cuenta', 'pago_numero_cuenta', 'pago_beneficiario',
        'cuota_dia_vencimiento', 'cuota_vencimiento_modo', 'recibo_mensaje',
    ];

    /** Todas las claves como arreglo (con caché de 10 minutos) */
    public static function todas(): array
    {
        return Cache::remember('configuraciones', 600, fn() => static::pluck('valor', 'clave')->all());
    }

    public static function valor(string $clave, $defecto = null)
    {
        $v = static::todas()[$clave] ?? null;
        return ($v === null || $v === '') ? $defecto : $v;
    }

    public static function limpiarCache(): void
    {
        Cache::forget('configuraciones');
    }
}
