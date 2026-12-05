<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CategoriaSocio extends Model
{
    protected $table = 'categoria_socios';
    protected $fillable = ['nombre_categoria', 'descripcion', 'cuota_mensual', 'multa_inasistencia', 'estado_activo'];

    // La web identifica las categorías por "id_categoria"
    protected $appends = ['id_categoria'];

    public function getIdCategoriaAttribute()
    {
        return $this->id;
    }

    public function socios()
    {
        return $this->hasMany(Socio::class, 'id_categoria_actual');
    }

    public function historialCategorias()
    {
        return $this->hasMany(HistorialCategoria::class, 'id_categoria');
    }

    public function cuotasMensuales()
    {
        return $this->hasMany(CuotaMensual::class, 'id_categoria');
    }
}