<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Rol;

class RolSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            ['nombre_rol' => 'Directiva',  'descripcion' => 'Acceso total: indicadores, reportes y gestión administrativa'],
            ['nombre_rol' => 'Secretaria', 'descripcion' => 'Registro de socios, cobros, multas y comprobantes'],
            ['nombre_rol' => 'Socio',      'descripcion' => 'Consulta únicamente su información personal y estado de cuenta'],
        ];

        foreach ($roles as $rol) {
            Rol::firstOrCreate(['nombre_rol' => $rol['nombre_rol']], $rol);
        }
    }
}