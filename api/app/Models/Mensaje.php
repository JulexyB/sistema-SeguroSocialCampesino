<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Mensaje extends Model
{
    protected $table = 'mensajes';
    protected $fillable = [
        'id_socio', 'origen',
        'asunto', 'contenido', 'leido'
    ];

    protected $casts = [
        'leido' => 'boolean',
    ];

    public function socio()
    {
        return $this->belongsTo(Socio::class, 'id_socio');
    }
}