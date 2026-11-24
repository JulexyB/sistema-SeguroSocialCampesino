<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Asamblea, reunión o minga de la organización */
class Reunion extends Model
{
    protected $table = 'reuniones';
    protected $fillable = [
        'titulo', 'tipo', 'fecha', 'hora', 'lugar', 'descripcion',
        'estado', 'monto_multa', 'id_usuario_crea', 'cerrada_en',
    ];

    protected $casts = [
        'fecha'       => 'date:Y-m-d',
        'monto_multa' => 'decimal:2',
        'cerrada_en'  => 'datetime',
    ];

    public function asistencias()
    {
        return $this->hasMany(Asistencia::class, 'id_reunion');
    }

    public function multas()
    {
        return $this->hasMany(MultaSancion::class, 'id_reunion');
    }

    public function creador()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_crea');
    }
}
