<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CuotaMensual extends Model
{
    protected $table = 'cuotas_mensuales';
    protected $fillable = [
        'id_socio', 'id_periodo', 'id_categoria',
        'monto_generado', 'saldo_pendiente',
        'estado_cobro', 'fecha_vencimiento'
    ];

    protected $casts = [
        'fecha_vencimiento' => 'date:Y-m-d',
        'monto_generado'    => 'decimal:2',
        'saldo_pendiente'   => 'decimal:2',
    ];

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }

    public function periodo()
    {
        return $this->belongsTo(Periodo::class, 'id_periodo');
    }

    public function categoria()
    {
        return $this->belongsTo(CategoriaSocio::class, 'id_categoria');
    }

    public function detalles()
    {
        return $this->hasMany(DetalleComprobante::class, 'id_cuota');
    }
}