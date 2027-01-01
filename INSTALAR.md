# Instalar Delicias Fran (administrador, link del cliente, pedidos y cotizaciones)

Hazlo desde un computador, con la cuenta de Google donde quedarán los datos.

## 1. Base de datos y servidor
1. Crea una hoja de cálculo nueva en Google Sheets y llámala "Delicias Fran - Datos". No la compartas con nadie.
2. Entra a **Extensiones > Apps Script**.
3. Borra lo que aparezca en `Code.gs` y pega todo el contenido de `apps-script/Code.gs`.
4. En **Configuración del proyecto** (el engranaje), activa "Mostrar el archivo de manifiesto appsscript.json". Vuelve al editor y reemplaza su contenido por el de `apps-script/appsscript.json`.
5. Guarda y recarga la hoja de cálculo. Aparecerá el menú **Delicias Fran**.
6. Elige **Delicias Fran > 1. Preparar hojas**. Google pedirá permisos sobre Sheets y Drive. Como la app es tuya y no está verificada por Google, puede mostrar un aviso: revisa que el proyecto sea el tuyo y entra en "Configuración avanzada" para continuar. Si no se crean las hojas, elige la opción otra vez.
7. Elige **Delicias Fran > 2. Crear o cambiar usuario y clave**. Usa una clave nueva de 10 caracteres o más. No se la envíes a nadie, tampoco por chat.

## 2. Publicar el servidor
1. En Apps Script: **Implementar > Nueva implementación > Aplicación web**.
2. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier persona**. El servidor exige sesión para todo, salvo leer el catálogo publicado.
3. Copia la dirección que termina en `/exec` y pégala entre las comillas de `docs/config.js`.

Si más adelante cambia `Code.gs`: **Implementar > Administrar implementaciones > Editar > Nueva versión**. Así la dirección no cambia.

## 3. Publicar la página
1. Crea un repositorio nuevo en GitHub, solo para esto, y sube el proyecto.
2. En **Settings > Pages** elige la rama `main` y la carpeta `/docs`.
3. El link del cliente queda en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPOSITORIO/` y el administrador en la misma dirección terminada en `/admin/`. El cliente no tiene ningún enlace al administrador.

Antes de compartir el link, completa en Ajustes el WhatsApp, los datos bancarios y el % de abono, y haz un pedido de prueba.

## Qué queda dónde
- **Hoja de cálculo:** catálogo, precios y ajustes. Edítalos desde el administrador, no en la hoja.
- **Drive, carpeta "Delicias Fran - Fotos (públicas)":** fotos del catálogo, visibles para quien tenga su enlace. No guardes ahí nada privado.
- **Drive, carpeta "Delicias Fran - Comprobantes (privados)":** comprobantes y fotos de referencia de los clientes. No la compartas.
- **Hoja "Pedidos":** pedidos y cotizaciones, con el precio del momento en que se hicieron. No la edites a mano.
- **Usuario y clave:** en las propiedades del script. La clave se guarda cifrada en un solo sentido, no como texto. Quien pueda editar la hoja puede cambiarla.

## Probar en este computador
`python3 dev/servidor.py` abre una copia con datos inventados: cliente en http://localhost:8765/ y administrador en http://localhost:8765/admin/. El usuario de prueba está en `dev/usuario-de-prueba.json` y no sirve en la app real. Los datos se borran al cerrar.

El cálculo del total está repetido a propósito en `docs/calculo.js` (cliente) y `apps-script/Code.gs` (servidor). Si cambias uno, copia el bloque en el otro; `dev/pruebas.js` avisa si son distintos.

## Usar el administrador en el celular
1. Abre el link del administrador en el celular e ingresa. Marca "Mantener la sesión 30 días en este equipo" solo si el celular es tuyo.
2. iPhone (Safari): **Compartir > Agregar a inicio**. Android (Chrome): menú de tres puntos **> Agregar a pantalla principal**.

Celular y computador usan los mismos datos. Con el administrador abierto, los cambios del otro equipo aparecen solos en unos 15 a 25 segundos. Si dos equipos editan lo mismo a la vez, el segundo recibe un aviso y no borra lo del primero.
Si pierdes el celular, cambia la clave desde el menú de la hoja: eso cierra la sesión en todos los equipos.

Antes de cada publicación corre `python3 dev/sellar.py`: pone el sello de versión para que las páginas abiertas se actualicen solas.

## Dirección y alojamiento

- La página vive en `https://deliciasfran.cl` y el administrador en `https://deliciasfran.cl/admin/`.
- El dominio está inscrito en NIC Chile y usa los servidores de nombre de Cloudflare.
- Cloudflare publica la carpeta `docs/` cada vez que se sube un cambio a la rama `main` (ver `wrangler.jsonc`).
- GitHub Pages sigue encendido solo para llevar la dirección antigua a la nueva (`docs/mudanza.js`). No se debe apagar mientras haya clientes con links de pedidos antiguos.
