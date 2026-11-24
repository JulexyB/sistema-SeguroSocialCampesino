<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Asistencia extends Model
{
    protected $table = 'asistencias';
    protected $fillable = ['id_reunion', 'id_socio', 'estado', 'observacion'];

    public function reunion()
    {
        return $this->belongsTo(Reunion::class, 'id_reunion');
    }

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }
}
