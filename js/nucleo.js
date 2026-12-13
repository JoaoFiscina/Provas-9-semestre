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


  // ---- escopo de estudo: semestre > matéria > prova (nulls = sem filtro naquele nível) ----
  function indicePid(cat) {
    var m = {};
    provas(cat).forEach(function (p) { (p.questoes || []).forEach(function (id) { m[id] = p.id; }); });
    return m;
  }

  function achaSemestre(cat, id) {
    var ss = (cat && cat.semestres) || [];
    for (var i = 0; i < ss.length; i++) if (ss[i].id === id) return ss[i];
    return null;
  }

  function materiasDoEscopo(cat, esc) {
    if (!esc || !esc.s) return null;
    var sem = achaSemestre(cat, esc.s);
    if (!sem) return [];
    return (sem.materias || []).filter(function (m) { return !esc.m || esc.m === '*' || m.id === esc.m; }); // m = '*': todas as matérias, sem separar
  }

  // [{materia, prova}] das provas visíveis no escopo (uma entrada por matéria e prova)
  function provasDoEscopo(cat, esc) {
    var ms = materiasDoEscopo(cat, esc), out = [];
    (ms || []).forEach(function (m) { (m.provas || []).forEach(function (p) {
      if (!esc.p || p.id === esc.p) out.push({ materia: m, prova: p });
    }); });
    return out;
  }

  // Set com os ids das questões do escopo; null quando o escopo é "tudo"
  function idsDoEscopo(cat, esc, qs, pid) {
    if (!esc || !esc.s) return null;
    var ps = provasDoEscopo(cat, esc), out = new Set();
    qs.forEach(function (q) {
      for (var i = 0; i < ps.length; i++) {
        var m = ps[i].materia;
        if (ps[i].prova.id === pid[q.id] && (m.filtroArea == null || m.filtroArea === q.a)) { out.add(q.id); return; }
      }
    });
    return out;
  }

  // escopo salvo que não existe mais no catálogo volta para "tudo"
  function escopoValido(cat, esc) {
    var vazio = { s: null, m: null, p: null };
    if (!esc || !esc.s || !achaSemestre(cat, esc.s)) return vazio;
    var sem = achaSemestre(cat, esc.s), mat = null;
    if (esc.m === '*') {
      var ms = sem.materias || [];
      if (ms.length < 2) return { s: esc.s, m: null, p: null };
      var tem = esc.p && ms.some(function (m) { return (m.provas || []).some(function (p) { return p.id === esc.p; }); });
      return { s: esc.s, m: '*', p: tem ? esc.p : null };
    }
    if (esc.m) {
      (sem.materias || []).forEach(function (m) { if (m.id === esc.m) mat = m; });
      if (!mat) return { s: esc.s, m: null, p: null };
    }
    if (esc.p) {
      if (!mat || !(mat.provas || []).some(function (p) { return p.id === esc.p; })) return { s: esc.s, m: esc.m, p: null };
    }
    return { s: esc.s, m: esc.m || null, p: esc.p || null };
  }

  function rotuloEscopo(cat, esc) {
    if (!esc || !esc.s) return 'Todas as provas';
    var sem = achaSemestre(cat, esc.s), t = sem ? sem.titulo : esc.s;
    if (esc.m) {
      var ms = materiasDoEscopo(cat, esc);
      if (esc.m === '*') t += ' · Todas as matérias';
      else if (ms[0]) t = ms[0].titulo;
      if (esc.p) { var ps = provasDoEscopo(cat, esc); if (ps[0]) t += ' · ' + ps[0].prova.titulo; }
    }
    return t;
  }

  // certas seguidas no fim da lista; questão sem gabarito (na) não conta nem quebra
  function sequencia(rs) {
    var n = 0;
    for (var i = (rs || []).length - 1; i >= 0; i--) { if (rs[i].na) continue; if (rs[i].ok) n++; else break; }
    return n;
  }
  function maiorSequencia(rs) {
    var n = 0, m = 0;
    (rs || []).forEach(function (r) { if (r.na) return; if (r.ok) { n++; if (n > m) m = n; } else n = 0; });
    return m;
  }
  // um passo para trás no escopo: matéria → semestre → tudo
  function passoAnterior(esc) {
    if (esc && esc.m) return { s: esc.s, m: null, p: null };
    return { s: null, m: null, p: null };
  }

  function etapa(esc) {
    if (!esc || !esc.s) return 0;
    return esc.m ? 2 : 1;
  }

  function deslocamentoElastico(dedo, max, c) {
    max = max || 110; c = c || 0.55;
    var d = Math.abs(dedo);
    return (dedo < 0 ? -1 : 1) * max * (1 - 1 / (d * c / max + 1)) * (d === 0 ? 0 : 1);
  }

  return { sequencia: sequencia, maiorSequencia: maiorSequencia, passoAnterior: passoAnterior, etapa: etapa, deslocamentoElastico: deslocamentoElastico, indicePid: indicePid, materiasDoEscopo: materiasDoEscopo, provasDoEscopo: provasDoEscopo, idsDoEscopo: idsDoEscopo, escopoValido: escopoValido, rotuloEscopo: rotuloEscopo, gk: gk, idValido: idValido, numProva: numProva, rotuloProva: rotuloProva, montarQ: montarQ };
});
