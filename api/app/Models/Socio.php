<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Socio extends Model
{
    protected $table = 'socios';
    protected $fillable = [
        'id_categoria_actual', 'categoria_por_confirmar', 'numero_socio', 'numero_afiliacion', 'numero_jubilado',
        'numero_carpeta', 'observacion', 'color_listado', 'cedula', 'nombres_completos',
        'telefono', 'direccion', 'correo_personal',
        'fecha_nacimiento', 'genero', 'lugar_nacimiento', 'fecha_ingreso', 'estado_actividad', 'fecha_fallecimiento',
    ];

    protected $casts = [
        'fecha_fallecimiento' => 'date:Y-m-d',
        'categoria_por_confirmar' => 'boolean',
        'fecha_nacimiento' => 'date:Y-m-d',
        'fecha_ingreso'    => 'date:Y-m-d',
    ];

    // Campos planos que usan la web y la app (compatibilidad con el backend anterior)
    protected $appends = ['id_socio', 'nombre_categoria', 'cuota_mensual'];

    public function getIdSocioAttribute()
    {
        return $this->id;
    }

    public function getNombreCategoriaAttribute()
    {
        return $this->categoria?->nombre_categoria;
    }

    public function getCuotaMensualAttribute()
    {
        return $this->categoria?->cuota_mensual;
    }

    /**
     * Siguiente Nº de socio libre: siempre después del mayor ya usado (no rellena huecos),
     * para que el número de un socio retirado o fallecido nunca pase a otra persona.
     */
    public static function siguienteNumero(): int
    {
        return (int) static::max('numero_socio') + 1;
    }

    public function categoria()
    {
        return $this->belongsTo(CategoriaSocio::class, 'id_categoria_actual');
    }

    public function usuario()
    {
        return $this->hasOne(Usuario::class, 'id_socio');
    }

    public function historialCategorias()
    {
        return $this->hasMany(HistorialCategoria::class, 'id_socio');
    }

    public function cuotasMensuales()
    {
        return $this->hasMany(CuotaMensual::class, 'id_socio');
    }

    public function multasSanciones()
    {
        return $this->hasMany(MultaSancion::class, 'id_socio');
    }

    public function comprobantes()
    {
        return $this->hasMany(ComprobanteIngreso::class, 'id_socio');
    }

    public function notificaciones()
    {
        return $this->hasMany(Notificacion::class, 'id_socio');
    }

    public function mensajes()
    {
        return $this->hasMany(Mensaje::class, 'id_socio');
    }
}