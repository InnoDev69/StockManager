(function () {
  const frases = [
    'La página se escondió detrás de una caja de tus productos.',
    '404: Inventario desactualizado de rutas.',
    'Has encontrado un pasillo fantasma.',
    'Este enlace estaba en liquidación y ya no existe.',
    'Ruta extraviada. ¿Re-etiquetamos?',
    'Parece que este enlace se ha agotado.',
    'La página está en cuarentena por inventario.',
    'Error 404: Producto no encontrado.',
    'Esta página está fuera de stock.',
    'La página se ha ido a hacer inventario.',
    'Ups, esta página no está en el catálogo.',
    'Esta página está siendo reabastecida.',
    'Creo que esta pagina no esta en tu stock.',
    'No soy Google, no tengo todas las respuestas.'
  ];

  const el = document.getElementById('phrase');
  if (el) {
    el.textContent = frases[Math.floor(Math.random() * frases.length)];
  }
})();
