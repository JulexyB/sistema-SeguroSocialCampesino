<?php

namespace App\Support;

use App\Models\Configuracion;

/**
 * Aviso de privacidad (Ley Orgánica de Protección de Datos Personales del Ecuador).
 * Una sola fuente para la web y la app: toma los datos de contacto de Configuración.
 * Al cambiar el contenido, actualiza VERSION.
 */
class AvisoPrivacidad
{
    public const VERSION = '2026-11-25';

    public static function contenido(): array
    {
        $c = Configuracion::todas();
        $org = trim(($c['org_nombre'] ?? 'Seguro Social Campesino') . ' — ' . ($c['org_sector'] ?? ''), ' —');
        $contacto = array_values(array_filter([
            !empty($c['org_direccion']) ? 'Oficina: ' . $c['org_direccion'] : null,
            !empty($c['org_telefono']) ? 'Teléfono: ' . $c['org_telefono'] : null,
            !empty($c['org_whatsapp']) ? 'WhatsApp: +' . $c['org_whatsapp'] : null,
            !empty($c['org_correo']) ? 'Correo: ' . $c['org_correo'] : null,
            !empty($c['org_horario']) ? 'Horario de atención: ' . $c['org_horario'] : null,
        ]));

        return [
            'titulo'      => 'Aviso de privacidad',
            'version'     => self::VERSION,
            'organizacion' => $org,
            'introduccion' => "En el {$org} cuidamos la información de nuestros socios. Este aviso explica, con palabras sencillas, "
                . 'qué datos tuyos guardamos en el sistema (página web y aplicación móvil), para qué los usamos, quién puede verlos '
                . 'y cómo puedes consultarlos, corregirlos o pedir que se eliminen, conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador.',
            'secciones' => [
                [
                    'titulo' => '1. ¿Quién es responsable de tus datos?',
                    'texto'  => ["El responsable es el {$org}, a través de su Directiva. Puedes comunicarte con nosotros por estos medios:"],
                    'lista'  => $contacto,
                ],
                [
                    'titulo' => '2. ¿Qué datos guardamos?',
                    'lista'  => [
                        'Datos de identificación: nombres y apellidos, número de cédula, género, fecha y lugar de nacimiento.',
                        'Datos de contacto: teléfono, correo electrónico y dirección.',
                        'Datos como socio: categoría, fecha de ingreso, estado (activo, inactivo o retirado) y cambios de categoría.',
                        'Datos económicos: cuotas, pagos, recibos, saldos anteriores, multas y certificados emitidos.',
                        'Asistencia a reuniones, asambleas y mingas.',
                        'Mensajes y avisos que te enviamos o que nos envías desde el sistema.',
                        'Datos de tu cuenta: correo de ingreso, contraseña (guardada cifrada: nadie puede leerla), fecha de último acceso y, si activas los avisos, un código de tu celular para enviarte notificaciones.',
                        'Registro de actividad: qué acción se hizo en el sistema, quién la hizo, cuándo y desde qué dirección de internet (IP). Sirve para la seguridad y la transparencia de las cuentas.',
                    ],
                    'texto_final' => ['No guardamos tu huella ni tu rostro: si activas "Entrar con huella" en la app, la comprobación la hace tu propio celular y esa información nunca sale de él.'],
                ],
                [
                    'titulo' => '3. ¿Para qué usamos tus datos?',
                    'lista'  => [
                        'Llevar el registro de socios y de sus categorías.',
                        'Generar tus cuotas mensuales, registrar tus pagos y entregarte tus recibos y certificados.',
                        'Avisarte de cuotas por vencer, pagos registrados, reuniones y multas (en la app, por notificaciones o por WhatsApp).',
                        'Llevar la contabilidad de la organización y rendir cuentas a los socios y a la asamblea.',
                        'Proteger el sistema y las cuentas, y saber quién hizo cada cambio.',
                    ],
                    'texto_final' => ['No usamos tus datos para publicidad, no los vendemos y no tomamos decisiones sobre ti de forma automática sin intervención de una persona.'],
                ],
                [
                    'titulo' => '4. ¿Por qué podemos usarlos?',
                    'texto'  => [
                        'Usamos tus datos porque son necesarios para la relación que tienes con la organización como socio, para cumplir obligaciones legales y contables, y por el interés legítimo de mantener seguras las cuentas de todos. '
                        . 'Las notificaciones en el celular y el ingreso con huella solo se activan si tú lo decides, y puedes desactivarlos cuando quieras.',
                    ],
                ],
                [
                    'titulo' => '5. ¿Quién puede ver tus datos?',
                    'lista'  => [
                        'La Directiva y la Secretaría de la organización, solo para las tareas de su cargo.',
                        'Tú mismo, desde tu cuenta en la web o en la app (tus datos, cuotas, recibos y avisos).',
                        'Empresas que prestan servicios técnicos al sistema, que solo pueden usar los datos para ese servicio: el proveedor del servidor donde funciona el sistema, y los servicios de notificaciones del celular (Expo y Google), que reciben el código de tu celular y el texto del aviso. Algunos de estos proveedores están fuera del Ecuador.',
                        'Si la Secretaría te escribe por WhatsApp, ese mensaje pasa por WhatsApp (Meta), como cualquier otro mensaje.',
                    ],
                    'texto_final' => ['No entregamos tus datos a otras personas o instituciones, salvo que la ley o una autoridad competente lo exija.'],
                ],
                [
                    'titulo' => '6. ¿Cuánto tiempo los guardamos?',
                    'texto'  => [
                        'Mientras seas socio. Si te retiras, conservamos tus datos y tu historial de pagos el tiempo que exijan las normas contables y de control (en general, hasta siete años), y luego se eliminan o se anonimizan. '
                        . 'Las copias de seguridad de la base de datos se guardan unas semanas y se borran automáticamente.',
                    ],
                ],
                [
                    'titulo' => '7. ¿Cómo protegemos tus datos?',
                    'lista'  => [
                        'Conexión cifrada (https) entre tu celular o computadora y el servidor.',
                        'Contraseñas guardadas cifradas, bloqueo tras varios intentos fallidos y claves temporales de un solo uso.',
                        'Cada persona solo ve lo que su cargo necesita; los socios solo ven sus propios datos.',
                        'Registro de todas las acciones importantes y copias de seguridad diarias.',
                    ],
                ],
                [
                    'titulo' => '8. Tus derechos',
                    'texto'  => ['Como titular de tus datos puedes pedir en cualquier momento:'],
                    'lista'  => [
                        'Acceso: saber qué datos tuyos tenemos y obtener una copia.',
                        'Rectificación y actualización: corregir datos equivocados o incompletos (algunos los puedes cambiar tú mismo en "Mi perfil").',
                        'Eliminación: que borremos tus datos cuando ya no sean necesarios o no exista obligación legal de conservarlos.',
                        'Oposición y suspensión: que dejemos de usar tus datos para un fin determinado.',
                        'Portabilidad: recibir tus datos en un formato que puedas llevar a otro lugar.',
                        'No ser objeto de decisiones tomadas solo de forma automática.',
                    ],
                    'texto_final' => [
                        'Para ejercer estos derechos, acércate a la oficina o escríbenos por los medios del punto 1. Te responderemos en un plazo máximo de quince (15) días.',
                        'Si no estás conforme con la respuesta, puedes presentar un reclamo ante la Superintendencia de Protección de Datos Personales.',
                    ],
                ],
                [
                    'titulo' => '9. Cambios a este aviso',
                    'texto'  => ['Si cambiamos este aviso, publicaremos la versión nueva en la web y en la app, con su fecha de actualización.'],
                ],
            ],
        ];
    }
}
