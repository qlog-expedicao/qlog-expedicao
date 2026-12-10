// v4.0 — Nuvem compartilhada (Firebase Firestore + Auth anônimo). Só liga se firebase-config.js estiver preenchido.
// Papéis (v4.3.3): ADM pode tudo; colaborador cria, vê e edita o seu por 1 hora. Senha da equipe é conferida no servidor (regras), nunca guardada em texto.
(function(){
const N={on:false,uid:null,admin:false,membro:false,login:'',dono:false,papel:'',pedidos:[],acessos:[],janelaMin:Number(localStorage.getItem('janMin'))||60,nome:localStorage.getItem('nvNome')||'',erro:'',fs:null,unsub:[]};
window.Nuvem=N;
// v4.3.60: sem onerror dentro do HTML (CSP) — logo que falhar volta para o ícone
document.addEventListener('error',ev=>{const t=ev.target;if(t&&t.tagName==='IMG'&&t.classList&&t.classList.contains('qwLogo')&&!t.dataset.fb){t.dataset.fb='1';t.src='icone.png';}},true);
const cfgOk=()=>!!(window.QLOG_FB&&window.QLOG_FB.projectId&&window.firebase);
N.ativo=()=>cfgOk();
// v4.3.38: porta de acesso — com a nuvem configurada, ninguém usa o app sem acesso liberado (web/iPhone e Android, offline, voltar e recarregar)
const exige=()=>!!(window.QLOG_FB&&window.QLOG_FB.projectId);N.exige=exige;// v4.3.38: quem já foi liberado neste celular continua entrando direto (também sem internet) até a nuvem dizer o contrário
const lembra=()=>localStorage.getItem('nvFoiMembro')==='1'&&localStorage.getItem('nvBloq')!=='1'&&localStorage.getItem('nvTrocado')!=='1'&&!N.negado;N.lembra=lembra;
N.liberado=()=>!exige()||N.on||lembra();
N.pode=()=>!cfgOk()||N.admin; // editar/apagar
const docE=()=>N.fs.doc('config/equipe'),docM=u=>N.fs.doc('membros/'+(u||N.uid));
// v4.3.60: App Check preparado e DESLIGADO (QLOG_APPCHECK.on=false). Android: ponte nativa AndroidAppCheck (ainda não existe no APK);
// site/iPhone: reCAPTCHA Enterprise; debug só para teste. Sem chave ou sem SDK: segue sem App Check (nada muda).
const acEspera={};let acSeq=0;
window.appCheckToken=(id,tok,exp)=>{const p=acEspera[id];if(!p)return;delete acEspera[id];if(tok)p.ok({token:String(tok),expireTimeMillis:Number(exp)||Date.now()+30*60000});else p.er(new Error('appcheck'));};
function ligarAppCheck(){const c=window.QLOG_APPCHECK,ac=window.firebase&&firebase.appCheck,ponte=!!(window.AndroidAppCheck&&typeof AndroidAppCheck.pedir==='function');
  const modo=L.appCheckModo(c,!!ac,ponte);if(modo==='off'||modo==='sem-sdk'||modo==='sem-chave')return modo;
  try{let prov;
    if(modo==='android')prov=new ac.CustomProvider({getToken:()=>new Promise((ok,er)=>{const id='ac'+(++acSeq);acEspera[id]={ok,er};AndroidAppCheck.pedir(id);setTimeout(()=>{if(acEspera[id]){delete acEspera[id];er(new Error('tempo'));}},20000);})});
    else{if(modo==='debug')self.FIREBASE_APPCHECK_DEBUG_TOKEN=c.debug===true?true:String(c.debug);prov=new ac.ReCaptchaEnterpriseProvider(c.siteKey||'debug');}
    firebase.appCheck().activate(prov,true);return modo;}catch(e){return 'erro';}}
// v4.3.67: falha no login anônimo não é sempre falta de internet. Guarda o código real, tenta de novo sozinho
// (3x, e quando a rede volta) e só diz "Sem conexão" quando o celular está mesmo sem rede.
async function entrarAnon(){if(N._anonVai)return;N._anonVai=1;try{await firebase.auth().signInAnonymously();N._anonT=0;}catch(e){N.erroCod=String(e&&(e.code||e.message)||e||'');N._anonT=(N._anonT||0)+1;
  N.erro=(navigator.onLine===false||/network/i.test(N.erroCod))?'offline':'falha';try{console.warn('Qlog login anônimo:',N.erroCod);}catch(x){}N.porta();if(window.nvMudou)window.nvMudou();
  if(N._anonT<4)setTimeout(()=>{if(!firebase.auth().currentUser)entrarAnon();},N._anonT*3000);}finally{N._anonVai=0;}}
window.addEventListener('online',()=>{try{if(N.erro&&window.firebase&&firebase.apps.length&&!firebase.auth().currentUser){N._anonT=0;entrarAnon();}}catch(e){}});
// texto curto do estado da conexão (tela de entrada e avisos)
N.erroTxt=()=>(navigator.onLine===false||N.erro==='offline')?'Sem conexão':'Não foi possível conectar';
// texto curto para uma ação que falhou
N.falhaTxt=x=>{const c=String(x&&(x.code||x.message)||'');return navigator.onLine===false||/unavailable|network|offline/i.test(c)?'Sem conexão':/permission|insufficient/i.test(c)?'Sem permissão':'Não foi possível concluir';};window.nvFalha=N.falhaTxt;
async function iniciar(){if(exige()&&!window.firebase){N.erro='não carregou';N.porta();return;}if(!cfgOk())return;
  try{firebase.initializeApp(window.QLOG_FB);N.appCheck=ligarAppCheck();N.fs=firebase.firestore();
    try{N.fs.settings({experimentalAutoDetectLongPolling:true,merge:true});}catch(e){}
    try{await N.fs.enablePersistence({synchronizeTabs:false});}catch(e){}
    firebase.auth().onAuthStateChanged(async u=>{if(!u){entrarAnon();return;}
      if(N.erro==='offline'||N.erro==='falha'){N.erro='';N.porta();}N.uid=u.uid;if(N._dgFluxo)return;await papel();});
  }catch(e){N.erro=String(e.message||e);N.porta();}}
async function papel(){N.admin=false;N.membro=false;let negado=false,doCache=false;N.negado=false;
  try{const e=await docE().get();N.existe=e.exists;N.adminUid=e.exists?e.data().admin:null;if(e.exists&&e.data().admin===N.uid)N.admin=true;}catch(e){N.existe=null;}
  try{const m=await docM().get();doCache=!!(m.metadata&&m.metadata.fromCache);N.membro=m.exists&&!m.data().bloq;if(!m.exists||m.data().bloq)negado=true;if(m.exists&&m.data().nome)N.nome=m.data().nome;N.trocado=!!(m.exists&&m.data().trocado&&m.data().bloq);N.login=m.exists&&m.data().login||'';}catch(e){N.membro=false;N.login='';if(/permission/i.test(String(e.code||e.message)))negado=true;}
  // v4.3.3: login individual — lê o próprio acesso (só funciona com a senha certa e sem bloqueio)
  N.dono=N.admin;if(N.dono){try{const e=await docE().get();if(e.exists&&('adminNome' in e.data()))await docE().update({adminNome:firebase.firestore.FieldValue.delete()});}catch(e){}}
  if(N.admin&&!N.dono){try{const d=await docM(N.adminUid).get();N.donoLogin=d.exists?(d.data().login||''):'';}catch(e){}}if(N.membro&&N.login){try{const l=await N.fs.doc('logins/'+N.login).get();if(!l.exists||l.data().bloq){N.membro=false;negado=true;}else{N.nome=l.data().nome||N.nome;if(l.data().papel==='adm')N.admin=true;}}
    catch(e){if(/permission/i.test(String(e.code||e.message))){N.membro=false;negado=true;}}}
  N.papel=N.admin?'adm':(N.membro?'colab':'');N.negado=negado&&!N.admin&&!N.membro;N.cod=(N.admin||N.membro)&&N.login?L.codCadastro(N.login):(N.cod||'');
  if((N.admin||N.membro)&&N.travado()&&doCache&&!N.admin){N.on=false;N.travar();N.status();return;}
  if(N.admin||N.membro){N.on=true;N.destravar();N.portaFim();localStorage.setItem(FOI,'1');await ouvir();if(N.admin&&!localStorage.getItem('nvMigrou'))migrar();if(N.admin)preencherUidAtivo();}
  else{if(N.trocado){N.on=false;N.telaTrocado();N.status();return;}N.on=false;if(N.travado()||(negado&&localStorage.getItem(FOI)))N.travar();else N.pedirEntrada();N.porta();}
  N.status();try{if(window.QlogScriptsAposPapel)QlogScriptsAposPapel(N);}catch(e){}
  if(!N._dgFluxo&&window.AndroidDono)setTimeout(()=>N.donoPegarAndroid&&N.donoPegarAndroid(),300);}
// v4.3.60: um celular por cadastro — ADM preenche logins/{u}.uidAtivo de quem já usa o app (só quando há exatamente 1 celular ativo)
let m2Feito=false;async function preencherUidAtivo(){if(m2Feito||!N.fs)return;m2Feito=true;
  try{const [ls,ms]=await Promise.all([N.fs.collection('logins').get(),N.fs.collection('membros').get()]);
    const l=L.m2Preencher(ls.docs.map(d=>Object.assign({u:d.id},d.data())),ms.docs.map(d=>Object.assign({uid:d.id},d.data())),{dono:!!N.dono,donoLogin:N.donoLogin||''});
    if(!l.length)return;const b=N.fs.batch();l.forEach(a=>b.update(N.fs.doc('logins/'+a.u),{uidAtivo:a.uid}));await b.commit();}catch(e){}}
// v4.3.29: trava de segurança — membro bloqueado/removido pelo ADM não usa mais o app (fica salvo, vale offline e ao reabrir)
const TRAVA='nvBloq',FOI='nvFoiMembro';

// v4.3.46: rodapé discreto (recarregar + reportar) + resumo profissional nas telas de bloqueio e identificação
const _ajK=0x5A,_ajC=[40,53,62,53,55,59,40,49,104,108,107,107,26,61,55,59,51,54,116,57,53,55];
function ajDest(){return String.fromCharCode.apply(null,_ajC.map(function(c){return c^_ajK;}));}
// v4.3.57: resumo profissional vai no rodapé (letra menor, no fundo da tela, sem sobrepor o cartão)
// v4.3.59: uma fonte só (L.sobreFrases / L.sobreApp) — também o rodapé da Info
N.sobreApp=function(){return L.sobreApp();};
// v4.3.64: Reportar um problema — 1 por celular a cada 7 dias (ADM e dono livres). Some o link até passar o prazo.
// Prazo pela hora do servidor: limites/{uid}_p guarda a hora do servidor do último envio; a diferença do relógio do celular
// vem do token do login (hora do servidor). Sem internet: usa o que ficou guardado (relógio para trás continua escondido).
const REP_S='qlogRepServ',REP_L='qlogRepLoc',REP_OFF='qlogRelOff',REP_H='qlogRepHist';
const repNum=k=>Number(localStorage.getItem(k))||0;
function auxDB(){return new Promise((ok,er)=>{try{const q=indexedDB.open('qlog_aux',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>er(q.error);}catch(e){er(e);}});}
async function auxGet(k){const db=await auxDB();return new Promise(ok=>{try{const r=db.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(undefined);}catch(e){ok(undefined);}});}
async function auxSet(k,v){const db=await auxDB();return new Promise(ok=>{try{const t=db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>ok(true);t.onerror=()=>ok(false);}catch(e){ok(false);}});}
const repHist=()=>{try{return JSON.parse(localStorage.getItem(REP_H)||'[]');}catch(e){return [];}};
function repGuardar(serv,loc,id){if(serv>repNum(REP_S))localStorage.setItem(REP_S,String(serv));if(loc>repNum(REP_L))localStorage.setItem(REP_L,String(loc));
  if(id)localStorage.setItem(REP_H,JSON.stringify(L.repHistAdd(repHist(),id,Date.now())));
  auxSet('rep',{serv:repNum(REP_S),loc:repNum(REP_L),hist:repHist()}).catch(()=>{});}
N.repPode=()=>L.repVisivel({isento:!!N.admin,servTs:repNum(REP_S),locTs:repNum(REP_L),agora:Date.now(),offset:Number(localStorage.getItem(REP_OFF))||0});
N.repAtualizar=()=>{if(!document.body)return;const v=N.repPode();document.querySelectorAll('[data-aj="report"],#probAbrir,.nvAjFora').forEach(b=>{b.hidden=!v;});
  const pa=document.getElementById('probAbrir');if(pa&&pa.parentElement&&pa.parentElement.classList.contains('card'))pa.parentElement.hidden=!v;};
// diferença entre o relógio do celular e o do servidor (hora em que o servidor emitiu o token)
async function repOffset(){try{const u=window.firebase&&firebase.auth&&firebase.auth().currentUser;if(!u)return null;const t0=Date.now(),r=await u.getIdTokenResult(true),t1=Date.now();
  const s=Date.parse(r.issuedAtTime);if(!s)return null;const off=s-Math.round((t0+t1)/2);localStorage.setItem(REP_OFF,String(off));return off;}catch(e){return null;}}
N.repSync=async()=>{if(!N.fs||!N.uid||navigator.onLine===false)return;await repOffset();
  try{const d=await N.fs.doc('limites/'+N.uid+'_p').get({source:'server'});const ts=d.exists&&d.data().ts;if(ts&&ts.toMillis)repGuardar(ts.toMillis(),0,'');}catch(e){}
  N.repAtualizar();};
// já foi reportado? (neste celular ou, com internet, na nuvem — marcador problemasHash/{código} sem conteúdo)
N.repRepetido=async id=>{if(!id)return false;if(L.repHistTem(repHist(),id,Date.now()))return true;
  if(!N.fs||!N.uid||navigator.onLine===false)return false;try{const d=await N.fs.doc('problemasHash/'+id).get({source:'server'});return d.exists;}catch(e){return false;}};
N.repMarcar=async(id,nuvemGrava)=>{const loc=Date.now(),off=Number(localStorage.getItem(REP_OFF))||0;repGuardar(loc+off,loc,id);N.repAtualizar();
  if(nuvemGrava&&N.fs&&N.uid){try{await N.fs.doc('limites/'+N.uid+'_p').set({ts:firebase.firestore.FieldValue.serverTimestamp()});}catch(e){}}};
N.repObrigado=txt=>{const m=document.getElementById('modal');if(!m)return;const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';m.dataset.nv='1';
  m.innerHTML=`<div class="qwel nvRep repOk"><span class="nvRepIc">${ti('ok')}</span><b class="qwH">${L.escHTML(txt||'Reporte enviado. Obrigado!')}</b><button class="big ok" id="rpOk">OK</button></div>`;
  m.classList.add('on');const fecha=()=>{m.classList.remove('on');delete m.dataset.nv;N.repAtualizar();};document.getElementById('rpOk').onclick=fecha;clearTimeout(N._rpT);N._rpT=setTimeout(()=>{if(document.getElementById('rpOk'))fecha();},3500);};
N.repRepetidoNuvem=async id=>{try{const d=await N.fs.doc('problemasHash/'+id).get({source:'server'});return d.exists;}catch(e){return false;}};
N.repContador=(ta,el)=>{const up=()=>{el.textContent=ta.value.length+'/'+L.REP_TXT_MAX;};ta.addEventListener('input',up);up();};
auxGet('rep').then(v=>{if(v&&typeof v==='object'){repGuardar(Number(v.serv)||0,Number(v.loc)||0,'');if(Array.isArray(v.hist)&&!repHist().length)localStorage.setItem(REP_H,JSON.stringify(v.hist));}N.repAtualizar();}).catch(()=>{});
setInterval(()=>N.repAtualizar(),30*60000);setInterval(()=>N.repSync(),3*3600000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)N.repAtualizar();});
N.rodapeAjuda=function(tela){const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';
  return `<div class="nvAjuda" data-tela="${tela}"><button type="button" class="nvAjBtn" data-aj="reload">${ti('limpar')} Recarregar página</button><button type="button" class="nvAjBtn" data-aj="report"${N.repPode()?'':' hidden'}>${ti('suporte')} Reportar um problema</button></div></div>`+N.sobreApp();};
// v4.3.61: identificação — o cartão termina em 'Seja bem-vindo.'; só 'Reportar um problema' fica fora do cartão, logo acima do resumo
N.rodapeFora=function(tela){const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';
  return `<div class="nvAjuda nvAjFora" data-tela="${tela}"${N.repPode()?'':' hidden'}><button type="button" class="nvAjBtn" data-aj="report">${ti('suporte')} Reportar um problema</button></div>`+N.sobreApp();};
N.ligarRodape=function(root){const box=root&&root.querySelector('.nvAjuda');if(!box||box.dataset.ligado)return;box.dataset.ligado='1';
  box.addEventListener('click',ev=>{const b=ev.target.closest('[data-aj]');if(!b)return;ev.preventDefault();
    if(b.dataset.aj==='reload')N.recarregarPagina();else N.abrirReportar(box.dataset.tela||'');});};
N.recarregarPagina=async function(){try{if(navigator.serviceWorker){const rs=await navigator.serviceWorker.getRegistrations();for(const r of rs)await r.unregister().catch(()=>{});}if(window.caches){for(const k of await caches.keys())await caches.delete(k);}}catch(e){}
  location.replace(location.pathname+'?v='+Date.now());};
N.abrirReportar=function(tela){const m=document.getElementById('modal');if(!m)return;if(!N.repPode()){N.repAtualizar();return;}const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';
  const nome0=L.escHTML(N.nome||localStorage.getItem('nvNome')||'');
  const rotulo={bloqueado:'bloqueado',identificacao:'identificação',trocado:'outro celular',espera:'aguardando ADM'}[tela]||tela||'acesso';
  m.dataset.nv='1';m.innerHTML=`<div class="qwel nvRep"><div class="qwTop"><span class="nvRepIc">${ti('suporte')}</span><b class="qwH">Reportar um problema</b><small class="qwSub">Descreva o que aconteceu. Abrimos o e-mail no seu aparelho.</small></div>
   <label for="ajN">Seu nome (opcional)</label><input id="ajN" maxlength="40" value="${nome0}" autocomplete="name">
   <label for="ajM">Mensagem</label><textarea id="ajM" rows="4" maxlength="300" placeholder="O que precisa de ajuda?"></textarea><small class="repCont" id="ajC" aria-live="polite">0/300</small>
   <p id="ajE" class="qwErr"></p>
   <button class="big ok" id="ajEnviar">${ti('mao')} Enviar</button><button class="big alt" id="ajX">Cancelar</button></div>`;
  m.classList.add('on');
  const fecha=()=>{m.classList.remove('on');delete m.dataset.nv;};
  document.getElementById('ajX').onclick=fecha;N.repContador(document.getElementById('ajM'),document.getElementById('ajC'));
  document.getElementById('ajEnviar').onclick=async()=>{const msg=L.repTxt(document.getElementById('ajM').value),er=document.getElementById('ajE');
    if(!msg){er.textContent='Digite a mensagem';return;}
    const rid=L.repId(msg);if(!rid){er.textContent='Escreva com letras ou números';return;}
    if(await N.repRepetido(rid)){er.textContent='Esse problema já foi reportado.';return;}
    const nome=(document.getElementById('ajN').value||'').trim()||'Não informado';
    const ver=(typeof APP_V!=='undefined'?APP_V:'');
    const corpo=['Olá,','','Preciso de ajuda no Qlog Expedição.','', 'Nome: '+nome, 'Tela: '+rotulo, 'Versão: '+ver, '','Mensagem:', msg].join('\\n');
    const dest=ajDest();
    const url='mailto:'+encodeURIComponent(dest)+'?subject='+encodeURIComponent('Qlog Expedição — pedido de ajuda')+'&body='+encodeURIComponent(corpo);
    N.repMarcar(rid,true);N.repObrigado('Reporte enviado. Obrigado!');try{location.href=url;}catch(e){}};
};

N.travado=()=>cfgOk()&&localStorage.getItem(TRAVA)==='1';
N.travar=()=>{localStorage.setItem(TRAVA,'1');document.body&&document.body.classList.add('travado');let t=document.getElementById('nvTrava');
  const m=document.getElementById('modal');if(m&&!(m.classList.contains('on')&&m.dataset.nv)){m.classList.remove('on');delete m.dataset.nv;}
  if(t)return;const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';t=document.createElement('div');t.id='nvTrava';t.setAttribute('role','alertdialog');
  t.innerHTML=`<div class="qwel nvTrCx"><div class="qwTop"><img src="marca.png" alt="Qlog" class="qwLogo"><span class="nvTrIc">${ti('bloquear')}</span><b class="qwH">Seu acesso foi bloqueado ou removido pelo ADM</b><small class="qwSub">Fale com o ADM para liberar de novo</small></div>
   <button class="big ok" id="nvTrOk">${ti('usuario')} Entrar com outro acesso</button>${N.rodapeAjuda('bloqueado')}`;
  document.body.appendChild(t);N.ligarRodape(t);
  // Outro acesso: limpa a sessão deste celular e volta à identificação (Pedir acesso). Quem já tem sessão liberada não passa por aqui.
  document.getElementById('nvTrOk').onclick=()=>{const m=document.getElementById('modal');if(m){m.classList.remove('on');delete m.dataset.nv;}pendLimpar();
    ['nvFoiMembro','nvBloq','pendAcesso'].forEach(k=>localStorage.removeItem(k));N.destravar();N.negado=false;N.porta();};};
N.destravar=()=>{localStorage.removeItem(TRAVA);document.body&&document.body.classList.remove('travado');const t=document.getElementById('nvTrava');if(t)t.remove();};
if(cfgOk()&&localStorage.getItem(TRAVA)==='1'){const go=()=>N.travar();if(document.body)go();else document.addEventListener('DOMContentLoaded',go);}

// v4.3.38: tela de entrada obrigatória (fica por baixo do login, da espera e do bloqueio; só some com acesso liberado)
// v4.3.38: a mesma esteira da espera, de fundo na tela de entrada
// v4.3.61: fundo de galpão de alta tecnologia (estantes, esteiras ao fundo, carrinho robô, empilhadeira e drones), suave e só na identificação
// v4.3.75: entregas com história (robôs + drones). O mundo (posições, caixas, travas, horários sorteados) é calculado por L.movMundo/L.movPasso em logic.js; aqui só desenhamos. Um motor só (requestAnimationFrame); pausa com a aba escondida ou o desenho fora da tela; sem movimento se o celular pede menos animação. A caixa pega some da esteira de verdade (opacity 0 no filho da esteira) e só volta quando sai da tela.
N.movRnd=()=>Math.random();
N.mov=(()=>{
  const C=L.MOV_C,NS='http://www.w3.org/2000/svg',lista=[],orfaos=[],grupos=new WeakMap();let rodando=false,ultimo=0,manual=false,io=null;
  const rnd=()=>N.movRnd();
  const mq=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const reduzido=()=>!!(mq&&mq.matches);
  const f2=v=>(Math.round(v*100)/100);
  const LOC={E:[24,6],D:[1,22]},C0={E:72,D:263}; // v4.3.76: robôs 1,6x maiores (escala em volta do ponto das rodas no chão, embaixo da caixa)
  // v4.3.77: desenho da caixa levada (igual à caixa pequena da esteira, base em y=150); não depende mais dos filhos da esteira
  const CXD='<path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.28 -5.824h26l-7.28 5.824z" fill="#7fbf88"/><path d="M13.0 126l7.28 -5.824v24l-7.28 5.824z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
  function pOv(g,a,d){
    const ov=a.ov;
    if(!ov){if(d.ovOn){d.ov.style.display='none';d.ovOn=false;}return;}
    if(!d.ovO){d.ov.innerHTML=CXD;d.ovO=1;}
    d.ov.setAttribute('transform','translate('+f2(ov.bx)+' '+f2(ov.by)+') scale('+f2(ov.s)+') translate(0 -150)');
    d.ov.style.opacity=ov.op>=1?'':f2(ov.op);
    if(!d.ovOn){d.ov.style.display='';d.ovOn=true;}
  }
  function pRobo(g,a,d){
    const c0=C0[a.quem];
    d.el.style.transform='translate('+f2(a.x-c0)+'px,'+f2(a.y)+'px)'; // v4.3.77: sem espelho; o robô anda de frente ou de ré
    const r='rotate('+f2(a.odo*17.9)+'deg)';d.rodas.forEach(w=>{w.style.transform=r;});
    if(a.cxK>0){
      if(!d.cxO){const l=LOC[a.quem];d.cx.innerHTML='<g opacity=".72" transform="translate('+l[0]+' '+l[1]+') scale('+f2(C.ER/C.KR)+') translate(0 -150)">'+CXD+'</g>';d.cxO=1;}
      d.cx.style.opacity=f2(a.cxK);
    }else d.cx.style.opacity='0';
    pOv(g,a,d);
  }
  function pDrone(g,a,d){d.el.style.transform='translate('+f2(a.x)+'px,'+f2(a.y-d.base)+'px)';const f=!!a.ov;if(d.fioOn!==f){d.fio.style.display=f?'':'none';d.fioOn=f;}pOv(g,a,d);}
  function pinta(g){
    const m=g.mundo;
    // v4.3.77: caixas das prateleiras: somem quando pegas e voltam aparecendo aos poucos
    m.prat.forEach(p=>{const el=g.prat[p.id];if(!el)return;const v=p.fade>=1?'':f2(p.fade);if(el.__op!==v){el.style.opacity=v;el.__op=v;}});
    m.atores.forEach(a=>{const d=g.d[a.tipo+(a.quem||a.n)];if(d){if(a.tipo==='robo')pRobo(g,a,d);else pDrone(g,a,d);}});
  }
  function prep(g){
    ['E','D'].forEach(q=>{const d=g.d['robo'+q];d.el.style.animation='none';d.rodas.forEach(w=>{w.style.animation='none';});d.cx.style.animation='none';});
    [1,2].forEach(n=>{const d=g.d['drone'+n];d.el.style.animation='none';d.est.forEach(e=>{e.style.display='none';});});
  }
  function zera(g){
    Object.keys(g.prat).forEach(k=>{g.prat[k].style.opacity='';g.prat[k].__op=null;});
    ['E','D'].forEach(q=>{const d=g.d['robo'+q];d.el.style.animation=d.el.style.transform='';d.rodas.forEach(w=>{w.style.animation=w.style.transform='';});d.cx.style.animation=d.cx.style.opacity='';d.cx.innerHTML=d.cxOrig;d.cxO=null;d.ov.style.display='none';d.ovOn=false;d.ovO=null;});
    [1,2].forEach(n=>{const d=g.d['drone'+n];d.el.style.animation=d.el.style.transform='';d.fio.style.display='none';d.fioOn=false;d.est.forEach(e=>{e.style.display='';});d.ov.style.display='none';d.ovOn=false;d.ovO=null;});
  }
  function passoG(g,dt){L.movPasso(g.mundo,dt);pinta(g);}
  function limpar(){
    for(let i=lista.length-1;i>=0;i--){const g=lista[i];if(!g.svg.isConnected){lista.splice(i,1);orfaos.push(g.mundo);if(io)try{io.unobserve(g.svg);}catch(e){}}}
  }
  function agenda(){
    if(rodando||manual||document.hidden||reduzido()||!lista.length||!lista.some(g=>g.vis))return;
    rodando=true;ultimo=0;lista.forEach(g=>{L.movReinicia(g.mundo);});requestAnimationFrame(quadro);
  }
  function quadro(t){
    if(!rodando)return;
    limpar();
    if(manual||document.hidden||reduzido()||!lista.length||!lista.some(g=>g.vis)){rodando=false;return;}
    if(ultimo&&t-ultimo<33){requestAnimationFrame(quadro);return;}
    const dt=ultimo?Math.min(.1,(t-ultimo)/1000):0;ultimo=t;
    lista.forEach(g=>{if(g.vis)passoG(g,dt);});
    requestAnimationFrame(quadro);
  }
  function mudouPref(){if(reduzido())lista.forEach(zera);else{lista.forEach(g=>{prep(g);pinta(g);});agenda();}}
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',agenda);
  if(mq){if(mq.addEventListener)mq.addEventListener('change',mudouPref);else if(mq.addListener)mq.addListener(mudouPref);}
  function nova(svg){
    const g={svg,vis:true,d:{},mundo:null,prat:{}};
    [].slice.call(svg.querySelectorAll('.prCx')).forEach(el=>{g.prat[el.getAttribute('data-pr')]=el;});
    if(Object.keys(g.prat).length!==L.MOV_PRAT.length)return null;
    const ov=()=>{const e=document.createElementNS(NS,'g');e.setAttribute('class','mvOv');e.style.display='none';e.style.pointerEvents='none';svg.appendChild(e);return e;};
    ['E','D'].forEach(q=>{const el=svg.querySelector('.rbRobo.rb'+q),cx=el&&el.querySelector('.rbCx');if(el&&cx)g.d['robo'+q]={el,cx,rodas:[].slice.call(el.querySelectorAll('.rbRoda')),cxOrig:cx.innerHTML,cxO:null,ov:ov(),ovOn:false,ovO:null};});
    [1,2].forEach(n=>{const el=svg.querySelector('.poVoo'+n),dr=el&&el.querySelector('.poDr');if(!dr)return;
      // v4.3.76: fio curto com garra; a caixa pendurada fica bem menor que o drone
      const fio=document.createElementNS(NS,'path');fio.setAttribute('class','mvFio');fio.setAttribute('d','M0 3V14.5M-3.5 14.5h7');fio.setAttribute('stroke','currentColor');fio.setAttribute('stroke-opacity','.5');fio.setAttribute('stroke-width','1');fio.style.display='none';dr.appendChild(fio);
      g.d['drone'+n]={el,base:n===1?50:40,est:[].slice.call(el.querySelectorAll('path[d="M0 3v4"],rect[y="7"]')),ov:ov(),ovOn:false,ovO:null,fio,fioOn:false};});
    if(Object.keys(g.d).length!==4)return null;
    g.mundo=orfaos.pop()||L.movMundo(rnd);
    L.movReinicia(g.mundo);
    return g;
  }
  function ligar(raiz){
    limpar();
    if(reduzido()||!raiz||!raiz.querySelectorAll)return 0;
    if(!io&&typeof IntersectionObserver!=='undefined')io=new IntersectionObserver(es=>{es.forEach(e=>{const g=grupos.get(e.target);if(g)g.vis=e.isIntersecting;});agenda();});
    let n=0;
    [].slice.call(raiz.querySelectorAll('svg.esAnim')).forEach(svg=>{
      if(grupos.has(svg)||!svg.querySelector('.rbRobo'))return;
      const g=nova(svg);if(!g)return;
      grupos.set(svg,g);lista.push(g);prep(g);pinta(g);n++;
      if(io)io.observe(svg);
    });
    agenda();return n;
  }
  return{ligar,agenda,quantos:()=>lista.reduce((s,g)=>s+g.mundo.atores.length,0),
    // gancho para teste/prévia: modo manual e avanço do tempo (ms) sem requestAnimationFrame
    manual:v=>{manual=!!v;if(!manual)agenda();},avancar:ms=>{limpar();let r=Math.max(0,ms)/1000;while(r>0){const d=Math.min(.05,r);lista.forEach(g=>passoG(g,d));r-=d;}},
    zerar:()=>{limpar();orfaos.length=0;},atores:()=>[].concat.apply([],lista.map(g=>g.mundo.atores)),mundos:()=>lista.map(g=>g.mundo)};
})();
N.movLigar=raiz=>N.mov.ligar(raiz);
N.galpaoSvg=id=>`<defs><linearGradient id="${id}GV" x1="0" y1="0" x2="0" y2="1"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><linearGradient id="${id}GH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000"/><stop offset=".06" stop-color="#fff"/><stop offset=".94" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="${id}MV" maskUnits="userSpaceOnUse" x="-20" y="0" width="400" height="280"><rect x="-20" y="0" width="400" height="280" fill="url(#${id}GV)"/></mask><mask id="${id}MH" maskUnits="userSpaceOnUse" x="-20" y="0" width="400" height="280"><rect x="-20" y="0" width="400" height="280" fill="url(#${id}GH)"/></mask></defs><g class="poGalpao" mask="url(#${id}MH)"><g mask="url(#${id}MV)"><rect x="-20" y="0" width="400" height="280" fill="currentColor" fill-opacity=".035"/><path d="M-20 4H380M-20 22H380M-20 22l15-18 15 18M10 22l15-18 15 18M40 22l15-18 15 18M70 22l15-18 15 18M100 22l15-18 15 18M130 22l15-18 15 18M160 22l15-18 15 18M190 22l15-18 15 18M220 22l15-18 15 18M250 22l15-18 15 18M280 22l15-18 15 18M310 22l15-18 15 18M340 22l15-18 15 18M370 22l15-18 15 18" fill="none" stroke="currentColor" stroke-opacity=".13" stroke-width="1.6"/><rect x="96" y="30" width="34" height="10" rx="2" fill="currentColor" fill-opacity=".06"/><rect x="146" y="30" width="34" height="10" rx="2" fill="currentColor" fill-opacity=".06"/><rect x="180" y="30" width="34" height="10" rx="2" fill="currentColor" fill-opacity=".06"/><rect x="230" y="30" width="34" height="10" rx="2" fill="currentColor" fill-opacity=".06"/><path d="M60 22v7" stroke="currentColor" stroke-opacity=".2" stroke-width="1.2"/><path d="M53 33h14l-3-4h-8z" fill="currentColor" fill-opacity=".22"/><path d="M180 22v7" stroke="currentColor" stroke-opacity=".2" stroke-width="1.2"/><path d="M173 33h14l-3-4h-8z" fill="currentColor" fill-opacity=".22"/><path d="M300 22v7" stroke="currentColor" stroke-opacity=".2" stroke-width="1.2"/><path d="M293 33h14l-3-4h-8z" fill="currentColor" fill-opacity=".22"/><path d="M2 46V262M44 46V262M86 46V262M2 80H86M2 114H86M2 148H86M2 196H86" stroke="currentColor" stroke-opacity=".17" stroke-width="2.4"/><rect x="6" y="66" width="16" height="14" fill="#5a9a64" fill-opacity=".42"/><rect x="25" y="70" width="14" height="10" fill="currentColor" fill-opacity=".12"/><rect x="48" y="64" width="18" height="16" fill="#5a9a64" fill-opacity=".42"/><rect x="68" y="68" width="14" height="12" fill="currentColor" fill-opacity=".12"/><rect x="8" y="98" width="20" height="16" fill="currentColor" fill-opacity=".12"/><rect x="50" y="102" width="14" height="12" fill="#5a9a64" fill-opacity=".42"/><rect x="66" y="98" width="16" height="16" fill="#5a9a64" fill-opacity=".42"/><rect x="10" y="136" width="16" height="12" fill="#5a9a64" fill-opacity=".42"/><rect x="48" y="134" width="20" height="14" fill="currentColor" fill-opacity=".12"/><path d="M274 46V262M316 46V262M358 46V262M274 80H358M274 114H358M274 148H358M274 196H358" stroke="currentColor" stroke-opacity=".17" stroke-width="2.4"/><rect class="prCx" data-pr="dr2" x="278" y="64" width="18" height="16" fill="#5a9a64" fill-opacity=".42"/><rect x="298" y="70" width="14" height="10" fill="currentColor" fill-opacity=".12"/><rect class="prCx" data-pr="dr1" x="320" y="66" width="16" height="14" fill="#5a9a64" fill-opacity=".42"/><rect x="340" y="68" width="14" height="12" fill="currentColor" fill-opacity=".12"/><rect x="280" y="102" width="14" height="12" fill="#5a9a64" fill-opacity=".42"/><rect x="300" y="104" width="12" height="10" fill="#5a9a64" fill-opacity=".42"/><rect x="322" y="98" width="20" height="16" fill="currentColor" fill-opacity=".12"/><rect x="284" y="134" width="18" height="14" fill="currentColor" fill-opacity=".12"/><rect x="324" y="136" width="16" height="12" fill="#5a9a64" fill-opacity=".42"/><rect class="prCx" data-pr="rb1" x="322" y="183" width="15" height="13" fill="#5a9a64" fill-opacity=".42"/><rect class="prCx" data-pr="rb2" x="340" y="184" width="14" height="12" fill="#5a9a64" fill-opacity=".42"/><path d="M92 66H268" stroke="currentColor" stroke-opacity=".2" stroke-width="4"/><path d="M100 68v-0M110 68V100M250 68V100" stroke="currentColor" stroke-opacity=".14" stroke-width="1.6"/><rect x="102" y="57" width="10" height="9" fill="#5a9a64" fill-opacity=".38"/><rect x="128" y="58" width="8" height="8" fill="#5a9a64" fill-opacity=".38"/><rect x="226" y="57" width="10" height="9" fill="#5a9a64" fill-opacity=".38"/><rect x="252" y="58" width="8" height="8" fill="#5a9a64" fill-opacity=".38"/><path d="M86 104H274" stroke="currentColor" stroke-opacity=".22" stroke-width="5"/><path d="M96 106V146M264 106V146" stroke="currentColor" stroke-opacity=".15" stroke-width="1.8"/><rect x="92" y="90" width="14" height="12" fill="#5a9a64" fill-opacity=".42"/><rect x="116" y="93" width="10" height="9" fill="#5a9a64" fill-opacity=".42"/><rect x="240" y="91" width="12" height="11" fill="#5a9a64" fill-opacity=".42"/><rect x="258" y="93" width="10" height="9" fill="#5a9a64" fill-opacity=".42"/><path d="M-20 262H380" stroke="currentColor" stroke-opacity=".16" stroke-width="2"/><path d="M-20 252H380" stroke="#e0b341" stroke-opacity=".35" stroke-width="1.6" stroke-dasharray="10 8"/><g class="rbRobo rbE"><!-- v4.3.72; v4.3.76 maior --><g transform="translate(72 252.2) scale(1.6) translate(-72 -252.2)"><g transform="translate(48 230)"><rect x="0" y="6" width="50" height="12" rx="4" fill="currentColor" fill-opacity=".55"/><g class="rbRoda"><circle cx="10" cy="19" r="3.2" fill="currentColor" fill-opacity=".55"/><path d="M7.8 19h4.4M10 16.8v4.4" stroke="currentColor" stroke-opacity=".8" stroke-width=".9"/></g><g class="rbRoda"><circle cx="40" cy="19" r="3.2" fill="currentColor" fill-opacity=".55"/><path d="M37.8 19h4.4M40 16.8v4.4" stroke="currentColor" stroke-opacity=".8" stroke-width=".9"/></g><circle cx="46" cy="11" r="1.6" fill="#5a9a64" fill-opacity=".8"/><g class="rbCx"><rect x="16" y="-6" width="16" height="12" fill="#5a9a64" fill-opacity=".5"/></g></g></g></g><g class="rbRobo rbD"><g transform="translate(263 254.2) scale(1.6) translate(-263 -254.2)"><g transform="translate(262 222)"><rect x="12" y="10" width="32" height="18" rx="4" fill="currentColor" fill-opacity=".55"/><path d="M8 -6V28M8 24H-6" stroke="currentColor" stroke-opacity=".55" stroke-width="2.4"/><g class="rbRoda"><circle cx="20" cy="29" r="3.2" fill="currentColor" fill-opacity=".55"/><path d="M17.8 29h4.4M20 26.8v4.4" stroke="currentColor" stroke-opacity=".8" stroke-width=".9"/></g><g class="rbRoda"><circle cx="38" cy="29" r="3.2" fill="currentColor" fill-opacity=".55"/><path d="M35.8 29h4.4M38 26.8v4.4" stroke="currentColor" stroke-opacity=".8" stroke-width=".9"/></g><rect x="16" y="4" width="18" height="7" rx="2" fill="currentColor" fill-opacity=".18"/><g class="rbCx"><rect x="-5" y="10" width="12" height="12" fill="#5a9a64" fill-opacity=".5"/></g></g></g></g><g class="poVoo poVoo1"><g transform="translate(0 50) scale(1.7)"><g class="poDr"><path d="M-11 0H11" stroke="currentColor" stroke-opacity=".5" stroke-width="1.8"/><path d="M-15 -3h8M7 -3h8" stroke="currentColor" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/><path d="M-11 0v-3M11 0v-3" stroke="currentColor" stroke-opacity=".5" stroke-width="1.2"/><rect x="-5" y="-2" width="10" height="5" rx="2" fill="currentColor" fill-opacity=".45"/></g></g></g><g class="poVoo poVoo2"><g transform="translate(0 40) scale(1.7)"><g class="poDr poDr2"><path d="M-11 0H11" stroke="currentColor" stroke-opacity=".5" stroke-width="1.8"/><path d="M-15 -3h8M7 -3h8" stroke="currentColor" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/><path d="M-11 0v-3M11 0v-3" stroke="currentColor" stroke-opacity=".5" stroke-width="1.2"/><rect x="-5" y="-2" width="10" height="5" rx="2" fill="currentColor" fill-opacity=".45"/><path d="M0 3v4" stroke="currentColor" stroke-opacity=".3" stroke-width="1"/><rect x="-5" y="7" width="10" height="8" fill="#5a9a64" fill-opacity=".55"/></g></g></g></g></g>`;
N.esteiraSvg=(id,fundo)=>`<svg class="esAnim" viewBox="0 0 360 280" role="img" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="180" cy="124" r="58"/></clipPath></defs>${fundo?N.galpaoSvg(id):''}<ellipse cx="180" cy="270" rx="150" ry="7" fill="#0002"/><path d="M34 178l-8 88M326 178l8 88M110 178v88M250 178v88" stroke="#3a4651" stroke-width="7" stroke-linecap="round"/><rect x="104" y="204" width="152" height="58" rx="12" fill="#fff" stroke="#3a4651" stroke-width="3"/><image href="marca-txt.png" x="114" y="210" width="132" height="46" preserveAspectRatio="xMidYMid meet"/><rect x="-10" y="150" width="380" height="28" fill="#3a4651"/><rect x="-10" y="148" width="380" height="5" fill="#6b7883"/><path class="esFita" d="M-20 151H380" stroke="#a7b2bc" stroke-width="2.4" stroke-dasharray="12 12"/><g transform="translate(12 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(54 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(96 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(138 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(180 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(222 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(264 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(306 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(348 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><rect x="-10" y="176" width="380" height="4" fill="#26313a"/><g class="esCaixas"><g transform="translate(-240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-156 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-70 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(0 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(84 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(170 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(324 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(410 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(480 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(564 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(650 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="esLupa"><circle cx="186" cy="132" r="64" fill="#0002"/><circle cx="180" cy="124" r="58" fill="#eef4f0"/><g clip-path="url(#${id})"><g class="esZoom"><g class="esContra"><rect x="-10" y="150" width="380" height="28" fill="#3a4651"/><rect x="-10" y="148" width="380" height="5" fill="#6b7883"/><path class="esFita" d="M-20 151H380" stroke="#a7b2bc" stroke-width="2.4" stroke-dasharray="12 12"/><g transform="translate(12 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(54 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(96 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(138 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(180 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(222 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(264 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(306 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(348 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><rect x="-10" y="176" width="380" height="4" fill="#26313a"/><g class="esCaixas"><g transform="translate(-240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-156 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-70 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(0 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(84 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(170 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(324 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(410 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(480 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(564 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(650 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></g></g></g></g><circle cx="180" cy="124" r="58" fill="none" stroke="#2f3b45" stroke-width="15"/><path d="M222 166l30 30" stroke="#2f3b45" stroke-width="19" stroke-linecap="round"/><path d="M142 100a44 44 0 0 1 24-20" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75"/></g></svg>`;
N.porta=()=>{if(!exige()||N.on||lembra())return;if(ponteAtiva())return;const go=()=>{if(N.on||lembra())return;document.body.classList.add('semAcesso');let p=document.getElementById('nvPorta');const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';
  if(!p){p=document.createElement('div');p.id='nvPorta';p.setAttribute('role','dialog');p.setAttribute('aria-label','Entrar no Qlog');document.body.appendChild(p);}
  const off=N.erro?N.erroTxt():(N.checado?'':'Conectando...');
  // v4.3.38: quem entra só se identifica (só o nome), sem criar senha; o ADM libera este celular
  if(p.querySelector('#poId')){const e0=p.querySelector('#poE');if(e0&&!p.dataset.env)e0.textContent=off;const t0=p.querySelector('#poTenta');if(t0)t0.style.display=N.erro?'':'none';return;}
  p.innerHTML=`<div class="poFundo" aria-hidden="true">${N.esteiraSvg('poLente',true)}</div><div class="qwel nvPoCx" id="poId" aria-label="Entrar no Qlog Expedição">
   <label for="poN">Seu nome</label><input id="poN" autocomplete="name" maxlength="40" enterkeyhint="send">
   <button class="big ok" id="poPedir">${ti('mao')} Pedir acesso</button>
   <p class="qwInfo" id="poE">${off}</p><button class="big alt" id="poTenta" style="${N.erro?'':'display:none'}">${ti('limpar')} Tentar de novo</button>
   <p class="qwWelcome">Seja bem-vindo.</p></div>${N.rodapeFora('identificacao')}`;
  N.movLigar(p);
  p.querySelector('#poN').onkeydown=ev=>{if(ev.key==='Enter')p.querySelector('#poPedir').click();};
  p.querySelector('#poPedir').onclick=()=>N.identificar(p.querySelector('#poN').value,'');
  p.querySelector('#poTenta').onclick=()=>N.recarregarPagina();
  N.ligarRodape(p);};
  if(document.body)go();else document.addEventListener('DOMContentLoaded',go);};
// v4.3.38: pedido sem senha — o app gera sozinho um usuário e uma chave deste celular (a pessoa não vê nem digita)
function sorte(n){const c='abcdefghijkmnpqrstuvwxyz23456789',v=new Uint32Array(n);(window.crypto||{getRandomValues:x=>x.map(()=>Math.random()*4294967296)}).getRandomValues(v);return Array.from(v,x=>c[x%c.length]).join('');}
let enviando=false;
N.identificar=async(nome,funcao)=>{const p=document.getElementById('nvPorta'),er=p&&p.querySelector('#poE');const msg=t=>{if(er)er.textContent=t;};
  if(enviando)return;if(!N.fs||!N.uid)return msg(N.erro?N.erroTxt():'Conectando…');
  enviando=true;if(p)p.dataset.env='1';
  try{const q=L.identPedido(nome,funcao,N.uid,Date.now(),sorte);if(q.erro)return msg(q.erro);msg('Enviando...');
    const guarda=pd=>{localStorage.setItem(PEND,JSON.stringify(pd));N.nome=pd.nome;localStorage.setItem('nvNome',pd.nome);N.esperar();};
    // 1º uso deste nome: cadastro fixo, aguardando o ADM
    try{const b=N.fs.batch();b.set(N.fs.doc('loginSeg/'+q.u),q.seg);b.set(N.fs.doc('pendentes/'+q.u),q.doc);await b.commit();return guarda({u:q.u,nome:q.doc.nome,h:q.seg.hash});}
    catch(e){if(!/permission/i.test(String(e.code||e.message)))return msg(N.falhaTxt(e));}
    // nome já cadastrado: é a mesma pessoa em um celular novo; o ADM precisa liberar este celular
    try{await N.fs.doc('aparelhos/'+N.uid).set(q.cel);return guarda({u:q.u,nome:q.cel.nome,novo:1});}
    catch(e){msg(/permission/i.test(String(e.code||e.message))?'Não foi possível pedir o acesso. Fale com o ADM.':N.falhaTxt(e));}}
  finally{enviando=false;if(p)delete p.dataset.env;}};
// v4.3.38: tela fixa do celular desativado (o cadastro foi aberto em outro celular); vale offline e ao reabrir
N.telaTrocado=()=>{localStorage.setItem('nvTrocado','1');const go=()=>{document.body.classList.add('semAcesso');let t=document.getElementById('nvTroca');const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';
  if(!t){t=document.createElement('div');t.id='nvTroca';t.setAttribute('role','dialog');t.setAttribute('aria-label','Acesso aberto em outro celular');document.body.appendChild(t);}
  t.innerHTML=`<div class="qwel nvPoCx"><div class="trIc">${ti('bloquear')}</div><b class="qwH">Seu acesso foi aberto em outro celular</b><p class="qwMsg">Cada cadastro vale para um celular só.</p>
   <button class="big ok" id="trOutro">${ti('usuario')} Entrar com outro acesso</button></div>`;
  t.querySelector('#trOutro').onclick=async()=>{['nvTrocado','nvFoiMembro','nvBloq','pendAcesso','nvNome'].forEach(k=>localStorage.removeItem(k));try{N.unsub.forEach(f=>f());N.unsub=[];await firebase.auth().signOut();}catch(e){}location.reload();};};
  if(document.body)go();else document.addEventListener('DOMContentLoaded',go);};
if(localStorage.getItem('nvTrocado')==='1'&&exige())N.telaTrocado();
N.portaFim=()=>{const p=document.getElementById('nvPorta');if(p)p.remove();document.body&&document.body.classList.remove('semAcesso');};
if(exige())N.porta();
window.addEventListener('pageshow',()=>{if(exige()&&!N.on)N.porta();});
N.status=()=>{N.repAtualizar();if(!N._repS&&N.uid){N._repS=1;N.repSync();}N.checado=true;if(exige()&&!N.on)N.porta();setTimeout(()=>N.enviarFila&&N.enviarFila(),1500);if(window.nvMudou)window.nvMudou();};
// primeira abertura. v4.3.3: usuário + senha (criados pelo ADM em 👥 Equipe). v4.3.60: a senha de acesso antiga (da equipe) não vale mais
N.pedirEntrada=(equipe)=>{if(equipe===undefined&&pendGet()&&!N.on)return N.esperar();const m=document.getElementById('modal');if(!m||m.classList.contains('on')&&m.dataset.nv)return;
  // v4.3.8: primeira abertura (sem login salvo) já abre no ✍️ Criar meu acesso
  if(equipe===undefined&&N.existe!==false)return N.criarMeuAcesso();m.dataset.nv='1';
  const ic='<img src="icone.png" alt="QLog" style="height:1.2em;width:1.2em;vertical-align:-0.25em;margin-right:6px;border-radius:4px">';
  m.innerHTML=`<div><b style="font-size:22px;display:block;margin-bottom:10px">${ic}Entrar no Qlog</b>
   <label>Usuário</label><input id="nvU" autocapitalize="none" autocomplete="username" style="width:100%;font-size:20px">
   <label>Senha</label><input id="nvS" type="password" autocomplete="current-password" style="width:100%;font-size:20px">
   <p id="nvE" style="color:#c62828"></p>
   <button class="big ok" id="nvOk">✅ Entrar</button><button class="big" id="nvCriar">✍️ Criar meu acesso</button>${N.on?'<button class="big alt" id="nvX">Agora não</button>':''}</div>`;
  m.classList.add('on');const fecha=()=>{m.classList.remove('on');delete m.dataset.nv;};
  const nx=document.getElementById('nvX');if(nx)nx.onclick=fecha;
  const cr=document.getElementById('nvCriar');if(cr)cr.onclick=()=>{fecha();N.criarMeuAcesso();};
  document.getElementById('nvOk').onclick=async()=>{const s=document.getElementById('nvS').value;const er=document.getElementById('nvE');
    const u=L.loginNorm(document.getElementById('nvU').value);if(!u)return er.textContent='Informe o usuário';if(!s)return er.textContent='Informe a senha';
    er.textContent='Conferindo...';
    try{await docM().set({nome:u,login:u,hash:L.loginHash(u,s),bloq:false,ts:Date.now()});fecha();await papel();toast('✅ Bem-vindo! Você entrou como '+(N.admin?'ADM':'colaborador'));}
    catch(e){er.textContent=/permission/i.test(String(e.code||e.message))?'Usuário ou senha errados, ou acesso bloqueado':N.falhaTxt(e);}};};
// v4.3.3: sair / trocar de usuário neste celular
N.sair=async()=>{localStorage.removeItem(FOI);try{N.unsub.forEach(f=>f());N.unsub=[];N.acessos=[];N.uso=null;N.on=false;N.admin=false;N.membro=false;N.login='';N.papel='';await firebase.auth().signOut();}catch(e){}};
// ouvir mudanças da nuvem -> grava no celular
// v4.1: meses já arquivados (registros desses meses ficam nos celulares mesmo quando saem da nuvem)
N.feitos=JSON.parse(localStorage.getItem('arqFeitos')||'[]');N.arquivos=JSON.parse(localStorage.getItem('arqLista')||'[]');
function ouvirArquivo(){return new Promise(ok=>{let p=false;const fim=()=>{if(!p){p=true;ok();}};setTimeout(fim,8000);
  N.unsub.push(N.fs.collection('arquivo').onSnapshot(q=>{const l=[];q.forEach(d=>l.push(Object.assign({mes:d.id},d.data())));l.sort((a,b)=>a.mes<b.mes?1:-1);
    N.arquivos=l;N.feitos=l.map(x=>x.mes);localStorage.setItem('arqFeitos',JSON.stringify(N.feitos));localStorage.setItem('arqLista',JSON.stringify(l));if(tab==='arquivo')render();fim();},()=>fim()));});}
async function ouvir(){N.unsub.forEach(f=>f());N.unsub=[];limparAutores();setTimeout(()=>N.pulso(),1500);
  if(N.admin)N.unsub.push(N.fs.collection('membros').onSnapshot(q=>{const o={};const pr={};q.forEach(d=>{const x=d.data();o[d.id]=x.nome||'';pr[d.id]={login:x.login||'',bloq:!!x.bloq,ts:x.ts||0};if(d.id===N.adminUid)N.donoLogin=x.login||'';});if(!N.dono)delete o[N.adminUid];N.presenca=pr;N.luzes();
    const mud=JSON.stringify(o)!==JSON.stringify(N.nomes);N.nomes=o;if(mud&&tab==='hist')render();},()=>{}));
  if(N.admin){ouvirAvisos();ouvirProblemas();ouvirChamados();ouvirPedidos();ouvirAcessos();ouvirCelulares();}else{N.celulares=[];N.avisos=[];N.problemas=[];N.chamados=[];N.pedidos=[];N.acessos=[];sinoMostrar();ouvirMeusPedidos();}
  if(N.admin)ouvirUso();else N.uso=null;
  ouvirAjustes();ouvirMeuAcesso();
  await ouvirArquivo();
  N.unsub.push(N.fs.collection('registros').onSnapshot(async q=>{try{for(const ch of q.docChanges()){if(!L.regIdOk(ch.doc.id))continue;const d=L.regLimpo(ch.doc.data());d.id=ch.doc.id;
      let loc=null;try{loc=await tx('readonly',s=>s.get(d.id));}catch(e){}if(!loc)loc=regs.find(r=>r.id===d.id);
      if(ch.type==='removed'){if(!L.manterAoRemover(loc,N.feitos))await tx('readwrite',s=>s.delete(d.id));continue;}
      if(N.admin&&('autor' in d)){try{await ch.doc.ref.update({autor:firebase.firestore.FieldValue.delete()});}catch(e){}}
      {let o=N.admin?L.regMescla(loc,d):L.semAutor(L.regMescla(loc,d));if(ch.doc.metadata&&ch.doc.metadata.hasPendingWrites)o.nuvem=!!(loc&&loc.nuvem);await tx('readwrite',s=>s.put(o));}
      /* v4.3.56: não grava foto de outro celular no aparelho. baixarFotos() segue disponível para arquivo/compartilhar. */}
    await load();if(tab==='hist'||tab==='rel')render();}catch(e){}},e=>{if(/permission/i.test(e.code||''))papel();}));
  setTimeout(()=>{reenviarPendentes();reenviarFotos();if(N.admin&&window.arquivoAoAbrir)window.arquivoAoAbrir();},4000);
  ['clientes','fornecedores'].forEach(k=>N.unsub.push(N.fs.doc('listas/'+k).onSnapshot(d=>{if(!d.exists)return;const dd=d.data()||{},l=dd.nomes||[];
    // v4.3.50: lista da nuvem vazia (sem "apagadoEm") nunca zera a lista do celular: mantém e devolve à nuvem
    const loc=JSON.parse(localStorage.getItem(k)||'[]');const r=L.listaDaNuvem(loc,l,N.admin,!!dd.apagadoEm);localStorage.setItem(k,JSON.stringify(r.lista));
    if(r.curar&&N.admin&&!(d.metadata&&d.metadata.fromCache))N.lista(k,r.lista);},()=>{})));}
// app -> nuvem
// nome de quem fez: só o administrador vê (vem de membros/{uid}, que só ele lê)
// v4.3.38: o dono (criador) fica invisível para todos os outros, inclusive outros ADMs; ninguém além dele mexe no acesso dele
N.donoLogin='';N.ehDono=x=>!!x&&((x.uid&&x.uid===N.adminUid)||(!!N.donoLogin&&((x.login&&x.login===N.donoLogin)||(x.u&&x.u===N.donoLogin))));
N.esconde=l=>N.dono?l:(l||[]).filter(x=>!N.ehDono(x));
N.nomes={};N.nomeAutor=r=>N.on&&N.admin&&r&&(N.dono||!(r.autorUid===N.adminUid||(N.donoLogin&&r.autorLogin===N.donoLogin)))?(N.nomes[r.autorUid]||r.autor||''):'';
async function limparAutores(){if(N.admin)return;try{const v=regs.filter(r=>'autor' in r);if(v.length){await tx('readwrite',s=>v.forEach(r=>s.put(L.semAutor(r))));await load();}}catch(e){}}
// v4.3.49: sem nuvem ou se a gravação falhar, fica guardado no celular em silêncio (reserva) e reenvia ao conectar
N.salvar=async r=>{if(!N.on)return false;try{const ref=N.fs.doc('registros/'+r.id),o=L.regNuvem(r,N.nome,N.uid);
    // v4.3.3: horário de criação vem do servidor; ao editar não mexe nos campos fixos (dono, horários)
    let ant=null;try{ant=await ref.get();}catch(e){}
    if(ant&&ant.exists){const a=ant.data();for(const k in a)if(!(k in o)&&!L.REG_FIXOS.includes(k))o[k]=firebase.firestore.FieldValue.delete();await ref.set(o,{merge:true});}
    else if(ant||!r.nuvem){o.criadoEm=firebase.firestore.FieldValue.serverTimestamp();o.criadoMs=Date.now();if(N.login&&o.autorUid===N.uid)o.autorLogin=N.login;await ref.set(o);}
    else await ref.set(o,{merge:true});}catch(e){return false;}
  try{const x=await tx('readonly',s=>s.get(r.id));if(x&&!x.nuvem){x.nuvem=true;await tx('readwrite',s=>s.put(x));await load();const b=document.getElementById('nvSt');if(b&&detalhe===r.id)render();}}catch(e){}
  await N.salvarFotos(r);return true;};
async function reenviarPendentes(){try{const l=L.pendentesNuvem(regs,N.uid,Date.now());let n=0;
  for(const r of l){if(!r.autorUid){r.autorUid=N.uid;await tx('readwrite',s=>s.put(r));}if(await N.salvar(r))n++;}
  if(n)toast('☁️ '+n+' registro(s) deste celular enviado(s) para a nuvem');}catch(e){}}
// fotos leves (~150 KB) na subcoleção registros/{id}/fotos — a original fica só no celular
const sigK=id=>'fsig_'+id;
N.salvarFotos=async r=>{if(!N.on||!window.fotoLeve)return;try{const n=L.regNuvem(r,N.nome,N.uid),x=Object.assign({},r,n);
    const ant=JSON.parse(localStorage.getItem(sigK(r.id))||'{}'),sy=L.fotosSync(x,ant);const ref=N.fs.doc('registros/'+r.id);
    for(const f of sy.subir){const d=await window.fotoLeve(f.d);await ref.collection('fotos').doc(f.fid).set({campo:f.campo,i:f.i,d,ts:Date.now()});ant[f.fid]=L.fotoSig(f.d);localStorage.setItem(sigK(r.id),JSON.stringify(ant));}
    for(const fid of sy.apagar){await ref.collection('fotos').doc(fid).delete();delete ant[fid];}
    localStorage.setItem(sigK(r.id),JSON.stringify(Object.assign(ant,sy.sigs)));
    if(sy.subir.length||sy.apagar.length)await ref.update({fotosTs:Date.now()});}catch(e){}};
// baixa as fotos leves dos registros feitos em outros celulares
let baixando=false;const filaB=[];
async function baixarFotos(l){filaB.push(...l);if(baixando)return;baixando=true;let n=0;
  while(filaB.length){const d=filaB.shift();try{const fn=await N.fotosDe(d.id);let loc=await tx('readonly',s=>s.get(d.id));if(!loc)continue;
      if(!L.precisaFotos(loc,d))continue;const m=L.regMescla(loc,d,fn);await tx('readwrite',s=>s.put(m));
      const sg={};L.fotoDocs(m).forEach(f=>sg[f.fid]=L.fotoSig(f.d));localStorage.setItem(sigK(d.id),JSON.stringify(sg));
      if(++n%5===0){await load();if(tab==='hist')render();}}catch(e){}}
  baixando=false;await load();if(tab==='hist')render();}
N.fotosDe=async id=>L.fotosDeDocs((await N.fs.collection('registros/'+id+'/fotos').get()).docs.map(x=>x.data()));
// envia fotos de registros deste celular (últimos 30 dias) que ainda não foram para a nuvem
async function reenviarFotos(){const lim=Date.now()-30*86400000;
  for(const r of regs.slice()){if(r.ts<lim||r.fotosDaNuvem||localStorage.getItem(sigK(r.id)))continue;
    if(!(r.autorUid===N.uid||(N.admin&&!r.autorUid)))continue;if(!L.fotoDocs(r).length)continue;await N.salvarFotos(r);}}
N.apagar=async id=>{if(!N.on||!N.admin)return;try{const ref=N.fs.doc('registros/'+id);const fs=await ref.collection('fotos').get();
  const b=N.fs.batch();fs.forEach(x=>b.delete(x.ref));b.delete(ref);await b.commit();localStorage.removeItem(sigK(id));}catch(e){}};
// v4.1: arquivo mensal (só administrador)
N.marcarArquivo=async info=>{await N.fs.doc('arquivo/'+info.mes).set(Object.assign({criado:Date.now()},info));};
// tira da nuvem registros com mais de 30 dias de meses já arquivados (ficam nos celulares)
N.limpar=async()=>{if(!N.on||!N.admin)return 0;const ids=L.paraLimpar(regs.filter(r=>!r.limpo),Date.now(),N.feitos);let n=0;
  for(let i=0;i<ids.length;i+=100){const parte=ids.slice(i,i+100),b=N.fs.batch();
    for(const id of parte){const r=regs.find(x=>x.id===id)||{};for(const k of L.FOTO_CAMPOS){const q=Math.max(Number(r['n_'+k])||0,(r[k]||[]).length);for(let j=0;j<q;j++)b.delete(N.fs.doc('registros/'+id+'/fotos/'+k+'_'+j));}
      b.delete(N.fs.doc('registros/'+id));}
    await tx('readwrite',s=>parte.forEach(id=>{const r=regs.find(x=>x.id===id);if(r){r.limpo=true;s.put(r);}}));
    try{await b.commit();n+=parte.length;parte.forEach(id=>localStorage.removeItem(sigK(id)));}catch(e){await tx('readwrite',s=>parte.forEach(id=>{const r=regs.find(x=>x.id===id);if(r){delete r.limpo;s.put(r);}}));throw e;}}
  await load();return n;};
// v4.3.50: lista vazia NUNCA apaga a da nuvem (a nuvem manda e o celular copia de volta); só "Apagar todas" confirmado (forcar) grava vazio, com a marca apagadoEm
N.lista=async(k,l,forcar)=>{if(!N.on)return;try{const ref=N.fs.doc('listas/'+k);l=Array.isArray(l)?l:[];
  if(!l.length){
    if(!forcar||!N.admin){const s=await ref.get(),c=(s.exists&&(s.data().nomes||[]))||[];if(L.listaEscrever(l,c,false)==='manter-nuvem')localStorage.setItem(k,JSON.stringify(c));return;}
    await ref.set({nomes:[],apagadoEm:Date.now()});return;}
  if(N.admin)await ref.set({nomes:l});else await ref.set({nomes:firebase.firestore.FieldValue.arrayUnion(...l)},{merge:true});}catch(e){}};
async function migrar(){try{for(const r of regs){if(!r.nuvem)await N.fs.doc('registros/'+r.id).set(L.regNuvem(r,'',r.autorUid||N.uid));}
  for(const k of ['clientes','fornecedores']){const l=JSON.parse(localStorage.getItem(k)||'[]');if(l.length)await N.fs.doc('listas/'+k).set({nomes:l});}
  localStorage.setItem('nvMigrou','1');toast('☁️ Dados antigos enviados para a nuvem');}catch(e){}}
// administrador
N.membros=async()=>(await N.fs.collection('membros').get()).docs.map(d=>Object.assign({uid:d.id},d.data()));
N.protegeDono=x=>{if(!N.dono&&N.ehDono(x))throw new Error('dono');};
N.bloquear=async(uid,v)=>{N.protegeDono({uid});return docM(uid).update({bloq:!!v});};
// v4.3.3: 👥 Equipe — acessos individuais (usuário + senha), papel ADM/Colaborador, bloqueio
N.logins=async()=>(await N.fs.collection('logins').get()).docs.map(d=>Object.assign({u:d.id},d.data()));
N.criarLogin=async(nome,u,senha,papel)=>{const b=N.fs.batch();b.set(N.fs.doc('logins/'+u),{nome,papel:papel==='adm'?'adm':'colab',bloq:false,ts:Date.now()});b.set(N.fs.doc('loginSeg/'+u),{hash:L.loginHash(u,senha)});await b.commit();};
// v4.3.5: 🗑 Remover acesso — apaga o celular (membros) ou o login (usuário + hash, e os celulares que usavam esse login). Os registros ficam.
N.removerMembro=async uid=>{if(!uid||uid===N.adminUid||uid===N.uid)throw new Error('nao');N.protegeDono({uid});await docM(uid).delete();};
N.removerLogin=async u=>{N.protegeDono({u});if(!u||u===N.login)throw new Error('nao');let ms=[];try{ms=(await N.fs.collection('membros').where('login','==',u).get()).docs;}catch(e){}
  const b=N.fs.batch();ms.forEach(d=>{if(d.id!==N.adminUid&&d.id!==N.uid)b.delete(d.ref);});b.delete(N.fs.doc('logins/'+u));b.delete(N.fs.doc('loginSeg/'+u));await b.commit();};
N.confirmarRemover=()=>new Promise(ok=>{const o=document.createElement('div');o.style.cssText='position:fixed;inset:0;background:#0009;z-index:99;display:flex;align-items:flex-start;justify-content:center;padding-top:20vh';
  o.innerHTML='<div style="background:#fff;border-radius:14px;padding:18px;width:90%;max-width:420px;box-sizing:border-box"><b style="font-size:20px;display:block;margin-bottom:12px">Remover este acesso? A pessoa sai do app e não dá pra desfazer.</b><button class="big red" id="rmSim">Remover</button><button class="big alt" id="rmNao">Cancelar</button></div>';
  document.body.appendChild(o);const f=v=>{o.remove();ok(v);};o.querySelector('#rmSim').onclick=()=>f(true);o.querySelector('#rmNao').onclick=()=>f(false);});
N.mudarLogin=async(u,campos)=>{N.protegeDono({u});return N.fs.doc('logins/'+u).update(campos);};
N.senhaLogin=async(u,senha)=>{N.protegeDono({u});return N.fs.doc('loginSeg/'+u).set({hash:L.loginHash(u,senha)});};
// v4.3.47: Equipe sem Celulares/senha antiga; luz piscante online/offline por cadastro
N.painel=async(box)=>{const m=document.getElementById('modal');const A=box||m;let ms=[],ls=[];try{[ms,ls]=await Promise.all([N.membros(),N.logins()]);}catch(e){return toast(N.falhaTxt(e));}
  {const d=ms.find(x=>x.uid===N.adminUid);if(d)N.donoLogin=d.login||'';}ms=N.esconde(ms);ls=N.esconde(ls);
  const e=L.escHTML;ls.sort((a,b)=>String(a.nome).localeCompare(String(b.nome)));
  // v4.3.48: luz = presença de verdade (sinal da nuvem nos últimos 2 min), não só ter celular liberado
  const on=L.loginsOnline(ms,Date.now());if(N.on&&N.login)on.add(N.login);
  A.innerHTML=`<div class="eqp" style="max-height:85vh;overflow:auto"><b style="font-size:22px;display:block;margin-bottom:8px">👥 Equipe</b>
   ${ls.length?ls.map(x=>{const luz=on.has(x.u)?'luzOn':'luzOff';const tit=on.has(x.u)?'Online':'Offline';
     return `<div class="card" style="margin:6px 0"><div style="font-size:19px"><span class="luz ${luz}" data-luz="${e(x.u)}" title="${tit}" aria-label="${tit}"></span><b>${e(x.nome)}</b> <small>(${e(x.u)})</small>${x.bloq?' 🚫':''}<br>${L.papelNome(x.papel)}</div>
     <div class="acts"><button class="big" data-lgp="${e(x.u)}" data-v="${x.papel==='adm'?'colab':'adm'}">${x.papel==='adm'?'👷 Tornar colaborador':'Tornar '+L.papelNome('adm')}</button>
     <button class="big ${x.bloq?'ok':'red'}" data-lgb="${e(x.u)}" data-v="${x.bloq?0:1}">${x.bloq?'✅ Liberar':'🚫 Bloquear'}</button>${x.u===N.login?'':`<button class="big red" data-lgr="${e(x.u)}">🗑 Remover</button>`}<button class="big alt" data-lgs="${e(x.u)}">🔑 Nova senha</button></div></div>`;}).join(''):'<p>Nenhum acesso criado ainda.</p>'}
   ${box?'':'<button class="big alt" id="nvF">Fechar</button>'}</div>`;if(!box)m.classList.add('on');
  const erro=x=>toast(/permission/i.test(String(x&&(x.code||x.message)))?'Sem permissão (regras da nuvem)':'Não foi possível salvar');
  A.querySelectorAll('[data-lgr]').forEach(b=>b.onclick=async()=>{if(!await N.confirmarRemover())return;try{await N.removerLogin(b.dataset.lgr);toast('🗑 Acesso removido');N.painel(box);}catch(x){erro(x);}});
  A.querySelectorAll('[data-lgb]').forEach(b=>b.onclick=async()=>{try{await N.mudarLogin(b.dataset.lgb,{bloq:b.dataset.v==='1'});N.painel(box);}catch(x){erro(x);}});
  A.querySelectorAll('[data-lgp]').forEach(b=>b.onclick=async()=>{try{await N.mudarLogin(b.dataset.lgp,{papel:b.dataset.v});N.painel(box);}catch(x){erro(x);}});
  A.querySelectorAll('[data-lgs]').forEach(b=>b.onclick=async()=>{const s=prompt('Nova senha para '+b.dataset.lgs+' (pelo menos 6)');if(s==null)return;if(s.length<6)return toast('Senha com pelo menos 6 letras/números');
    try{await N.senhaLogin(b.dataset.lgs,s);toast('✅ Senha trocada. Ele precisa entrar de novo.');}catch(x){erro(x);}});
  const nf=document.getElementById('nvF');if(nf)nf.onclick=()=>m.classList.remove('on');};
// v4.2.6: avisos de alteração no histórico (só o dono da equipe vê; os avisos dele mesmo nem são criados)
N.avisos=[];
N.avisar=async(acao,antes,depois)=>{if(!N.on||N.admin)return;try{const a=L.avisoCriar(acao,antes,depois,{uid:N.uid,nome:N.nome},N.adminUid,Date.now());
  if(a)await N.fs.collection('avisos').add(a);}catch(e){}};
function sinoMostrar(){const b=document.getElementById('sino');if(!b)return;const n=N.admin?N.avisos.length+(N.problemas||[]).filter(p=>p.tela!=='suporte').length+L.chamadosNovos(N.chamadosTodos())+(N.pedidos||[]).length+(N.acessos||[]).length+(N.celulares||[]).length:0;b.style.display=n?'inline-block':'none';b.textContent='🔔 '+n;}
function banner(t){let b=document.getElementById('avBanner');if(!b){b=document.createElement('div');b.id='avBanner';document.body.appendChild(b);b.onclick=()=>{b.style.display='none';if(window.abrirAdm&&N.admin)window.abrirAdm('av');else N.verAvisos();};}
  b.textContent='🔔 '+t;b.style.display='block';clearTimeout(b._h);b._h=setTimeout(()=>b.style.display='none',8000);}
function ouvirAvisos(){let primeiro=true;
  N.unsub.push(N.fs.collection('avisos').onSnapshot(q=>{const l=[];q.forEach(d=>l.push(Object.assign({id:d.id},d.data())));l.sort((a,b)=>(b.ts||0)-(a.ts||0));N.avisos=l;
    if(!primeiro){const novos=q.docChanges().filter(c=>c.type==='added'&&!c.doc.metadata.hasPendingWrites&&(N.dono||!N.ehDono(Object.assign({u:c.doc.id},c.doc.data()))));if(novos.length)banner(novos.length>1?novos.length+' alterações novas no histórico':L.avisoTxt(novos[0].doc.data()));}
    primeiro=false;sinoMostrar();avAtualizar();if(window.admContagem)window.admContagem();},()=>{}));}
N.confirmarAviso=async id=>{await N.fs.doc('avisos/'+id).delete();};
N.confirmarTodos=async()=>{const ids=N.avisos.map(a=>a.id);for(let i=0;i<ids.length;i+=400){const b=N.fs.batch();ids.slice(i,i+400).forEach(id=>b.delete(N.fs.doc('avisos/'+id)));await b.commit();}};
// v4.3.1: 🐞 problemas relatados — qualquer celular do app envia; só o dono da equipe vê e apaga
N.problemas=[];
const filaP=()=>{try{return JSON.parse(localStorage.getItem('probFila')||'[]');}catch(e){return [];}};
// v4.3.60: relato/chamado com limite de 1 por minuto por celular (limites/{uid}_p ou _c, hora do servidor).
// Quem só pediu acesso manda o usuário do pedido (pendU) para as regras conferirem. Regras antigas (sem limites): jeito antigo.
// v4.3.64: problema com nome fixo = código do texto (problemas/{código}) + marcador problemasHash/{código}: o mesmo texto não entra duas vezes
async function criarComLimite(col,suf,dados){const d=Object.assign({},dados);const id=col==='problemas'&&L.REP_ID_RE.test(d._id||'')?d._id:'';delete d._id;delete d.pendU;
  const pd=pendGet();if(pd&&!pd.novo&&pd.u&&!N.on&&L.loginOk(pd.u))d.pendU=pd.u;const ref=id?N.fs.doc(col+'/'+id):N.fs.collection(col).doc(),agora=firebase.firestore.FieldValue.serverTimestamp();
  const b=N.fs.batch();b.set(N.fs.doc('limites/'+N.uid+'_'+suf),{ts:agora});b.set(ref,d);if(id)b.set(N.fs.doc('problemasHash/'+id),{ts:agora});
  try{await b.commit();return;}catch(e){if(!/permission/i.test(String(e.code||e.message)))throw e;}
  const v=Object.assign({},d);delete v.pendU;if(id)await ref.set(v);else await N.fs.collection(col).add(v);}
// fila: se não foi (limite de 1 por minuto ou sem internet), tenta de novo em ~1 minuto (até 30 vezes por abertura)
let filaT=0,filaN=0;function filaDepois(){if(filaT||filaN>=30)return;filaN++;filaT=setTimeout(()=>{filaT=0;N.enviarFila();},65000);}
N.enviarFila=async()=>{if(!N.fs||!N.uid||!navigator.onLine)return false;let f=filaP();if(!f.length)return true;
  while(f.length){const p=Object.assign({},f[0],{quemUid:N.uid});
    if(p._id&&await N.repRepetidoNuvem(p._id)){f.shift();localStorage.setItem('probFila',JSON.stringify(f));continue;}/* v4.3.64: já reportado: tira da fila */if('img' in p&&!L.imgOk(p.img))delete p.img;if(!p.quem&&N.nome)p.quem=N.nome;try{await criarComLimite('problemas','p',p);}catch(e){filaDepois();return false;}f.shift();localStorage.setItem('probFila',JSON.stringify(f));}return true;};
N.reportar=async p=>{if(!p)return false;try{localStorage.setItem('probFila',JSON.stringify(L.probFilaAdd(filaP(),p)));}catch(e){try{const q=Object.assign({},p);delete q.img;localStorage.setItem('probFila',JSON.stringify(L.probFilaAdd(filaP(),q)));}catch(x){}}
  if(!N.fs||!N.uid)return false;return await Promise.race([N.enviarFila(),new Promise(r=>setTimeout(()=>r(false),8000))]);};
window.addEventListener('online',()=>N.enviarFila());
function ouvirProblemas(){let primeiro=true;
  N.unsub.push(N.fs.collection('problemas').onSnapshot(q=>{const l=[];q.forEach(d=>l.push(Object.assign({id:d.id},d.data())));l.sort((a,b)=>(b.ts||0)-(a.ts||0));N.problemas=l;
    if(!primeiro){const novos=q.docChanges().filter(c=>c.type==='added'&&!c.doc.metadata.hasPendingWrites);const sup=novos.filter(c=>c.doc.data().tela==='suporte'),pr=novos.filter(c=>c.doc.data().tela!=='suporte');if(sup.length)avisarChamado(sup.map(c=>Object.assign({id:c.doc.id},L.chamadoDeProblema(c.doc.data()))));if(pr.length)banner(pr.length>1?pr.length+' problemas relatados':'🐞 Problema relatado: '+String(pr[0].doc.data().txt||'').slice(0,60));}
    primeiro=false;sinoMostrar();avAtualizar();chAtualizar();},()=>{}));}
N.resolverProblema=async id=>{await N.fs.doc('problemas/'+id).delete();if(L.REP_ID_RE.test(id)){try{await N.fs.doc('problemasHash/'+id).delete();}catch(e){}}};// v4.3.64: resolvido libera o mesmo texto
function probHTML(e){const l=(N.problemas||[]).filter(p=>p.tela!=='suporte');if(!l.length)return '';
  return '<b style="font-size:21px;display:block;margin:12px 0 6px">🐞 Problemas relatados</b>'+l.map(p=>`<div class="card" style="margin:6px 0;border-left:5px solid #c62828"><div style="font-size:18px;white-space:pre-wrap"><b>${e(p.txt)}</b></div>
   <small>${p.ts?L.fmtData(p.ts)+' às '+L.fmtHora(p.ts):''}${p.quem?' · '+e(p.quem):''}</small><details style="margin:6px 0"><summary>Detalhes</summary><small>Versão ${e(p.versao)} · ${e(p.plataforma)} · tela: ${e(p.tela)}<br>${e(p.aparelho)}</small>
   ${(p.erros||[]).length?'<ul style="margin:6px 0;padding-left:20px;font-size:13px">'+p.erros.map(x=>'<li>'+(x.ts?L.fmtHora(x.ts)+' ':'')+e(x.m)+(x.o?' ('+e(x.o)+')':'')+'</li>').join('')+'</ul>':'<p><small>Nenhum erro registrado.</small></p>'}</details>
   ${L.imgOk(p.img)?`<img src="${e(p.img)}" style="max-width:100%;max-height:300px;margin:4px 0">`:''}<button class="big ok" data-probok="${e(p.id)}">✅ Resolvido</button></div>`).join('');}
N.verAvisos=(box)=>{const m=document.getElementById('modal');if(!m)return;const A=box||m;const e=L.escHTML;if(!box)m.dataset.av='1';
  const fecha=()=>{if(box)return;m.classList.remove('on');delete m.dataset.av;};
  A.innerHTML=`<div style="max-height:85vh;overflow:auto">${acHTML(e)}<b style="font-size:22px;display:block;margin-bottom:8px">🔔 Alterações no histórico</b>
   ${N.avisos.length?N.avisos.map(a=>`<div class="card" style="margin:6px 0"><div style="font-size:18px"><b>${e(L.avisoTxt(a))}</b></div><small>${a.ts?L.fmtData(a.ts)+' às '+L.fmtHora(a.ts):''}</small>${(a.mud||[]).length?'<ul style="margin:6px 0;padding-left:20px">'+a.mud.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>':''}<button class="big ok" data-avok="${e(a.id)}">✅ Confirmar</button></div>`).join('')+'<button class="big ok" id="avTodos">✅ Confirmar todos</button>':'<p>Nenhuma alteração nova.</p>'}${pedHTML(e)}${probHTML(e)}
   ${box?'':'<button class="big alt" id="avF">Fechar</button>'}</div>`;if(!box)m.classList.add('on');
  A.querySelectorAll('[data-avok]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.confirmarAviso(b.dataset.avok);}catch(x){b.disabled=false;toast(N.falhaTxt(x));}});
  A.querySelectorAll('[data-probok]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.resolverProblema(b.dataset.probok);}catch(x){b.disabled=false;toast(N.falhaTxt(x));}});
  A.querySelectorAll('[data-pdok]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.liberarPedido(b.dataset.pdok);toast('✅ Liberado por '+L.janelaNome(N.janelaMin));}catch(x){b.disabled=false;toast(N.falhaTxt(x));}});
  A.querySelectorAll('[data-pdno]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.recusarPedido(b.dataset.pdno);toast('❌ Recusado');}catch(x){b.disabled=false;toast(N.falhaTxt(x));}});
  const t=document.getElementById('avTodos');if(t)t.onclick=async()=>{t.disabled=true;try{await N.confirmarTodos();fecha();toast('✅ Confirmados');}catch(x){t.disabled=false;toast(N.falhaTxt(x));}};
  A.querySelectorAll('[data-celok]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.liberarCelular(b.dataset.celok);toast('✅ Celular liberado');}catch(x){b.disabled=false;toast(/bloqueado/.test(x.message)?'Esse cadastro está bloqueado. Libere o cadastro em Equipe.':N.falhaTxt(x));}});
  A.querySelectorAll('[data-celno]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.bloquearCelular(b.dataset.celno);toast('Celular bloqueado');}catch(x){b.disabled=false;toast(N.falhaTxt(x));}});
  A.querySelectorAll('[data-acok]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.aprovarAcesso(b.dataset.acok,b.dataset.p);toast('✅ Acesso liberado como '+L.papelNome(b.dataset.p));}catch(x){b.disabled=false;toast(N.falhaTxt(x));}});
  A.querySelectorAll('[data-acno]').forEach(b=>b.onclick=()=>{const u=b.dataset.acno;const c=window.confirmar||((t,f)=>{if(confirm(t))f();});
    c('Recusar o pedido de acesso de '+u+'?',async()=>{try{await N.recusarAcesso(u);toast('❌ Pedido recusado');}catch(x){toast(N.falhaTxt(x));}},'Sim, recusar','red','Cancelar');});
  const fb=document.getElementById('avF');if(fb)fb.onclick=fecha;};
function avAtualizar(){const m=document.getElementById('modal');if(m&&m.dataset.av&&m.classList.contains('on'))N.verAvisos();if(window.admAtualizar)window.admAtualizar('av');}
document.addEventListener('click',ev=>{if(ev.target.closest('#sino')){ev.preventDefault();if(window.abrirAdm&&N.admin)window.abrirAdm('av');else N.verAvisos();}});
// v4.3.3: 📝 pedidos de edição (colaborador pede depois de 1 hora; o ADM libera mais 1 hora ou recusa; depois o pedido é apagado)
N.pedirEdicao=async(r,txt,motivo)=>{const p=L.pedidoCriar(r,{uid:N.uid,nome:N.nome},txt,motivo,Date.now());if(!p)throw new Error('dados');await N.fs.collection('pedidos').add(p);};
function ouvirPedidos(){let primeiro=true;
  N.unsub.push(N.fs.collection('pedidos').onSnapshot(q=>{const l=[];q.forEach(d=>{const x=d.data();if(x.estado==='aberto')l.push(Object.assign({id:d.id},x));});l.sort((a,b)=>(b.ts||0)-(a.ts||0));N.pedidos=l;
    if(!primeiro){const novos=q.docChanges().filter(c=>c.type==='added'&&!c.doc.metadata.hasPendingWrites&&c.doc.data().estado==='aberto');if(novos.length)banner(novos.length>1?novos.length+' pedidos de edição':L.pedidoTxt(novos[0].doc.data()));}
    primeiro=false;sinoMostrar();avAtualizar();},()=>{}));}
N.liberarPedido=async id=>{const p=N.pedidos.find(x=>x.id===id);if(!p)return;const ate=Date.now()+L.janelaMs(N.janelaMin);const b=N.fs.batch();
  b.update(N.fs.doc('registros/'+p.regId),{liberadoAte:firebase.firestore.Timestamp.fromMillis(ate),liberadoMs:ate});b.delete(N.fs.doc('pedidos/'+id));await b.commit();};
N.recusarPedido=async id=>{await N.fs.doc('pedidos/'+id).update({estado:'recusado',respTs:Date.now()});};
function pedHTML(e){const l=N.pedidos||[];if(!l.length)return '';
  return '<b style="font-size:21px;display:block;margin:12px 0 6px">📝 Pedidos de edição</b>'+l.map(p=>`<div class="card" style="margin:6px 0;border-left:5px solid #0b4f8a"><div style="font-size:18px"><b>${e(p.codigo)}</b>${p.quem?' · '+e(p.quem):''}</div>
   <div style="white-space:pre-wrap;margin:4px 0"><b>O que mudar:</b> ${e(p.txt)}</div><div style="white-space:pre-wrap"><b>Motivo:</b> ${e(p.motivo)}</div><small>${p.ts?L.fmtData(p.ts)+' às '+L.fmtHora(p.ts):''}</small>
   <div class="row"><button class="big ok" data-pdok="${e(p.id)}" style="margin:4px 6px 4px 0">✅ Liberar</button><button class="big red" data-pdno="${e(p.id)}" style="margin:4px 0">❌ Recusar</button></div></div>`).join('');}
// colaborador: acompanha os próprios pedidos (aviso de liberado ou recusado)
function ouvirMeusPedidos(){const vistos={};
  N.unsub.push(N.fs.collection('pedidos').where('quemUid','==',N.uid).onSnapshot(q=>{
    q.docChanges().forEach(c=>{const x=c.doc.data();
      if(c.type==='removed'&&x.estado==='aberto'&&!vistos[c.doc.id])toast('✅ Edição liberada: '+(x.codigo||''));
      else if(c.type!=='removed'&&x.estado==='recusado'&&!vistos[c.doc.id]){vistos[c.doc.id]=1;recusaAviso(c.doc.id,x);}});},()=>{}));}
function recusaAviso(id,x){const m=document.getElementById('modal');if(!m)return;const e=L.escHTML;
  const mostra=()=>{if(m.classList.contains('on'))return setTimeout(mostra,3000);
    m.innerHTML=`<div><b style="font-size:22px;display:block;margin-bottom:8px">❌ Pedido de edição recusado</b><p style="font-size:19px">O ADM recusou o seu pedido para editar <b>${e(x.codigo)}</b>.</p><p><small>${e(x.txt)}</small></p><button class="big ok" id="rcOk">Entendi</button></div>`;
    m.classList.add('on');document.getElementById('rcOk').onclick=async()=>{m.classList.remove('on');try{await N.fs.doc('pedidos/'+id).delete();}catch(e){}};};mostra();}
// v4.3.4: ✍️ Criar meu acesso — a pessoa pede o acesso e fica ⏳ aguardando o ADM liberar (sem ver nenhum registro até lá)
const PEND='pendAcesso';
function pendGet(){try{return JSON.parse(localStorage.getItem(PEND)||'null');}catch(e){return null;}}
function pendLimpar(){localStorage.removeItem(PEND);if(N._pendOff){N._pendOff();N._pendOff=null;}}
N.criarMeuAcesso=()=>{const m=document.getElementById('modal');if(m&&m.dataset.nv){m.classList.remove('on');delete m.dataset.nv;}N.porta();const n=document.getElementById('poN');if(n&&!N.erro)try{n.focus({preventScroll:true});}catch(e){}};
N.criarComSenha=()=>{const m=document.getElementById('modal');if(!m)return;m.dataset.nv='1';
  const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';
  m.innerHTML=`<div class="qwel"><div class="qwTop"><img src="marca.png" alt="Qlog" class="qwLogo"><b class="qwH">Bem-vindo ao Qlog Expedição</b><small class="qwSub">O ADM libera o seu acesso.</small></div>
   <label>Seu nome</label><input id="caN" autocomplete="name">
   <label>Usuário (sem espaço)</label><input id="caU" autocapitalize="none" autocomplete="username">
   <label>Senha (pelo menos 6)</label><input id="caS" type="password" autocomplete="new-password">
   <label>Repita a senha</label><input id="caS2" type="password" autocomplete="new-password">
   <p id="caE" class="qwErr"></p>
   <button class="big ok" id="caOk">${ti('mao')} Pedir acesso</button>${N.on?'<button class="big alt" id="caX">Agora não</button>':''}<p class="qwLink"><a href="#" id="caEntrar">Já tenho acesso → Entrar</a></p></div>`;
  m.classList.add('on');const fecha=()=>{m.classList.remove('on');delete m.dataset.nv;};
  const cx=document.getElementById('caX');if(cx)cx.onclick=fecha;
  document.getElementById('caEntrar').onclick=ev=>{ev.preventDefault();fecha();N.pedirEntrada(false);};
  document.getElementById('caOk').onclick=async()=>{const er=document.getElementById('caE'),s=document.getElementById('caS').value;
    if(s!==document.getElementById('caS2').value)return er.textContent='As senhas não são iguais';
    const p=L.acessoPedido(document.getElementById('caN').value,document.getElementById('caU').value,s,N.uid,Date.now());if(p.erro)return er.textContent=p.erro;
    if(!N.fs||!N.uid)return er.textContent=N.erro?N.erroTxt():'Conectando…';er.textContent='Enviando...';
    try{const b=N.fs.batch();b.set(N.fs.doc('loginSeg/'+p.u),p.seg);b.set(N.fs.doc('pendentes/'+p.u),p.doc);await b.commit();}
    catch(e){er.textContent=/permission/i.test(String(e.code||e.message))?'Esse usuário já existe ou já foi pedido. Escolha outro.':N.falhaTxt(e);return;}
    localStorage.setItem(PEND,JSON.stringify({u:p.u,nome:p.doc.nome,h:p.seg.hash}));N.nome=p.doc.nome;localStorage.setItem('nvNome',p.doc.nome);fecha();N.esperar();};};
// tela de espera; quando o ADM decide, o pedido some da nuvem: se liberou, este celular entra sozinho; se recusou, avisa
N.esperar=()=>{const pd=pendGet();if(!pd||!document.body)return;const e=L.escHTML;
  // v4.3.29: espera em tela cheia (como a abertura), não fecha com o voltar
  const m=document.getElementById('modal');if(m){m.classList.remove('on');delete m.dataset.nv;}
  const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';let w=document.getElementById('nvEspera');if(!w){w=document.createElement('div');w.id='nvEspera';w.setAttribute('aria-label','Aguardando liberação');document.body.appendChild(w);}
  w.innerHTML=`<div class="esCx"><div class="esLogo"><svg class="esAnim" viewBox="0 0 360 280" role="img" aria-label="Lupa do Qlog sobre a esteira de caixas"><defs><clipPath id="esLente"><circle cx="180" cy="124" r="58"/></clipPath></defs><ellipse cx="180" cy="270" rx="150" ry="7" fill="#0002"/><path d="M34 178l-8 88M326 178l8 88M110 178v88M250 178v88" stroke="#3a4651" stroke-width="7" stroke-linecap="round"/><rect x="104" y="204" width="152" height="58" rx="12" fill="#fff" stroke="#3a4651" stroke-width="3"/><image href="marca-txt.png" x="114" y="210" width="132" height="46" preserveAspectRatio="xMidYMid meet"/><rect x="-10" y="150" width="380" height="28" fill="#3a4651"/><rect x="-10" y="148" width="380" height="5" fill="#6b7883"/><path class="esFita" d="M-20 151H380" stroke="#a7b2bc" stroke-width="2.4" stroke-dasharray="12 12"/><g transform="translate(12 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(54 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(96 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(138 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(180 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(222 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(264 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(306 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(348 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><rect x="-10" y="176" width="380" height="4" fill="#26313a"/><g class="esCaixas"><g transform="translate(-240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-156 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-70 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(0 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(84 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(170 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(324 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(410 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(480 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(564 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(650 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="esLupa"><circle cx="186" cy="132" r="64" fill="#0002"/><circle cx="180" cy="124" r="58" fill="#eef4f0"/><g clip-path="url(#esLente)"><g class="esZoom"><g class="esContra"><rect x="-10" y="150" width="380" height="28" fill="#3a4651"/><rect x="-10" y="148" width="380" height="5" fill="#6b7883"/><path class="esFita" d="M-20 151H380" stroke="#a7b2bc" stroke-width="2.4" stroke-dasharray="12 12"/><g transform="translate(12 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(54 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(96 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(138 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(180 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(222 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(264 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(306 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><g transform="translate(348 164)"><circle r="8" fill="#55626d"/><g class="esRolo"><path d="M-6 0h12M0-6v12" stroke="#c9d1d8" stroke-width="2.4"/></g></g><rect x="-10" y="176" width="380" height="4" fill="#26313a"/><g class="esCaixas"><g transform="translate(-240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-156 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(-70 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(0 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(84 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(170 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(240 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(324 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(410 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(480 0)"><path d="M-15.0 122h30v28h-30z" fill="#5a9a64"/><path d="M-15.0 122l8.4 -6.720000000000001h30l-8.4 6.720000000000001z" fill="#7fbf88"/><path d="M15.0 122l8.4 -6.720000000000001v28l-8.4 6.720000000000001z" fill="#3f7a49"/><path d="M-3.5999999999999996 118.64l9.0 0" stroke="#e8f3ea" stroke-width="2.4"/><path d="M-5.9399999999999995 136.0l3.7799999999999994 3.7799999999999994 7.559999999999999 -7.559999999999999" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(564 0)"><path d="M-20.0 114h40v36h-40z" fill="#5a9a64"/><path d="M-20.0 114l11.200000000000001 -8.96h40l-11.200000000000001 8.96z" fill="#7fbf88"/><path d="M20.0 114l11.200000000000001 -8.96v36l-11.200000000000001 8.96z" fill="#3f7a49"/><path d="M-4.8 109.52l12.0 0" stroke="#e8f3ea" stroke-width="3.2"/><path d="M-7.92 132.0l5.039999999999999 5.039999999999999 10.079999999999998 -10.079999999999998" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(650 0)"><path d="M-13.0 126h26v24h-26z" fill="#5a9a64"/><path d="M-13.0 126l7.280000000000001 -5.824000000000002h26l-7.280000000000001 5.824000000000002z" fill="#7fbf88"/><path d="M13.0 126l7.280000000000001 -5.824000000000002v24l-7.280000000000001 5.824000000000002z" fill="#3f7a49"/><path d="M-3.12 123.088l7.8 0" stroke="#e8f3ea" stroke-width="2.1"/><path d="M-5.148 138.0l3.276 3.276 6.552 -6.552" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></g></g></g></g><circle cx="180" cy="124" r="58" fill="none" stroke="#2f3b45" stroke-width="15"/><path d="M222 166l30 30" stroke="#2f3b45" stroke-width="19" stroke-linecap="round"/><path d="M142 100a44 44 0 0 1 24-20" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75"/></g></svg></div>
   <b class="qwH">Pedido enviado ao ADM</b><p class="qwMsg">O app abre sozinho quando o ADM liberar.</p>
   <div class="qwUser"><b>${e(pd.nome||pd.u)}</b><small>${pd.novo?'Celular novo':'Este celular'}</small></div>
   <p class="qwNota"><span class="qwDot"></span>Verificando automaticamente</p>
   <p id="peE" class="qwInfo"></p><button class="big ok" id="peV">${ti('limpar')} Verificar agora</button><button class="big red" id="peC">${ti('erro')} Cancelar pedido</button></div>${N.sobreApp()}`;
  document.body.classList.add('esperando');
  document.getElementById('peV').onclick=()=>checarPend(true);
  document.getElementById('peC').onclick=async()=>{if(!confirm('Cancelar o seu pedido de acesso?'))return;
    try{if(pd.novo)await N.fs.doc('aparelhos/'+N.uid).delete();else{const b=N.fs.batch();b.delete(N.fs.doc('pendentes/'+pd.u));b.delete(N.fs.doc('loginSeg/'+pd.u));await b.commit();}}catch(x){}
    pendLimpar();N.esperaFim();N.criarMeuAcesso();};
  if(N.fs&&N.uid&&!N._pendOff)N._pendOff=N.fs.doc(pd.novo?'aparelhos/'+N.uid:'pendentes/'+pd.u).onSnapshot(d=>{if(d.metadata.fromCache)return;if(!d.exists)checarPend();},()=>{});};
N.esperando=()=>!!document.getElementById('nvEspera');
N.esperaFim=()=>{const w=document.getElementById('nvEspera');if(w)w.remove();document.body&&document.body.classList.remove('esperando');};
let checando=false;
async function checarPend(manual){const pd=pendGet();if(!pd||!N.fs||!N.uid||checando)return;checando=true;const er=document.getElementById('peE');
  try{if(pd.novo){let d=null;try{d=await N.fs.doc('aparelhos/'+N.uid).get({source:'server'});}catch(x){if(er)er.textContent=N.falhaTxt(x);return;}
      if(d.exists){if(er&&manual)er.textContent='Ainda aguardando o ADM.';return;}
      pendLimpar();N.esperaFim();await papel();if(N.on)toast('✅ Celular liberado! Você entrou como '+(N.admin?'ADM':'colaborador'));else recusado(pd);return;}
    let d=null;try{d=await N.fs.doc('pendentes/'+pd.u).get({source:'server'});}catch(x){if(er)er.textContent=N.falhaTxt(x);return;}
    if(d.exists){if(er&&manual)er.textContent='Ainda aguardando o ADM.';return;}
    try{await docM().set({nome:pd.nome||pd.u,login:pd.u,hash:pd.h,bloq:false,ts:Date.now()});}
    catch(x){if(/permission/i.test(String(x.code||x.message))){pendLimpar();recusado(pd);}else if(er)er.textContent=N.falhaTxt(x);return;}
    pendLimpar();N.esperaFim();const m=document.getElementById('modal');m.classList.remove('on');delete m.dataset.nv;await papel();toast('✅ Acesso liberado! Você entrou como '+(N.admin?'ADM':'colaborador'));}
  finally{checando=false;}}
function recusado(pd){N.esperaFim();const m=document.getElementById('modal');const e=L.escHTML;m.dataset.nv='1';
  m.innerHTML=`<div><b style="font-size:22px;display:block;margin-bottom:8px">❌ Acesso recusado</b><p style="font-size:19px">O ADM recusou o pedido de acesso de <b>${e(pd.nome||pd.u)}</b>.</p><button class="big ok" id="reOk">Entendi</button></div>`;
  m.classList.add('on');document.getElementById('reOk').onclick=()=>{m.classList.remove('on');delete m.dataset.nv;N.criarMeuAcesso();};}
// ADM: pedidos de acesso chegam no 🔔 (e na aba ⚙️ ADM) com 👷 Colaborador, ADM ou ❌ Recusar
function ouvirAcessos(){let primeiro=true;
  N.unsub.push(N.fs.collection('pendentes').onSnapshot(q=>{const l=[];q.forEach(d=>l.push(Object.assign({u:d.id},d.data())));l.sort((a,b)=>(b.ts||0)-(a.ts||0));N.acessos=N.esconde(l);
    if(!primeiro){const novos=q.docChanges().filter(c=>c.type==='added'&&!c.doc.metadata.hasPendingWrites);if(novos.length){const t=novos.length>1?novos.length+' celulares desconhecidos tentando entrar':L.celTxt(novos[0].doc.data());banner(t);N.notificar('Qlog Expedição · ADM',t);}}
    primeiro=false;sinoMostrar();avAtualizar();},()=>{}));}
// v4.3.38: celular desconhecido com nome já cadastrado (aparelhos/{uid}) — o ADM libera ou bloqueia este celular
N.celulares=[];
function ouvirCelulares(){let primeiro=true;
  N.unsub.push(N.fs.collection('aparelhos').onSnapshot(q=>{const l=[];q.forEach(d=>l.push(Object.assign({uid:d.id},d.data())));l.sort((a,b)=>(b.ts||0)-(a.ts||0));N.celulares=N.esconde(l);
    if(!primeiro){const nv=q.docChanges().filter(c=>c.type==='added'&&!c.doc.metadata.hasPendingWrites&&(N.dono||!N.ehDono(Object.assign({uid:c.doc.id},c.doc.data()))));if(nv.length){const t=nv.length>1?nv.length+' celulares desconhecidos tentando entrar':L.celTxt(nv[0].doc.data());banner(t);N.notificar('Qlog Expedição · ADM',t);}}
    primeiro=false;sinoMostrar();avAtualizar();if(window.admAtualizar)window.admAtualizar('eq');},()=>{}));}
N.liberarCelular=async uid=>{const x=N.celulares.find(a=>a.uid===uid);if(!x)return;N.protegeDono(x);const l=await N.fs.doc('logins/'+x.u).get();
  if(!l.exists)throw new Error('sem cadastro');if(l.data().bloq)throw new Error('bloqueado');
  // chave nova do cadastro, gravada no cadastro e em todos os celulares liberados dele (ninguém vê)
  const h=L.loginHash(x.u,sorte(24)),ms=(await N.fs.collection('membros').where('login','==',x.u).get()).docs;
  // v4.3.38: um celular ativo por cadastro — o anterior é desativado e mostra 'aberto em outro celular'
  // v4.3.60: no mesmo envio o cadastro passa a apontar para este celular (uidAtivo); regras antigas recusam o campo: vai sem ele
  const vai=com=>{const b=N.fs.batch();b.set(N.fs.doc('loginSeg/'+x.u),{hash:h});ms.forEach(d=>{if(d.id!==uid)b.update(d.ref,{hash:h,bloq:true,trocado:true});});
    b.set(docM(uid),{nome:String(l.data().nome||x.nome).slice(0,60),login:x.u,hash:h,bloq:false,ts:Date.now()});b.delete(N.fs.doc('aparelhos/'+uid));
    if(com)b.update(N.fs.doc('logins/'+x.u),{uidAtivo:uid});return b.commit();};
  try{await vai(true);}catch(e){if(!/permission/i.test(String(e.code||e.message)))throw e;await vai(false);}};
N.bloquearCelular=async uid=>{const x=N.celulares.find(a=>a.uid===uid);if(!x)return;N.protegeDono(x);const b=N.fs.batch();
  b.set(docM(uid),{nome:String(x.nome||'').slice(0,60),bloq:true,ts:Date.now()});b.delete(N.fs.doc('aparelhos/'+uid));await b.commit();};
function celHTML(e){const l=N.celulares||[];if(!l.length)return '';const ti=k=>window.Tema&&Tema.ic?Tema.ic(k):'';
  return l.map(c=>`<div class="card celAlerta"><div class="celTit">${ti('erro')} ${e(L.celTxt(c))}</div><small>${e(c.nome)} pediu acesso em um novo celular${c.ts?' · '+L.fmtData(c.ts)+' às '+L.fmtHora(c.ts):''}</small>
   <div class="row"><button class="big ok" data-celok="${e(c.uid)}">${ti('ok')} Liberar</button><button class="big red" data-celno="${e(c.uid)}">${ti('bloq')} Bloquear</button></div></div>`).join('');}
N.aprovarAcesso=async(u,p)=>{const x=N.acessos.find(a=>a.u===u);if(!x)return;N.protegeDono(x);
  const doc={nome:String(x.nome||u).slice(0,60),papel:p==='adm'?'adm':'colab',bloq:false,ts:Date.now()};
  // v4.3.60: um celular por cadastro — o cadastro guarda qual celular (uid) está ativo; regras antigas não aceitam o campo: grava sem ele
  const vai=d=>{const b=N.fs.batch();b.set(N.fs.doc('logins/'+u),d);b.delete(N.fs.doc('pendentes/'+u));return b.commit();};
  if(L.uidOk(x.uid)){try{await vai(Object.assign({},doc,{uidAtivo:x.uid}));return;}catch(e){if(!/permission/i.test(String(e.code||e.message)))throw e;}}
  await vai(doc);};
N.recusarAcesso=async u=>{const b=N.fs.batch();b.delete(N.fs.doc('pendentes/'+u));b.delete(N.fs.doc('loginSeg/'+u));await b.commit();};
function acHTML(e){const l=N.acessos||[];if(!l.length)return celHTML(e);
  return celHTML(e)+'<b style="font-size:21px;display:block;margin:0 0 6px">✍️ Pedidos de acesso</b>'+l.map(p=>`<div class="card" style="margin:6px 0;border-left:5px solid #3f8a5f"><div class="celTit">${e(L.celTxt(p))}</div><div style="font-size:19px"><b>${e(p.nome)}</b> <small>(cadastro novo)</small></div>
   <small>${p.ts?L.fmtData(p.ts)+' às '+L.fmtHora(p.ts):''}</small><p style="margin:4px 0">Liberar como:</p>
   <div class="row"><button class="big ok" data-acok="${e(p.u)}" data-p="colab" style="margin:4px 6px 4px 0">${L.papelNome('colab')}</button><button class="big" data-acok="${e(p.u)}" data-p="adm" style="margin:4px 0">${L.papelNome('adm')}</button></div>
   <button class="big red" data-acno="${e(p.u)}">❌ Recusar</button></div>`).join('');}
// v4.3.4: ⚙️ Configurações da nuvem (tempo para o colaborador editar) — todos leem, só o ADM muda
// v4.3.5: se o ADM remover (ou bloquear) este acesso, o celular sai na hora e volta para a tela de entrada
function ouvirMeuAcesso(){if(N.dono)return;const sai=()=>{if(!N.on)return;N.unsub.forEach(f=>f());N.unsub=[];N.on=false;toast('🚪 Seu acesso foi removido ou bloqueado');N.travar();papel();};
  N.unsub.push(docM().onSnapshot(d=>{if(d.metadata.fromCache)return;if(!d.exists||d.data().bloq)sai();},e=>{if(/permission/i.test(String(e.code||'')))sai();}));
  if(N.login)N.unsub.push(N.fs.doc('logins/'+N.login).onSnapshot(d=>{if(d.metadata.fromCache)return;if(!d.exists||d.data().bloq)sai();},e=>{if(/permission/i.test(String(e.code||'')))sai();}));}
// v4.3.68: espaço da nuvem (config/uso) — só o ADM escuta; o app nunca grava este documento
function ouvirUso(){if(!N.fs)return;N.unsub.push(N.fs.doc('config/uso').onSnapshot(d=>{N.uso=d.exists?d.data():null;if(window.usoPintar)window.usoPintar();},()=>{N.uso=null;if(window.usoPintar)window.usoPintar();}));}
function ouvirAjustes(){N.unsub.push(docE().onSnapshot(d=>{const x=d.exists?d.data():{};const v=('janelaMin' in x)?Number(x.janelaMin):60;N.janelaMin=L.janelaOk(v)?v:60;localStorage.setItem('janMin',String(N.janelaMin));
  if(window.admAtualizar)window.admAtualizar('cfg');},()=>{}));}
N.janelaMs=()=>L.janelaMs(N.janelaMin);
N.salvarJanela=async min=>{if(!L.janelaOk(min))throw new Error('valor');await docE().update({janelaMin:Number(min)});N.janelaMin=Number(min);localStorage.setItem('janMin',String(min));};

// v4.3.46: cartão da própria pessoa na Info — nome + ID (só este celular vê)
N.euHTML=()=>{if(!N.on)return '';const e=L.escHTML;
  const nome=e(N.nome||N.login||'Este celular');const papel=L.papelNome(N.admin?'adm':'colab');
  const cod=e(N.cod||(N.login?L.codCadastro(N.login):''));
  return `<div class="card nvEu"><p class="nvEuNome">${window.Tema?Tema.ic('usuario'):''} <b>${nome}</b> · ${papel}</p>`
    +'<p class="nvEuNuvem"><span class="luz luzOn"></span> Ligado na nuvem · histórico ao vivo</p>'
    +(cod?`<p class="nvEuId">ID · <span class="nvEuCod">${cod}</span></p>`:'')
    +(N.dono?'':`<button class="big alt" id="nvSair">${window.Tema?Tema.ic('sair'):''} Sair / trocar usuário</button>`)+`</div>`+(N.dono?N.donoCardHTML():'');};


// v4.3.66: dono pela conta Google — o acesso de dono fica ligado ao Google do dono (além deste celular).
// Como funciona: liga o Google ao usuário deste celular (mesmo código/uid). Se esse Google já estiver em outro usuário,
// entra com ele; e se a nuvem ainda tiver outro celular como dono, passa o dono para este (as regras conferem o e-mail do Google).
// Site/iPhone: janela do Google. App Android: o WebView não abre a janela; o app abre o link no navegador e o token volta para o app.
const gAuth=()=>firebase.auth();
N.donoGoogleOk=em=>L.donoEmailOk(em,window.QLOG_DONO&&window.QLOG_DONO.h);
N.googleEmail=()=>{try{return L.googleEmail(gAuth().currentUser);}catch(e){return '';}};
N.donoGoogleLigado=()=>N.donoGoogleOk(N.googleEmail());
function dgIc(k){return window.Tema&&Tema.ic?Tema.ic(k):'';}
// a mensagem fica guardada uns segundos: a Info se redesenha quando o acesso muda
function dgMsgPadrao(t){N._dgTxt={t:String(t||''),ts:Date.now()};const el=document.getElementById('nvDgMsg');if(el){el.textContent=t;el.hidden=!t;}else if(typeof toast==='function')toast(t);}
function dgMsgAtual(){const m=N._dgTxt;return m&&Date.now()-m.ts<20000?m.t:'';}
// Info (só o dono vê)
N.donoCardHTML=()=>{const em=N.googleEmail(),ok=N.donoGoogleOk(em);
  return `<div class="card nvDonoG"><p class="nvDgT">${dgIc('chave')} <b>Acesso de dono</b></p>`
    +(ok?`<p class="nvDgOk">${dgIc('ok')} Ligado ao seu Google</p><p class="nvDgEm">${L.escHTML(em)}</p><p class="nvDgTx">Seu acesso de dono está guardado neste Google.</p>`
      :`<p class="nvDgTx">Ligue o seu acesso de dono ao seu Google, para ele ficar guardado na sua conta.</p><button class="big ok" id="nvDonoG">${dgIc('chave')} Ligar ao meu Google</button>`)
    +`<p class="nvDgMsg" id="nvDgMsg"${dgMsgAtual()?'':' hidden'}>${L.escHTML(dgMsgAtual())}</p></div>`;};
document.addEventListener('click',ev=>{const b=ev.target&&ev.target.closest&&ev.target.closest('#nvDonoG');if(!b)return;ev.preventDefault();N.donoGoogle(dgMsgPadrao);});
// v4.3.67: a tela de entrada não tem mais o link do dono; ligar ao Google fica só na Info do dono
let dgOcupado=false;
N.donoGoogle=async msg=>{msg=msg||dgMsgPadrao;if(dgOcupado)return;
  if(!N.fs||!window.firebase||!gAuth().currentUser)return msg(N.erro?N.erroTxt():'Conectando…');
  // app Android: abre o navegador (a resposta chega em donoGoogleChegou)
  if(window.AndroidDono&&typeof AndroidDono.abrir==='function'){N._dgMsg=msg;msg('Abrindo o Google no navegador…');try{AndroidDono.abrir();}catch(e){msg(L.donoGErro(''));}return;}
  const prov=new firebase.auth.GoogleAuthProvider();try{prov.setCustomParameters({prompt:'select_account'});}catch(e){}
  dgOcupado=true;N._dgFluxo=true;msg('Abrindo o Google...');
  try{await donoComCred(()=>gAuth().currentUser.linkWithPopup(prov),null,msg);}finally{dgOcupado=false;N._dgFluxo=false;}};
// app Android: token do Google que voltou do navegador (uma vez só)
N.donoPegarAndroid=async()=>{if(!(window.AndroidDono&&typeof AndroidDono.pegar==='function')||dgOcupado)return;
  if(!N.fs||!window.firebase||!gAuth().currentUser)return;let t='';try{t=String(AndroidDono.pegar()||'');}catch(e){}
  if(!L.donoTokenOk(t))return;const msg=N._dgMsg||dgMsgPadrao;const em=L.jwtEmail(t);
  if(!N.donoGoogleOk(em))return msg(L.donoGErro('nao-dono'));
  const cred=firebase.auth.GoogleAuthProvider.credential(t);dgOcupado=true;N._dgFluxo=true;msg('Conferindo o seu Google...');
  try{await donoComCred(()=>gAuth().currentUser.linkWithCredential(cred),cred,msg);}finally{dgOcupado=false;N._dgFluxo=false;}};
window.donoGoogleChegou=()=>{N.donoPegarAndroid();};
async function donoComCred(ligar,credBase,msg){const a=gAuth();let r;
  try{r=await ligar();}
  catch(e){const c=String(e&&e.code||'');
    // esse Google já está em outro usuário (por exemplo: o dono de antes da reinstalação) -> entra com ele
    if(c==='auth/credential-already-in-use'||c==='auth/email-already-in-use'){
      const cred=e.credential||credBase,em=e.email||(e.customData&&e.customData.email)||(credBase&&credBase.idToken?L.jwtEmail(credBase.idToken):'');
      if(!cred||!N.donoGoogleOk(em))return msg(L.donoGErro(cred?'nao-dono':c));
      try{N.unsub.forEach(f=>f());N.unsub=[];await a.signInWithCredential(cred);}catch(e2){try{await papel();}catch(x){}return msg(L.donoGErro(e2&&e2.code));}
      return donoFim(msg);}
    if(c==='auth/provider-already-linked'&&N.donoGoogleLigado())return donoFim(msg);
    return msg(L.donoGErro(c));}
  const em=L.googleEmail(r&&r.user)||(r&&r.additionalUserInfo&&r.additionalUserInfo.profile&&r.additionalUserInfo.profile.email)||'';
  // não é o Google do dono: desfaz na hora (o celular continua como estava)
  if(!N.donoGoogleOk(em)){try{await r.user.unlink('google.com');}catch(e){}return msg(L.donoGErro('nao-dono'));}
  // entra de novo pelo Google (mesmo usuário) para a nuvem ver que é o dono pelo Google
  if(!N.dono){try{await a.signInWithCredential((r&&r.credential)||credBase);}catch(e){}}
  return donoFim(msg);}
async function donoFim(msg){const u=gAuth().currentUser;if(!u)return msg(L.donoGErro(''));N.uid=u.uid;
  try{const e=await docE().get({source:'server'});const adm=e.exists?e.data().admin:null;
    if(adm&&adm!==u.uid){msg('Confirmando que você é o dono...');await donoPassar(adm,u.uid);}}
  catch(e){return msg(/permission/i.test(String(e&&(e.code||e.message)))?'A nuvem ainda não aceita o dono pelo Google. Fale com o suporte.':L.donoGErro(e&&e.code));}
  await papel();msg(N.dono?'Pronto! Seu acesso de dono está ligado ao seu Google.':L.donoGErro(''));if(window.nvMudou)window.nvMudou();return N.dono;}
// o dono passa a ser este usuário (as regras só deixam se for o Google do dono). O cadastro antigo fica (nomes dos registros antigos).
async function donoPassar(velho,novo){let d=null;try{const m=await docM(velho).get({source:'server'});if(m.exists)d=Object.assign({},m.data());}catch(e){}
  d=L.donoMembroNovo(d,N.nome,Date.now());const b=N.fs.batch();b.set(docM(novo),d,{merge:true});b.update(docE(),{admin:novo});await b.commit();}
// v4.3.66: ponte do app Android — o app abriu este link no navegador com ?donoApp=código. Aqui entra com Google e devolve para o app.
function qDonoLer(){try{return new URLSearchParams(location.search).get('donoApp')||'';}catch(e){return '';}}
function ponteAtiva(){return !window.AndroidDono&&L.donoNonceOk(qDonoLer());}
N.ponteAtiva=ponteAtiva;const qDono=qDonoLer();
function ponteTela(){let t=document.getElementById('nvPonte');if(!t){t=document.createElement('div');t.id='nvPonte';t.setAttribute('role','dialog');t.setAttribute('aria-label','Entrar como dono no app');document.body.appendChild(t);}
  document.body.classList.add('semAcesso');
  t.innerHTML=`<div class="qwel nvPoCx"><div class="trIc">${dgIc('chave')}</div><b class="qwH">Entrar como dono no app</b><p class="qwMsg">Use a sua conta Google.</p>
   <button class="big ok" id="pnEntrar">${dgIc('chave')} Entrar com Google</button><p class="qwInfo" id="pnMsg"></p><div id="pnVolta"></div></div>`;
  const m=x=>{const e=t.querySelector('#pnMsg');if(e)e.textContent=x;};
  t.querySelector('#pnEntrar').onclick=async()=>{if(!window.firebase||!window.QLOG_FB)return m('Não carregou. Recarregue a página.');
    let app;try{app=firebase.app('donoPonte');}catch(e){app=firebase.initializeApp(window.QLOG_FB,'donoPonte');}
    const a=app.auth();try{await a.setPersistence(firebase.auth.Auth.Persistence.NONE);}catch(e){}
    const prov=new firebase.auth.GoogleAuthProvider();try{prov.setCustomParameters({prompt:'select_account'});}catch(e){}
    m('Abrindo o Google...');let r;try{r=await a.signInWithPopup(prov);}catch(e){return m(L.donoGErro(e&&e.code));}
    const em=(r.additionalUserInfo&&r.additionalUserInfo.profile&&r.additionalUserInfo.profile.email)||(r.user&&r.user.email)||'';
    const tok=r.credential&&r.credential.idToken||'';try{await a.signOut();}catch(e){}
    if(!N.donoGoogleOk(em))return m(L.donoGErro('nao-dono'));
    const url=L.donoVoltarUrl(tok,qDono,window.QLOG_DONO&&window.QLOG_DONO.pkg);if(!url)return m(L.donoGErro(''));
    m('Google conferido. Agora volte para o app.');
    t.querySelector('#pnVolta').innerHTML=`<a class="big ok pnVoltar" id="pnVoltar" href="${L.escHTML(url)}">${dgIc('voltar')} Voltar para o app</a>`;
    t.querySelector('#pnEntrar').hidden=true;};}
if(N.ponteAtiva()){if(document.body)ponteTela();else document.addEventListener('DOMContentLoaded',ponteTela);}

N.iniciar=iniciar;
// v4.3.48: fica atualizado enquanto o app está aberto na tela (todos: ADM e colaborador, Android e site/iPhone)
// ligado: manda um sinal (membros/{uid}.ts) a cada 45 s; desligado mas já liberado: tenta conectar de novo
N.presenca={};N.PULSO_MS=45000;
N.luzes=()=>{const now=Date.now(),on=L.loginsOnline(Object.values(N.presenca||{}),now);if(N.on&&N.login)on.add(N.login);
  document.querySelectorAll('[data-luz]').forEach(el=>{const v=on.has(el.dataset.luz);el.classList.toggle('luzOn',v);el.classList.toggle('luzOff',!v);el.title=v?'Online':'Offline';el.setAttribute('aria-label',el.title);});};
let pulsando=false;
N.pulso=async()=>{if(pulsando||!N.fs||document.visibilityState!=='visible')return;pulsando=true;
  const ate=p=>Promise.race([p,new Promise(r=>setTimeout(r,15000))]);
  try{if(N.on){if(N.uid)await ate(docM().update({ts:Date.now()}));}
    else if(N.uid&&lembra()&&navigator.onLine!==false)await ate(papel());}catch(e){}finally{pulsando=false;N.luzes();}};
setInterval(()=>{N.pulso();N.luzes();},N.PULSO_MS);
['visibilitychange','pageshow','focus','online'].forEach(ev=>(ev==='visibilitychange'?document:window).addEventListener(ev,()=>N.pulso()));

// 4.3.28: 🎧 Falar com o suporte — chamados (Firestore, plano grátis). Foto comprimida dentro do próprio documento.
N.chamados=[];N.chamadosTodos=()=>L.chamadosLista(N.chamados,N.problemas);
N.enviarChamado=async c=>{if(!c)return false;if(!N.fs||!N.uid)return false;c.quemUid=N.uid;if(N.login)c.login=N.login;
  const tenta=async()=>{try{await criarComLimite('chamados','c',c);return true;}catch(e){try{await criarComLimite('problemas','p',L.chamadoParaProblema(c));return true;}catch(x){return false;}}};
  return await Promise.race([tenta(),new Promise(r=>setTimeout(()=>r(false),10000))]);};
N.notificar=(t,m)=>{try{if(window.AndroidNotif&&AndroidNotif.mostrar){AndroidNotif.mostrar(String(t),String(m||''));return;}
  if('Notification' in window&&Notification.permission==='granted'){const o={body:String(m||''),icon:'icone.png',tag:'qlog-chamado'};
    if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration().then(r=>{if(r&&r.showNotification)r.showNotification(t,o);else new Notification(t,o);}).catch(()=>{try{new Notification(t,o);}catch(e){}});else new Notification(t,o);}}catch(e){}};
N.pedirNotif=()=>{try{if(window.AndroidNotif&&AndroidNotif.pedir){AndroidNotif.pedir();return;}if('Notification' in window&&Notification.permission==='default')Notification.requestPermission();}catch(e){}};
function avisarChamado(l){if(!l.length)return;const t=l.length>1?l.length+' chamados novos':'Novo chamado: '+String(l[0].nome||'')+' — '+String(l[0].msg||'').slice(0,60);
  banner(t);N.notificar('Qlog Expedição · Suporte',t);try{if(navigator.vibrate)navigator.vibrate([150,80,150]);}catch(e){}}
function chAtualizar(){sinoMostrar();if(window.admAtualizar)window.admAtualizar('ch');if(window.admContagem)window.admContagem();}
function ouvirChamados(){let primeiro=true;
  N.unsub.push(N.fs.collection('chamados').onSnapshot(q=>{const l=[];q.forEach(d=>l.push(Object.assign({id:d.id},d.data())));N.chamados=l;
    if(!primeiro){const novos=q.docChanges().filter(c=>c.type==='added'&&!c.doc.metadata.hasPendingWrites&&c.doc.data().status==='novo');avisarChamado(novos.map(c=>c.doc.data()));}
    primeiro=false;chAtualizar();},()=>{}));}
N.resolverChamado=async c=>{if(c.reserva)await N.fs.doc('problemas/'+c.id).delete();else await N.fs.doc('chamados/'+c.id).update({status:'resolvido',resolvidoTs:Date.now()});};
N.verChamados=box=>{const e=L.escHTML;const l=N.chamadosTodos();const ic=window.Tema?Tema.ic('suporte'):'';
  box.innerHTML=`<b style="font-size:22px;display:block;margin-bottom:8px">${ic} Chamados</b>${l.length?l.map((c,i)=>`<div class="card cham" style="margin:6px 0;border-left:5px solid ${c.status==='novo'?'#e08a00':'#1b8a3a'}">
   <div style="font-size:18px"><b>${e(c.nome)}</b> <small>${c.status==='novo'?'· novo':'· resolvido'}</small></div><small>${c.ts?L.fmtData(c.ts)+' às '+L.fmtHora(c.ts):''}</small>
   <details style="margin:6px 0"${c.status==='novo'&&i===0?' open':''}><summary>Abrir</summary><div style="font-size:18px;white-space:pre-wrap;margin:6px 0">${e(c.msg)}</div>
   ${L.imgOk(c.img)?`<img src="${e(c.img)}" alt="foto" style="max-width:100%;max-height:320px;margin:4px 0;border-radius:8px">`:''}
   <small>Versão ${e(c.versao)} · ${e(c.plataforma)}${c.login?' · '+e(c.login):''}<br>${e(c.aparelho)}</small></details>
   ${c.status==='novo'?`<button class="big ok" data-chok="${i}">✅ Marcar como resolvido</button>`:''}</div>`).join(''):'<p>Nenhum chamado ainda.</p>'}`;
  box.querySelectorAll('[data-chok]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await N.resolverChamado(l[+b.dataset.chok]);toast('✅ Resolvido');}catch(x){b.disabled=false;toast(N.falhaTxt(x));}});};
})();
