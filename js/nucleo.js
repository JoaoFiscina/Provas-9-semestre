(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.BQ = Object.assign(raiz.BQ || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  var RE_LEGADO = /^\d+-\d+$/;
  var RE_NOVO = /^s\d+-[a-z0-9-]+\.q\d+$/;

  function gk(q) {
    return q.dup != null ? q.dup : (q.d != null ? 'd' + q.d : q.id);
  }

  function provas(cat) {
    return cat && Array.isArray(cat.provas) ? cat.provas : [];
  }

  function listado(id, cat) {
    if (!cat) return false;
    var i, ps = provas(cat);
    for (i = 0; i < ps.length; i++) {
      if (ps[i].questoes && ps[i].questoes.indexOf(id) !== -1) return true;
    }
    var ids = cat.ids;
    if (ids) {
      if (typeof ids.has === 'function') return ids.has(id);
      if (Array.isArray(ids)) return ids.indexOf(id) !== -1;
    }
    return false;
  }

  function idValido(id, catalogo) {
    if (typeof id !== 'string') return false;
    if (RE_LEGADO.test(id)) return true;
    return RE_NOVO.test(id) && listado(id, catalogo);
  }

  function achaProva(q, cat) {
    var pid = q.prova != null ? q.prova : (typeof q.id === 'string' && q.id.indexOf('.q') > 0 ? q.id.slice(0, q.id.lastIndexOf('.q')) : null);
    var ps = provas(cat);
    for (var i = 0; i < ps.length; i++) if (ps[i].id === pid) return ps[i];
    return null;
  }

  function numProva(q, catalogo) {
    if (typeof q.p === 'number') return q.p;
    var pr = achaProva(q, catalogo);
    return pr && typeof pr.ordem === 'number' ? pr.ordem : 0;
  }

  function rotuloProva(q, catalogo) {
    if (typeof q.p !== 'number') {
      var pr = achaProva(q, catalogo);
      if (pr && pr.titulo) return pr.titulo;
    }
    return 'Prova ' + numProva(q, catalogo);
  }

  return { gk: gk, idValido: idValido, numProva: numProva, rotuloProva: rotuloProva };
});
