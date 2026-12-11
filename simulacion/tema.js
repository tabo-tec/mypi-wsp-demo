/* Tema claro u oscuro elegido (va antes que el CSS para que no parpadee). Si el navegador bloquea el almacenamiento, queda en claro. */
try { var t = localStorage.getItem('mypi_tema'); if (t === 'claro' || t === 'oscuro') document.documentElement.setAttribute('data-tema', t); } catch (e) { /* almacenamiento bloqueado: se usa el tema claro */ }
