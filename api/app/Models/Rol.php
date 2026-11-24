<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Rol extends Model
{
    protected $table = 'roles';
    protected $fillable = ['nombre_rol', 'descripcion', 'estado_activo'];

    public function usuarios()
    {
        return $this->hasMany(Usuario::class, 'id_rol');
    }
}