<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Periodo extends Model
{
    protected $table = 'periodos';
    protected $fillable = ['mes', 'anio', 'fecha_inicio', 'fecha_fin', 'cerrado'];

    protected $casts = [
        'cerrado'     => 'boolean',
        'fecha_inicio' => 'date:Y-m-d',
        'fecha_fin'    => 'date:Y-m-d',
    ];

    // La web identifica los períodos por "id_periodo"
    protected $appends = ['id_periodo'];

    public function getIdPeriodoAttribute()
    {
        return $this->id;
    }

    public function cuotasMensuales()
    {
        return $this->hasMany(CuotaMensual::class, 'id_periodo');
    }

    public function multasSanciones()
    {
        return $this->hasMany(MultaSancion::class, 'id_periodo');
    }

    public function egresos()
    {
        return $this->hasMany(Egreso::class, 'id_periodo');
    }
}