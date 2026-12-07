"""Checagem automática do questoes.json antes de publicar.
Uso: python3 tools/checar_gabaritos.py   (sai com código 1 se achar problema)

Confere:
 1. cada questão com gabarito tem a letra entre as alternativas;
 2. o texto do gabarito (campo gt) bate com o texto da alternativa marcada (g);
 3. questões repetidas entre provas têm o mesmo texto de resposta certa;
 4. não há lixo do Moodle colado no texto (rodapé, "Atividade anterior" etc.);
 5. alternativas quase idênticas são listadas para conferência manual.
"""
import json,re,sys,unicodedata,difflib,collections,os
def norm(s): return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s or '').encode('ascii','ignore').decode().lower())
def sim(a,b): return difflib.SequenceMatcher(None,norm(a),norm(b)).ratio()
d=json.load(open(os.path.join(os.path.dirname(__file__),'..','questoes.json')))
erros=[];avisos=[]
junk=re.compile(r'A ?t ?i ?v ?i ?d ?a ?d ?e +a ?n ?t ?e ?r ?i ?o ?r|At ivi dade|Seguir para\.\.\.|Sala Telepresencial|Conselho de Série|ava\.bahiana|Página \d+ de \d+',re.I)
for q in d:
    L=[o['l'] for o in q['o']]
    if q['g'] and q['g'] not in L: erros.append(f"{q['id']}: gabarito {q['g']} não existe nas alternativas")
    if q['g'] and q.get('gt'):
        gt=re.sub(r'\(.*?\)\s*$','',q['gt']).strip(' "()')
        sc=sorted(((sim(o['t'],gt),o['l']) for o in q['o']),reverse=True)
        if sc[0][0]>0.6 and sc[0][1]!=q['g'] and sc[0][0]-sc[1][0]>0.02:
            erros.append(f"{q['id']}: g={q['g']} mas o texto do gabarito corresponde à alternativa {sc[0][1]}")
    campos=[q['s'],q.get('c',''),q.get('x','')]+[o['t'] for o in q['o']]+[o.get('c','') for o in q['o']]
    for t in campos:
        m=junk.search(t or '')
        if m: erros.append(f"{q['id']}: lixo de rodapé no texto ({m.group(0)})")
    for i in range(len(q['o'])):
        for j in range(i+1,len(q['o'])):
            if sim(q['o'][i]['t'],q['o'][j]['t'])>0.93: avisos.append(f"{q['id']}: alternativas {q['o'][i]['l']} e {q['o'][j]['l']} quase idênticas, confira o gabarito no original")
grp=collections.defaultdict(list)
for q in d:
    if q.get('d') and q['g']: grp[q['d']].append(q)
for k,qs in grp.items():
    ts=[next(o['t'] for o in q['o'] if o['l']==q['g']) for q in qs]
    if any(sim(t,ts[0])<0.9 for t in ts[1:]):
        erros.append('repetidas com respostas diferentes: '+', '.join(f"{q['id']}={q['g']}" for q in qs))
for a in avisos: print('AVISO',a)
for e in erros: print('ERRO ',e)
print(f"{len(d)} questões, {len(erros)} erros, {len(avisos)} avisos")
sys.exit(1 if erros else 0)
