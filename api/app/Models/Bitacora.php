<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Registro de actividad del sistema (auditoría) */
class Bitacora extends Model
{
    protected $table = 'bitacora';
    public const UPDATED_AT = null; // solo se registra la fecha de creación

    protected $fillable = [
        'id_usuario', 'usuario_correo', 'modulo', 'accion',
        'descripcion', 'id_referencia', 'datos', 'ip',
    ];

    protected $casts = [
        'datos'      => 'array',
        'created_at' => 'datetime',
    ];

    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario');
    }
}
