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

  // monta Q a partir do catálogo e dos arquivos já lidos (caminho -> JSON); ordem crescente, sem repetir arquivo
  function montarQ(cat, arquivos) {
    var arq = {}, lista = [], ss = (cat && cat.semestres) || [];
    ss.forEach(function (s) { (s.materias || []).forEach(function (m) { (m.provas || []).forEach(function (p) {
      if (!p.arquivo) throw new Error('catálogo: prova ' + p.id + ' sem arquivo');
      if (typeof p.ordem !== 'number') throw new Error('catálogo: prova ' + p.id + ' sem ordem');
      if (!(p.arquivo in arq)) { arq[p.arquivo] = 1; lista.push([p.arquivo, p.ordem]); }
    }); }); });
    lista.sort(function (a, b) { return a[1] - b[1]; });
    var flat = provas(cat), out = [];
    lista.forEach(function (e) {
      var f = arquivos && arquivos[e[0]];
      if (!f) throw new Error('arquivo não carregado: ' + e[0]);
      if (!Array.isArray(f.questoes)) throw new Error('arquivo sem lista de questões: ' + e[0]);
      for (var i = 0; i < flat.length; i++) if (flat[i].id === f.id) {
        if (!Array.isArray(flat[i].questoes) || flat[i].questoes.length !== f.questoes.length)
          throw new Error('contagem diferente do catálogo em ' + e[0] + ': ' + f.questoes.length + ' de ' + (flat[i].questoes || []).length);
        break;
      }
      f.questoes.forEach(function (q) { out.push(q); });
    });
    return out;
  }

  return { gk: gk, idValido: idValido, numProva: numProva, rotuloProva: rotuloProva, montarQ: montarQ };
});
