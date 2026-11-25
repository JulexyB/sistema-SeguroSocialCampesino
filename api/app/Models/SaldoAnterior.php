<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Deuda que el socio traía antes de usar el sistema (según el cuaderno) */
class SaldoAnterior extends Model
{
    protected $table = 'saldos_anteriores';
    protected $fillable = [
        'id_socio', 'monto_original', 'saldo_pendiente', 'descripcion', 'fecha_corte',
        'estado', 'id_usuario_registra', 'motivo_anulacion',
    ];

    protected $casts = [
        'monto_original'  => 'decimal:2',
        'saldo_pendiente' => 'decimal:2',
        'fecha_corte'     => 'date:Y-m-d',
    ];

    protected $appends = ['id_saldo_anterior', 'abonado'];

    public const VIGENTES = ['Pendiente', 'Parcial'];

    public function getIdSaldoAnteriorAttribute()
    {
        return $this->id;
    }

    /** Lo que ya se ha cobrado de este saldo */
    public function getAbonadoAttribute(): string
    {
        return number_format((float) $this->monto_original - (float) $this->saldo_pendiente, 2, '.', '');
    }

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }

    public function registradoPor()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_registra');
    }

    /** Saldo anterior vigente (con deuda) de un socio, si tiene */
    public static function vigenteDe(int $idSocio): ?self
    {
        return self::where('id_socio', $idSocio)->whereIn('estado', self::VIGENTES)->latest('id')->first();
    }

    /** Deuda vigente por saldo anterior de un socio */
    public static function deudaDe(int $idSocio): float
    {
        return round((float) self::where('id_socio', $idSocio)->whereIn('estado', self::VIGENTES)->sum('saldo_pendiente'), 2);
    }
}
