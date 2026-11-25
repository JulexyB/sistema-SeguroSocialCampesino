<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DetalleComprobante extends Model
{
    protected $table = 'detalle_comprobantes';
    protected $fillable = [
        'id_comprobante', 'id_cuota', 'id_multa', 'id_saldo_anterior',
        'tipo_rubro', 'descripcion_rubro',
        'monto_cobrado', 'estado_linea', 'observaciones'
    ];

    protected $casts = [
        'monto_cobrado' => 'decimal:2',
    ];

    public function comprobante()
    {
        return $this->belongsTo(ComprobanteIngreso::class, 'id_comprobante');
    }

    public function cuota()
    {
        return $this->belongsTo(CuotaMensual::class, 'id_cuota');
    }

    public function multa()
    {
        return $this->belongsTo(MultaSancion::class, 'id_multa');
    }

    public function saldoAnterior()
    {
        return $this->belongsTo(SaldoAnterior::class, 'id_saldo_anterior');
    }
}