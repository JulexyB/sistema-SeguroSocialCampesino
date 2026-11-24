<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Notificacion extends Model
{
    protected $table = 'notificaciones';
    protected $fillable = [
        'id_socio', 'id_usuario_genera',
        'tipo', 'asunto', 'mensaje', 'leida'
    ];

    protected $casts = [
        'leida' => 'boolean',
    ];

    // Cada aviso nuevo se envía también al celular del socio (push).
    // Se hace después de responder para no demorar la web en envíos masivos.
    protected static function booted(): void
    {
        static::created(function (Notificacion $n) {
            dispatch(fn() => \App\Support\PushExpo::enviarNotificacion($n))->afterResponse();
        });
    }

    // Campos que usa la web (compatibilidad con el backend anterior)
    protected $appends = ['id_notificacion', 'fecha_creacion'];

    public function getIdNotificacionAttribute()
    {
        return $this->id;
    }

    public function getFechaCreacionAttribute()
    {
        return $this->created_at?->toIso8601String();
    }

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }

    public function usuarioGenera()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_genera');
    }
}