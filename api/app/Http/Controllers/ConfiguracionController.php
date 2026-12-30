<?php

namespace App\Http\Controllers;

use App\Models\CategoriaSocio;
use App\Models\Configuracion;
use App\Support\Auditoria;
use Illuminate\Http\Request;

class ConfiguracionController extends Controller
{
    private const NOMBRES = [
        'org_nombre' => 'Nombre de la organización', 'org_sector' => 'Sector', 'org_parroquia' => 'Parroquia',
        'org_direccion' => 'Dirección', 'org_telefono' => 'Teléfono', 'org_whatsapp' => 'WhatsApp',
        'org_correo' => 'Correo', 'org_horario' => 'Horario de atención',
        'pago_banco' => 'Banco', 'pago_tipo_cuenta' => 'Tipo de cuenta', 'pago_numero_cuenta' => 'Número de cuenta',
        'pago_beneficiario' => 'Beneficiario', 'cuota_dia_vencimiento' => 'Día de vencimiento',
        'cuota_vencimiento_modo' => 'Forma de vencimiento',
        'recibo_mensaje' => 'Mensaje del recibo', 'recibo_unidad' => 'Encabezado del recibo',
        'recibo_organizacion' => 'Organización (recibo)', 'recibo_comuna' => 'Comuna (recibo de jubilados)',
        'recibo_agendamiento' => 'Agendamiento (recibo)',
        'auto_generar_cuotas' => 'Generación automática de cuotas', 'auto_recordatorio_dias' => 'Días de anticipación del recordatorio',
        'auto_marcar_mora' => 'Marcar mora automáticamente', 'multa_inasistencia' => 'Multa por inasistencia',
    ];

    /** Datos públicos de la organización (app móvil, pantalla de login) — sin sesión */
    public function publica()
    {
        return response()->json(array_intersect_key(Configuracion::todas(), array_flip(Configuracion::PUBLICAS)));
    }

    /** Aviso de privacidad, con los datos de contacto de la organización */
    public function privacidad()
    {
        return response()->json(\App\Support\AvisoPrivacidad::contenido());
    }

    public function index()
    {
        return response()->json(Configuracion::todas());
    }

    public function update(Request $request)
    {
        $datos = $request->validate([
            'org_nombre'            => 'sometimes|required|string|max:120',
            'org_sector'            => 'nullable|string|max:120',
            'org_parroquia'         => 'nullable|string|max:120',
            'org_direccion'         => 'nullable|string|max:250',
            'org_telefono'          => 'nullable|string|max:20',
            'org_whatsapp'          => ['nullable', 'regex:/^593\d{9}$/'],
            'org_correo'            => 'nullable|email|max:150',
            'org_horario'           => 'nullable|string|max:150',
            'pago_banco'            => 'nullable|string|max:80',
            'pago_tipo_cuenta'      => 'nullable|string|max:40',
            'pago_numero_cuenta'    => 'nullable|string|max:30',
            'pago_beneficiario'     => 'nullable|string|max:120',
            'cuota_dia_vencimiento' => 'sometimes|required|integer|min:1|max:28',
            'cuota_vencimiento_modo' => 'sometimes|required|in:dia,ultimo_sabado',
            'recibo_mensaje'        => 'nullable|string|max:120',
            'recibo_unidad'         => 'nullable|string|max:80',
            'recibo_organizacion'   => 'nullable|string|max:80',
            'recibo_comuna'         => 'nullable|string|max:80',
            'recibo_agendamiento'   => 'nullable|string|max:80',
            'auto_generar_cuotas'   => 'sometimes|in:0,1',
            'auto_recordatorio_dias' => 'sometimes|integer|min:0|max:15',
            'auto_marcar_mora'      => 'sometimes|in:0,1',
        ], [
            'org_whatsapp.regex' => 'El WhatsApp debe tener el formato 5939XXXXXXXX (código de país, sin + ni espacios)',
            'cuota_dia_vencimiento.max' => 'El día de vencimiento debe estar entre 1 y 28 (para que exista en todos los meses)',
        ]);

        $antes = Configuracion::todas();
        foreach ($datos as $clave => $valor) {
            Configuracion::updateOrCreate(['clave' => $clave], ['valor' => $valor ?? '']);
        }
        Configuracion::limpiarCache();

        $cambios = Auditoria::cambios($antes, array_map(fn($v) => $v ?? '', $datos));
        if ($cambios) {
            $nombres = implode(', ', array_map(fn($k) => self::NOMBRES[$k] ?? $k, array_keys($cambios)));
            Auditoria::registrar('Configuración', 'Datos de la organización editados', "Se modificó: {$nombres}", null, $cambios);
        }

        return response()->json(['mensaje' => 'Configuración guardada', 'config' => Configuracion::todas()]);
    }

    // ── Categorías de socio ─────────────────────────────────────────────────

    public function categorias()
    {
        return response()->json(
            CategoriaSocio::withCount([
                'socios as total_socios'         => fn($q) => $q,
                'socios as total_socios_activos' => fn($q) => $q->where('estado_actividad', 'Activo'),
            ])->orderBy('id')->get()
        );
    }

    public function guardarCategoria(Request $request, $id = null)
    {
        $datos = $request->validate([
            'nombre_categoria' => 'required|string|max:100|unique:categoria_socios,nombre_categoria' . ($id ? ",{$id}" : ''),
            'descripcion'      => 'nullable|string|max:250',
            'cuota_mensual'    => 'required|numeric|min:0|max:9999',
            'multa_inasistencia' => 'sometimes|numeric|min:0|max:999',
            'estado_activo'    => 'boolean',
        ], ['nombre_categoria.unique' => 'Ya existe una categoría con ese nombre']);

        if ($id) {
            $cat = CategoriaSocio::findOrFail($id);
            $cambios = Auditoria::cambios($cat->only(array_keys($datos)), $datos);
            $cat->update($datos);
            if ($cambios) {
                Auditoria::registrar('Configuración', 'Categoría editada', "Categoría \"{$cat->nombre_categoria}\"", $cat->id, $cambios);
            }
            $mensaje = 'Categoría actualizada. El nuevo monto se aplicará a las próximas cuotas que se generen.';
        } else {
            $cat = CategoriaSocio::create($datos + ['estado_activo' => true]);
            Auditoria::registrar('Configuración', 'Categoría creada',
                "Categoría \"{$cat->nombre_categoria}\" con cuota de \$" . number_format($cat->cuota_mensual, 2)
                . ((float) $cat->multa_inasistencia > 0 ? ' y multa por inasistencia de $' . number_format($cat->multa_inasistencia, 2) : ''), $cat->id);
            $mensaje = 'Categoría creada';
        }

        return response()->json(['mensaje' => $mensaje, 'categoria' => $cat->fresh()]);
    }
}
