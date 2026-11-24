<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Tymon\JWTAuth\Contracts\JWTSubject;

class Usuario extends Authenticatable implements JWTSubject
{
    protected $table = 'usuarios';
    protected $fillable = [
        'id_rol', 'id_socio', 'correo',
        'password_hash', 'estado_activo', 'ultimo_acceso', 'push_token', 'debe_cambiar_password'
    ];

    protected $hidden = ['password_hash', 'push_token'];

    protected $casts = [
        'estado_activo' => 'boolean',
        'debe_cambiar_password' => 'boolean',
        'ultimo_acceso' => 'datetime',
    ];

    // JWT
    public function getJWTIdentifier()
    {
        return $this->getKey();
    }

    public function getJWTCustomClaims()
    {
        return [
            'id_rol'     => $this->id_rol,
            'nombre_rol' => $this->rol->nombre_rol ?? null,
            'id_socio'   => $this->id_socio,
        ];
    }

    // Para que Laravel use password_hash
    public function getAuthPassword()
    {
        return $this->password_hash;
    }

    public function rol()
    {
        return $this->belongsTo(Rol::class, 'id_rol');
    }

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }

    public function comprobantesRegistrados()
    {
        return $this->hasMany(ComprobanteIngreso::class, 'id_usuario_secretaria');
    }

    public function egresosRegistrados()
    {
        return $this->hasMany(Egreso::class, 'id_usuario');
    }

    public function multasEmitidas()
    {
        return $this->hasMany(MultaSancion::class, 'id_usuario_emite');
    }
}