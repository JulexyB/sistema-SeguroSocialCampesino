<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Usuario;
use App\Models\Rol;
use Illuminate\Support\Facades\Hash;

class UsuarioSeeder extends Seeder
{
    public function run(): void
    {
        $rolDirectiva = Rol::where('nombre_rol', 'Directiva')->first();

        Usuario::firstOrCreate(
            ['correo' => 'directiva@ssc-estanciavieja.ec'],
            [
                'id_rol'        => $rolDirectiva->id,
                'id_socio'      => null,
                'password_hash' => Hash::make('Admin123!'),
                'estado_activo' => true,
            ]
        );
    }
}