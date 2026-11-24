<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HistorialCategoria extends Model
{
    protected $table = 'historial_categorias';
    protected $fillable = ['id_socio', 'id_categoria', 'fecha_inicio', 'fecha_fin', 'motivo_cambio'];

    protected $casts = [
        'fecha_inicio' => 'date',
        'fecha_fin'    => 'date',
    ];

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }

    public function categoria()
    {
        return $this->belongsTo(CategoriaSocio::class, 'id_categoria');
    }
}