<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Egreso extends Model
{
    protected $table = 'egresos';
    protected $fillable = [
        'id_usuario', 'concepto', 'monto', 'pagado_de_caja',
        'fecha', 'responsable', 'tiene_factura',
        'numero_factura', 'documento_respaldo'
    ];

    protected $casts = [
        'fecha'          => 'date',
        'monto'          => 'decimal:2',
        'tiene_factura'  => 'boolean',
        'pagado_de_caja' => 'boolean',
    ];

    public function usuario()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario');
    }
}