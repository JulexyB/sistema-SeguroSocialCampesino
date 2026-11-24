<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MultaSancion extends Model
{
    protected $table = 'multas_sanciones';
    protected $fillable = [
        'id_socio', 'id_periodo', 'id_reunion', 'id_usuario_emite',
        'motivo', 'monto', 'estado_cobro', 'motivo_anulacion',
        'fecha_emision', 'fecha_limite_pago'
    ];

    protected $casts = [
        'fecha_emision'    => 'date:Y-m-d',
        'fecha_limite_pago' => 'date:Y-m-d',
        'monto'            => 'decimal:2',
    ];

    protected $appends = ['id_multa'];

    public function getIdMultaAttribute()
    {
        return $this->id;
    }

    public function reunion()
    {
        return $this->belongsTo(Reunion::class, 'id_reunion');
    }

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }

    public function periodo()
    {
        return $this->belongsTo(Periodo::class, 'id_periodo');
    }

    public function usuarioEmite()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_emite');
    }

    public function detalles()
    {
        return $this->hasMany(DetalleComprobante::class, 'id_multa');
    }
}