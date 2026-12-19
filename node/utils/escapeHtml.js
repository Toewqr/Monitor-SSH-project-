// Convierte caracteres especiales de HTML en texto inofensivo.
// Úsalo SIEMPRE que metas algo que vino del usuario dentro de un HTML armado a mano.
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

module.exports = (valor) => String(valor).replace(/[&<>"']/g, (c) => MAP[c]);
