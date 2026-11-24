<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ComprobanteIngreso extends Model
{
    protected $table = 'comprobantes_ingreso';
    protected $fillable = [
        'id_socio', 'id_usuario_secretaria',
        'numero_comprobante', 'fecha_pago',
        'monto_total', 'forma_pago', 'estado',
        'motivo_anulacion', 'id_usuario_anula', 'fecha_anulacion',
    ];

    protected $appends = ['id_comprobante'];

    public function getIdComprobanteAttribute()
    {
        return $this->id;
    }

    protected $casts = [
        'fecha_pago'  => 'date:Y-m-d',
        'monto_total' => 'decimal:2',
        'fecha_anulacion' => 'datetime',
    ];

    public function anuladoPor()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_anula');
    }

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }

    public function secretaria()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_secretaria');
    }

    public function detalles()
    {
        return $this->hasMany(DetalleComprobante::class, 'id_comprobante');
    }
}