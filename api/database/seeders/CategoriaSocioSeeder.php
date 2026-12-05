<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\CategoriaSocio;

/** Categorías vigentes definidas por la Directiva (diciembre 2026) */
class CategoriaSocioSeeder extends Seeder
{
    public function run(): void
    {
        $categorias = [
            ['nombre_categoria' => 'Comuneros',                          'descripcion' => 'Socio comunero',                       'cuota_mensual' => 2.00, 'multa_inasistencia' => 0],
            ['nombre_categoria' => 'Comuneros y Seguridad Social',       'descripcion' => 'Comunero afiliado al Seguro Social Campesino. Multa de $2 si falta a una reunión convocada.', 'cuota_mensual' => 5.75, 'multa_inasistencia' => 2.00],
            ['nombre_categoria' => 'Jubilado - Seguro Social Campesino', 'descripcion' => 'Jubilado del Seguro Social Campesino', 'cuota_mensual' => 1.75, 'multa_inasistencia' => 0],
        ];

        foreach ($categorias as $cat) {
            CategoriaSocio::firstOrCreate(
                ['nombre_categoria' => $cat['nombre_categoria']],
                $cat
            );
        }
    }
}
