// Área da equipe: login, painel, gestão das mesas de cada baile, bailes, cativos e colaboradores.
import { acoes, formularios, entradas, abrirFolha, fecharFolha, aviso, icone, ocupado } from "../ui.js";
import {
  nomeAtracao, idBaile, esc, brl, dataLonga, dataCurta, dataHoraBR, linkWhats, telWhats, copiar, hojeISO, ehSabado, diaOperacional,
} from "../util.js";
import { NIVEIS, TURNOS, PADROES } from "../config.js";
import { pode, ROTULO_STATUS, mensagemConfirmacao, resumoOcupacao } from "../dominio.js";
import { CATIVOS_ANTIGOS, URL_BANCO_ANTIGO } from "../cativos-antigos.js";
import { criarMapa } from "../mapa.js";
import { MESAS, TODAS, ZONAS, lugaresDe, zonaDaMesa } from "../layout.js";
import {
  tituloBaile, horarioBaile, precoMesa, cartaoBaile, zonasChips, legendaEquipe, ferramentasMapa, carregando, vazio,
} from "./comum.js";

const q = (raiz, sel) => raiz.querySelector(sel);
const ordemTurno = { unico: 0, tarde: 1, noite: 2 };

function textoEvento(e) {
  const nome = e.nome ? ` — ${esc(e.nome)}` : "";
  const det = e.detalhe ? ` <span class="muted">(${esc(e.detalhe)})</span>` : "";
  return `<b>${esc(e.por || "")}</b> ${esc(e.acao || "")}${nome}${det}`;
}

function mostrarErro(raiz, msg) {
  const el = raiz.querySelector(".erro-form");
  if (el) { el.hidden = false; el.textContent = msg; } else aviso(msg, "erro");
}

// =====================================================================
// Entrada: login ou painel
// =====================================================================
export function viewEquipe(ctx) {
  if (!ctx.sessaoCarregada) {
    ctx.principal.innerHTML = carregando("Verificando acesso…");
    return () => {};
  }
  return ctx.sessao ? viewPainel(ctx) : viewLogin(ctx);
}

function viewLogin(ctx) {
  const demo = ctx.api.modo === "demo";
  ctx.principal.innerHTML = `
    <div class="login-caixa pilha">
      <div class="cartao">
        <h1 style="font-size:24px;font-weight:800">Área da equipe</h1>
        <p class="muted small" style="margin:6px 0 16px">Entre com o usuário e a senha que o administrador criou para você.</p>
        <form data-form="login" class="pilha" autocomplete="on">
          <div class="campo"><label for="f-usuario">Usuário</label>
            <input id="f-usuario" name="usuario" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required data-foco></div>
          <div class="campo"><label for="f-senha">Senha</label>
            <input id="f-senha" name="senha" type="password" autocomplete="current-password" required></div>
          <div class="erro-form" hidden></div>
          <button class="btn btn-prim btn-bloco" type="submit">Entrar</button>
        </form>
      </div>
      ${demo ? `<div class="cartao areia"><h3>Modo demonstração</h3><p class="small muted">Use um destes acessos de teste:<br>
        <b>admin</b> / admin — nível 3, acesso total<br><b>caixa</b> / caixa — nível 2, reserva e cancela<br><b>recepcao</b> / recepcao — nível 1, só reserva</p></div>` : ""}
    </div>`;
  const campo = q(ctx.principal, "#f-usuario");
  if (campo) campo.focus();
  formularios.login = async (form) => {
    const botao = form.querySelector("button[type=submit]");
    form.querySelector(".erro-form").hidden = true;
    try {
      await ocupado(botao, () => ctx.api.entrar(form.usuario.value, form.senha.value));
    } catch (e) {
      mostrarErro(form, e.message);
    }
  };
  return () => {};
}

// =====================================================================
// Painel
// =====================================================================
function viewPainel(ctx) {
  const raiz = ctx.principal;
  const s = ctx.sessao;
  const adm = pode(s.nivel, "gerenciarBailes");
  raiz.innerHTML = `
    <div class="pilha-g">
      <div class="painel-topo">
        <div class="avatar">${esc((s.nome || "?").trim().charAt(0).toUpperCase())}</div>
        <div class="flex1"><b>${esc(s.nome)}</b><br><small>${esc(NIVEIS[s.nivel]?.nome || "")}</small></div>
        <button class="btn btn-fantasma-claro btn-peq" data-acao="sair">Sair</button>
      </div>
      ${adm ? `<div class="acoes-adm">
        <a class="btn btn-prim" href="#/equipe/novo">Novo baile</a>
        <a class="btn btn-sec" href="#/equipe/importar">Importar</a>
        <a class="btn btn-sec" href="#/equipe/cativos">Cativos</a>
        <a class="btn btn-sec" href="#/equipe/usuarios">Equipe</a></div>` : ""}
      ${adm ? `<a class="cartao areia" href="#/equipe/sincronizar" style="display:block"><b>Trazer reservas do site antigo</b><br><span class="small muted">Para quem ainda reservou no ReservaMesas antigo</span></a>` : ""}
      <section>
        <div class="titulo-secao"><h2>Bailes</h2></div>
        <div class="lista-bailes duas" id="proximos">${carregando()}</div>
        <div style="margin-top:12px"><button class="btn btn-sec btn-peq" data-acao="anteriores" id="btn-ant">Ver bailes anteriores</button></div>
        <div class="lista-bailes duas" id="anteriores" style="margin-top:10px"></div>
      </section>
    </div>`;

  const hrefDe = (b) => (b.reservavel ? `#/equipe/baile/${b.id}` : adm ? `#/equipe/baile/${b.id}/editar` : `#/baile/${b.id}`);
  acoes.sair = async () => { await ctx.api.sair(); ctx.navegar("#/equipe"); };
  acoes.anteriores = async (el) => {
    await ocupado(el, async () => {
      try {
        const lista = await ctx.api.buscarBailesAnteriores(20);
        q(raiz, "#anteriores").innerHTML = lista.length
          ? lista.map((b) => cartaoBaile(b, hrefDe(b))).join("")
          : vazio("Nenhum baile anterior");
        el.hidden = true;
      } catch (e) { aviso(e.message, "erro"); }
    });
  };

  // Sábados que ainda não receberam os cativos (criados antes desta função): aplica sozinho, uma vez por baile.
  let aplicando = false;
  async function completarCativos(lista) {
    if (!adm || aplicando) return;
    const faltam = lista.filter((b) => b.reservavel && !b.cativosAplicados);
    if (!faltam.length) return;
    aplicando = true;
    try {
      for (const b of faltam) await ctx.api.aplicarCativos(b.id, { uid: ctx.sessao.uid, nome: ctx.sessao.nome });
      aviso("Cativos colocados nos sábados cadastrados.", "ok");
    } catch (e) { console.error(e); } finally { aplicando = false; }
  }

  const des = ctx.api.ouvirBailes((lista, err) => {
    const box = q(raiz, "#proximos");
    if (!box) return;
    if (!err && lista) completarCativos(lista);
    if (err) { box.innerHTML = vazio("Não foi possível carregar os bailes", "Confira a conexão e tente de novo."); return; }
    box.innerHTML = lista.length
      ? lista.map((b) => cartaoBaile(b, hrefDe(b))).join("")
      : vazio("Nenhum baile cadastrado", adm ? "Toque em “Novo baile” para criar o primeiro." : "Peça a um administrador para cadastrar os bailes.");
  });
  return () => des();
}

// =====================================================================
// Gestão das mesas de um baile
// =====================================================================
const CSS_FOLHA = `
@page { size: A4 landscape; margin: 6mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
.barra { padding: 10px; background: #eee; display: flex; gap: 12px; align-items: center; font-size: 16px; }
.barra button.bv { background: #fff; color: #7a1f2b; border: 2px solid #7a1f2b; }
.barra button { font-size: 20px; padding: 10px 18px; border-radius: 10px; border: 0; background: #7a1f2b; color: #fff; font-weight: 700; }
@media print { .barra { display: none; } }
#folha-impressao { display: flex; flex-direction: column; width: 285mm; height: 195mm; margin: 6mm auto; }
@media print { #folha-impressao { width: 100%; height: 195mm; margin: 0; } }
.pc-topo { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5pt solid #000; padding-bottom: 1.5mm; margin-bottom: 2mm; }
.pc-topo h1 { font-size: 15pt; margin: 0; } .pc-topo p { margin: 0; font-size: 10.5pt; font-weight: 700; }
.pc-grade { flex: 1; display: grid; grid-template-columns: repeat(10, 1fr); grid-template-rows: repeat(10, 1fr); grid-auto-flow: column; gap: 1.2mm; min-height: 0; }
.pc { border: 1pt solid #000; border-radius: 1.2mm; padding: 1mm; display: flex; flex-direction: column; align-items: center; overflow: hidden; background: #fff; min-height: 0; }
.pc b { font-size: 10pt; line-height: 1; }
.pc .pp { display: flex; gap: .6mm; margin: .6mm 0; } .pp i, .pc-leg .pp i { width: 1.3mm; height: 1.3mm; background: #000; border-radius: 50%; display: inline-block; }
.pc em { font-style: normal; font-size: 11.5pt; font-weight: 900; text-align: center; line-height: 1.05; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word; -webkit-text-stroke: .2pt currentColor; color: #000; width: 100%; margin-top: .3mm; }
.pc.res { border-color: #1a4fa0; } .pc.res em { color: #0b3a8c; } .pc.res b { color: #1a4fa0; }
.pc.cat { border-color: #cc0000; } .pc.cat em { color: #b80000; } .pc.cat b { color: #cc0000; }
.pc.blq, .pc.vaz { background: #ddd; } .pc.vaz b { color: #999; }
.pc-leg { display: flex; gap: 6mm; font-size: 8.5pt; margin-top: 1.5mm; align-items: center; } .pc-leg .pp { display: inline-flex; gap: .6mm; margin-right: 1mm; }
.pc-leg .rr { color: #1a4fa0; } .pc-leg .cc { color: #cc0000; }
`;

export function viewBaileEquipe(ctx, id) {
  const raiz = ctx.principal;
  const s = ctx.sessao;
  const nivel = s.nivel;
  const ator = () => ({ uid: ctx.sessao.uid, nome: ctx.sessao.nome });
  raiz.innerHTML = carregando();

  let baile, ocup, reservas = {}, historico = [], montado = false;
  let aba = "mapa", filtro = "todas", busca = "", selecionada = null, mapa = null;
  let folha = null, mesaAberta = null, passo = "ver";

  const nomesDoMapa = () => Object.fromEntries(Object.entries(reservas).map(([n, r]) => [n, r.nome]));

  function montar() {
    const b = baile;
    const adm = pode(nivel, "gerenciarBailes");
    raiz.innerHTML = `
      <a class="voltar" href="#/equipe">${icone("seta").replace("<svg", '<svg width="16" height="16"')} Voltar aos bailes</a>
      <div class="titulo-pagina"><h1>${esc(tituloBaile(b))}</h1>
        <p>${esc(dataLonga(b.data))}${horarioBaile(b) ? " · " + esc(horarioBaile(b)) : ""}${b.turno !== "unico" ? " · " + esc(TURNOS[b.turno]) : ""}</p></div>
      ${b.reservavel ? `<div class="linha quebra" style="margin-bottom:10px">
        <button class="btn btn-prim btn-peq" data-acao="imprimir">Imprimir</button>
        <button class="btn btn-sec btn-peq" data-acao="imprimir-vazio">Imprimir vazio</button></div>` : ""}
      ${adm ? `<div class="linha quebra" style="margin-bottom:14px">
        <a class="btn btn-sec btn-peq" href="#/equipe/baile/${id}/editar">Editar baile</a>
        ${b.reservavel ? `<button class="btn btn-sec btn-peq" data-acao="aplicar-cativos">Aplicar cativos do modelo</button>` : ""}</div>` : ""}
      ${b.reservavel ? `
        <div class="resumo" id="resumo"></div>
        <div style="height:14px"></div>
        <div class="abas" id="abas">
          <button class="aba ativa" data-acao="aba" data-aba="mapa">Mapa</button>
          <button class="aba" data-acao="aba" data-aba="lista">Lista</button>
          <button class="aba" data-acao="aba" data-aba="historico">Histórico</button></div>
        <div style="height:12px"></div>
        <div id="aba-mapa">${zonasChips()}${ferramentasMapa()}<div class="mapa-caixa" id="mapa-host"></div>${legendaEquipe()}</div>
        <div id="aba-lista" hidden></div>
        <div id="aba-historico" hidden></div>`
        : `<div class="cartao areia"><p class="small muted">Este baile não tem reserva de mesa pelo sistema (só os bailes de sábado da casa têm). Aqui você pode ajustar atração, horários e valores.</p></div>`}`;
    if (b.reservavel) mapa = criarMapa(q(raiz, "#mapa-host"), { publico: false, aoClicar: abrirMesa });
    montado = true;
    atualizar();
  }

  function atualizar() {
    if (!montado || !baile.reservavel) return;
    if (ocup === undefined) return;
    if (ocup === null) {
      q(raiz, "#resumo").innerHTML = "";
      q(raiz, "#aba-mapa").innerHTML = vazio("Este baile ainda não tem mapa de mesas", "Peça a um administrador para conferir o cadastro do baile.");
      mapa = null;
      return;
    }
    const r = resumoOcupacao(ocup);
    q(raiz, "#resumo").innerHTML =
      `<div><b>${r.livre}</b><span>Livres</span></div><div><b>${r.reservada}</b><span>Reservadas</span></div>` +
      `<div><b>${r.pendente}</b><span>Aguardando</span></div><div><b>${r.cativa}</b><span>Cativas</span></div>`;
    if (mapa) mapa.atualizar({ status: ocup, nomes: nomesDoMapa(), selecionada });
    if (aba === "lista") desenharLista();
    if (aba === "historico") desenharHistorico();
    if (folha) folha.sincronizar();
  }

  // Lista em grade, como no site antigo: todas as mesas de uma vez, cada uma num quadradinho.
  function desenharLista() {
    const box = q(raiz, "#aba-lista");
    const foco = document.activeElement && document.activeElement.id === "busca-mesas";
    const chips = [["todas", "Todas"], ["reservada", "Reservadas"], ["pendente", "Aguardando"], ["cativa", "Cativas"], ["livre", "Livres"]]
      .map(([v, r]) => `<button class="chip${filtro === v ? " ativo" : ""}" data-acao="filtro" data-f="${v}">${r}</button>`).join("");
    const termo = busca.trim().toLowerCase();
    const existe = new Set(TODAS);
    const celulas = [];
    for (let i = 1; i <= 100; i++) {
      const n = String(i).padStart(2, "0");
      if (!existe.has(n)) { celulas.push(`<div class="cel vazia" aria-hidden="true"><b>${n}</b></div>`); continue; }
      const st = ocup[n] || "livre";
      const r = reservas[n];
      const texto = `${n} ${r ? `${r.nome} ${r.telefone || ""} ${r.obs || ""}` : ""}`.toLowerCase();
      const ok = (filtro === "todas" || st === filtro) && (!termo || texto.includes(termo));
      const pontos = "<i></i>".repeat(lugaresDe(n) >= 4 ? 4 : 2);
      celulas.push(`<button class="cel ${st}${ok ? "" : " apagada"}" data-acao="mesa" data-mesa="${n}" aria-label="Mesa ${n}, ${esc(ROTULO_STATUS[st])}${r ? ", " + esc(r.nome) : ""}">
        <b>${n}</b><span class="pts">${pontos}</span><em>${r ? esc(String(r.nome).trim().split(/\s+/)[0]) : ""}</em></button>`);
    }
    box.innerHTML =
      `<div class="busca">${icone("busca")}<input id="busca-mesas" type="search" placeholder="Buscar por nome, telefone ou mesa" value="${esc(busca)}" data-input="busca" autocomplete="off"></div>` +
      `<div style="height:10px"></div><div class="chips">${chips}</div>` +
      `<div class="grade-mesas">${celulas.join("")}</div>` +
      `<div class="legenda-grade"><span><i class="lg livre"></i>Livre</span><span><i class="lg reservada"></i>Reservada</span><span><i class="lg pendente"></i>Aguardando</span><span><i class="lg cativa"></i>Cativa</span><span><i class="lg bloqueada"></i>Indisponível</span><span class="pts"><i></i><i></i> 2 pessoas</span><span class="pts"><i></i><i></i><i></i><i></i> 4 pessoas</span></div>`;
    if (foco) { const i = q(box, "#busca-mesas"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }

  function desenharHistorico() {
    const box = q(raiz, "#aba-historico");
    box.innerHTML = historico.length
      ? `<div class="cartao"><div class="historico">${historico.map((e) =>
          `<div class="ev"><time>${esc(dataHoraBR(e.quando))}</time><span class="m">${esc(e.mesa || "")}</span><span>${textoEvento(e)}</span></div>`).join("")}</div></div>`
      : vazio("Nenhum registro ainda", "Reservas e cancelamentos deste baile aparecem aqui.");
  }

  // ---------- folha da mesa ----------
  function assinaturaMesa(n) {
    const evs = historico.filter((e) => e.mesa === n);
    return [ocup && ocup[n], JSON.stringify(reservas[n] || null), evs.length, evs[0] && evs[0].id].join("|");
  }

  function historicoDaMesa(n) {
    const evs = historico.filter((e) => e.mesa === n);
    return `<h3 style="margin:24px 0 4px;font-size:14px;font-weight:800">Histórico desta mesa neste baile</h3>` +
      (evs.length
        ? `<div class="historico">${evs.map((e) => `<div class="ev"><time>${esc(dataHoraBR(e.quando))}</time><span>${textoEvento(e)}</span></div>`).join("")}</div>`
        : `<p class="small muted" style="margin-top:6px">Nenhum registro ainda.</p>`);
  }

  function msgConfirmacao(n, nome) {
    return mensagemConfirmacao({
      mesa: n, nome, baile, dataLonga: dataLonga(baile.data),
      horario: horarioBaile(baile) || "—",
    });
  }

  function renderMesa(n) {
    const st = (ocup && ocup[n]) || "livre";
    const r = reservas[n];
    const lug = lugaresDe(n);
    const preco = precoMesa(baile, lug);
    const cab = `<h2>Mesa ${n}</h2><p class="sub">${lug} lugares${preco ? " · " + esc(preco) : ""} · <span class="pill ${st}">${esc(ROTULO_STATUS[st])}</span></p>`;
    let corpo = "";

    if (st === "livre") {
      corpo = `<form data-form="mesa-reservar" class="pilha" style="margin-top:16px" autocomplete="off">
        <div class="campo"><label for="m-nome">Nome</label><input id="m-nome" name="nome" required data-foco autocomplete="off"></div>
        <div class="form-grid dois">
          <div class="campo"><label for="m-tel">Telefone (opcional)</label><input id="m-tel" name="telefone" type="tel" inputmode="tel" autocomplete="off"></div>
          <div class="campo"><label for="m-obs">Observação</label><input id="m-obs" name="obs" autocomplete="off"></div></div>
        <label class="marcar"><input type="checkbox" name="pendente"> Aguardando pagamento (Pix)</label>
        <div class="erro-form" hidden></div>
        <button class="btn btn-prim btn-bloco" type="submit">Reservar mesa ${n}</button></form>
        ${pode(nivel, "bloquear") ? `<button class="btn btn-sec btn-bloco btn-peq" style="margin-top:10px" data-acao="mesa-bloquear">Bloquear mesa (tirar de venda)</button>` : ""}`;
    } else if (st === "bloqueada") {
      corpo = `<div class="pilha" style="margin-top:16px"><div class="aviso">Esta mesa está bloqueada e não aparece para o público.</div>
        ${pode(nivel, "bloquear") ? `<button class="btn btn-prim btn-bloco" data-acao="mesa-liberar">Liberar mesa</button>` : ""}
        <div class="erro-form" hidden></div></div>`;
    } else if (passo === "editar" && r) {
      corpo = `<form data-form="mesa-editar" class="pilha" style="margin-top:16px" autocomplete="off">
        <div class="campo"><label for="m-nome">Nome</label><input id="m-nome" name="nome" value="${esc(r.nome)}" required data-foco autocomplete="off"></div>
        <div class="form-grid dois">
          <div class="campo"><label for="m-tel">Telefone</label><input id="m-tel" name="telefone" type="tel" inputmode="tel" value="${esc(r.telefone || "")}" autocomplete="off"></div>
          <div class="campo"><label for="m-obs">Observação</label><input id="m-obs" name="obs" value="${esc(r.obs || "")}" autocomplete="off"></div></div>
        <div class="erro-form" hidden></div>
        <button class="btn btn-prim btn-bloco" type="submit">Salvar alterações</button>
        <button class="btn btn-sec btn-bloco" type="button" data-acao="mesa-passo" data-passo="ver">Voltar</button></form>`;
    } else if (passo === "cancelar" && r) {
      const cativo = r.tipo === "cativo";
      corpo = `<div class="pilha" style="margin-top:16px"><div class="aviso">${cativo
        ? `Remover o cativo <b>${esc(r.nome)}</b> só deste baile? Nos outros bailes ele continua. A mesa fica livre para outra pessoa.`
        : `Cancelar a reserva de <b>${esc(r.nome)}</b>? A mesa volta a ficar livre.`}</div>
        <div class="erro-form" hidden></div>
        <button class="btn btn-perigo btn-bloco" data-acao="mesa-cancelar-ok">${cativo ? "Sim, remover o cativo" : "Sim, cancelar a reserva"}</button>
        <button class="btn btn-sec btn-bloco" data-acao="mesa-passo" data-passo="ver">Voltar</button></div>`;
    } else {
      // reservada, pendente ou cativa
      const nome = r ? r.nome : "(sem dados da reserva)";
      const cativo = r && r.tipo === "cativo";
      const msg = msgConfirmacao(n, nome);
      const tel = r && r.telefone ? telWhats(r.telefone) : "";
      corpo = `<div class="cartao" style="margin-top:16px">
          <div style="font-size:20px;font-weight:800">${esc(nome)}</div>
          ${cativo ? `<span class="etiqueta cinza">Cliente cativo</span>` : ""}
          ${r && r.telefone ? `<div class="small" style="margin-top:6px"><a href="tel:${esc(r.telefone)}">${esc(r.telefone)}</a></div>` : ""}
          ${r && r.obs ? `<div class="small muted" style="margin-top:2px">${esc(r.obs)}</div>` : ""}
          ${r && r.por ? `<div class="tiny muted" style="margin-top:8px">Registrado por ${esc(r.por)}${r.quando ? " em " + esc(dataHoraBR(r.quando)) : ""}</div>` : ""}
        </div>
        <div class="pilha" style="margin-top:14px">
          <div class="erro-form" hidden></div>
          ${st === "pendente" && pode(nivel, "confirmarPagamento") ? `<button class="btn btn-prim btn-bloco" data-acao="mesa-pago">Confirmar pagamento</button>` : ""}
          <button class="btn btn-sec btn-bloco" data-acao="mesa-copiar">Copiar confirmação para o cliente</button>
          ${tel ? `<a class="btn btn-zap btn-bloco" href="${linkWhats(tel, msg)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>` : ""}
          ${r && pode(nivel, "editar") ? `<button class="btn btn-sec btn-bloco" data-acao="mesa-passo" data-passo="editar">Editar dados</button>` : ""}
          ${pode(nivel, "cancelar") ? `<button class="btn btn-perigo btn-bloco" data-acao="mesa-passo" data-passo="cancelar">${cativo ? "Remover cativo deste baile" : "Cancelar reserva"}</button>` : ""}
          ${!pode(nivel, "cancelar") ? `<div class="aviso">Seu acesso permite fazer reservas, mas não editar nem cancelar. Fale com um administrador.</div>` : ""}
        </div>`;
    }
    return cab + corpo + historicoDaMesa(n);
  }

  function abrirMesa(n) {
    if (!ocup) { aviso("Este baile ainda não tem mapa de mesas.", "erro"); return; }
    mesaAberta = n;
    passo = "ver";
    selecionada = n;
    if (mapa) mapa.atualizar({ status: ocup, nomes: nomesDoMapa(), selecionada });
    folha = abrirFolha({
      render: () => renderMesa(n),
      assinatura: () => assinaturaMesa(n),
      aoFechar: () => {
        selecionada = null; mesaAberta = null; folha = null; passo = "ver";
        if (mapa) mapa.atualizar({ status: ocup || {}, nomes: nomesDoMapa(), selecionada });
      },
    });
  }

  // Executa uma ação da folha: mostra erro dentro dela, fecha se der certo.
  async function executar(origem, fn, ok, fechar = true) {
    const corpo = folha ? folha.corpo : raiz;
    const botao = origem.matches && origem.matches("form") ? origem.querySelector("button[type=submit]") : origem;
    const erroEl = corpo.querySelector(".erro-form");
    if (erroEl) erroEl.hidden = true;
    try {
      await ocupado(botao, fn);
      aviso(ok, "ok");
      if (fechar) fecharFolha();
    } catch (e) {
      mostrarErro(corpo, e.message);
    }
  }

  formularios["mesa-reservar"] = (form) =>
    executar(form, () => ctx.api.reservar(id, mesaAberta, {
      nome: form.nome.value, telefone: form.telefone.value, obs: form.obs.value, pendente: form.pendente.checked,
    }, ator()), `Mesa ${mesaAberta} reservada.`);
  formularios["mesa-editar"] = (form) =>
    executar(form, () => ctx.api.editarReserva(id, mesaAberta, {
      nome: form.nome.value, telefone: form.telefone.value, obs: form.obs.value,
    }, ator()), "Reserva atualizada.");

  acoes["mesa-passo"] = (el) => { passo = el.dataset.passo; if (folha) folha.desenhar(); };
  acoes["mesa-pago"] = (el) => executar(el, () => ctx.api.confirmarPagamento(id, mesaAberta, ator()), "Pagamento confirmado.", false);
  acoes["mesa-cancelar-ok"] = (el) => executar(el, () => ctx.api.cancelarReserva(id, mesaAberta, ator()), "Pronto: a mesa está livre.");
  acoes["mesa-bloquear"] = (el) => executar(el, () => ctx.api.definirBloqueio(id, mesaAberta, true, ator()), "Mesa bloqueada.");
  acoes["mesa-liberar"] = (el) => executar(el, () => ctx.api.definirBloqueio(id, mesaAberta, false, ator()), "Mesa liberada.");
  acoes["mesa-copiar"] = async () => {
    const r = reservas[mesaAberta];
    const ok = await copiar(msgConfirmacao(mesaAberta, r ? r.nome : ""));
    aviso(ok ? "Mensagem copiada." : "Não foi possível copiar.", ok ? "ok" : "erro");
  };

  acoes.mesa = (el) => abrirMesa(el.dataset.mesa);
  // ---------- impressão (A4 deitado, 10 mesas por coluna, igual ao site antigo) ----------
  function imprimirFolha(comNomes) {
    if (!ocup) { aviso("Este baile ainda não tem mapa de mesas.", "erro"); return; }
    const existe = new Set(TODAS);
    const r = resumoOcupacao(ocup);
    const celulas = [];
    for (let i = 1; i <= 100; i++) {
      const n = String(i).padStart(2, "0");
      if (!existe.has(n)) { celulas.push(`<div class="pc vaz"><b>${n}</b></div>`); continue; }
      const st = ocup[n] || "livre";
      const res = reservas[n];
      const pontos = "<i></i>".repeat(lugaresDe(n) >= 4 ? 4 : 2);
      const bloq = st === "bloqueada" ? " blq" : "";
      const nome = comNomes && res ? esc(res.nome) : "";
      const cls = comNomes ? (st === "cativa" ? " cat" : st === "reservada" || st === "pendente" ? " res" : "") : "";
      celulas.push(`<div class="pc${bloq}${cls}"><b>${n}</b><span class="pp">${pontos}</span><em>${nome}</em></div>`);
    }
    const titulo = `${dataLonga(baile.data)}${baile.turno !== "unico" ? " — " + TURNOS[baile.turno] : ""}`;
    document.getElementById("folha-impressao")?.remove();
    const miolo = `<div class="pc-topo"><div><h1>Reserva de Mesas</h1><p>${esc(titulo)}${baile.banda ? " · " + esc(nomeAtracao(baile.banda, baile.data)) : ""}</p></div>
      ${comNomes ? `<p class="pc-res">${r.reservada + r.pendente} reservadas · ${r.cativa} cativas · ${r.livre} livres</p>` : `<p class="pc-res">Lista em branco para anotar à mão</p>`}</div>
      <div class="pc-grade">${celulas.join("")}</div>
      <div class="pc-leg"><span><i class="pp"><i></i><i></i></i> 2 pessoas</span><span><i class="pp"><i></i><i></i><i></i><i></i></i> 4 pessoas</span>${comNomes ? `<span class="rr">Azul: reservada</span><span class="cc">Vermelho: cativa</span>` : ""}<span>Cinza: indisponível</span></div>`;
    // Página própria (nova aba): o iPhone imprime ela inteira, sem depender do CSS do app.
    const w = window.open("", "_blank");
    if (!w) { aviso("O navegador bloqueou a janela de impressão. Permita pop-ups para este site e tente de novo.", "erro"); return; }
    w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=1100"><title>Reserva de Mesas</title><style>${CSS_FOLHA}</style></head><body><div class="barra"><button class="bv" onclick="window.close();setTimeout(function(){location.href='${location.href.split("#")[0] + location.hash}'},300)">← Voltar</button><button onclick="window.print()">🖨️ Imprimir</button><span>No iPhone: toque em Imprimir e, em Orientação, escolha horizontal.</span></div><div id="folha-impressao">${miolo}</div></body></html>`);
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 400);
  }
  acoes.imprimir = () => imprimirFolha(true);
  acoes["imprimir-vazio"] = () => imprimirFolha(false);

  acoes.aba = (el) => {
    aba = el.dataset.aba;
    raiz.querySelectorAll("#abas .aba").forEach((b) => b.classList.toggle("ativa", b === el));
    for (const a of ["mapa", "lista", "historico"]) q(raiz, "#aba-" + a).hidden = aba !== a;
    if (aba === "lista") desenharLista();
    if (aba === "historico") desenharHistorico();
  };
  acoes.filtro = (el) => { filtro = el.dataset.f; desenharLista(); };
  entradas.busca = (el) => { busca = el.value; desenharLista(); };
  acoes.zona = (el) => { if (!mapa) return; el.dataset.zona === "geral" ? mapa.visaoGeral() : mapa.irParaZona(el.dataset.zona); };
  acoes["zoom-mais"] = () => mapa && mapa.zoomMais();
  acoes["zoom-menos"] = () => mapa && mapa.zoomMenos();
  acoes["aplicar-cativos"] = (el) =>
    ocupado(el, async () => {
      try {
        const n = await ctx.api.aplicarCativos(id, ator());
        aviso(n ? `${n} cativo(s) aplicado(s).` : "Nenhum cativo novo para aplicar.", "ok");
      } catch (e) { aviso(e.message, "erro"); }
    });

  const desfazer = [];
  desfazer.push(ctx.api.ouvirBaile(id, (b, err) => {
    baile = b;
    if (b === null) {
      montado = false;
      raiz.innerHTML = `<a class="voltar" href="#/equipe">${icone("seta")} Voltar aos bailes</a>` + vazio(err ? "Não foi possível carregar este baile" : "Baile não encontrado");
      return;
    }
    if (!montado) montar();
  }));
  desfazer.push(ctx.api.ouvirOcupacao(id, (m) => { ocup = m; atualizar(); }));
  desfazer.push(ctx.api.ouvirReservas(id, (r, err) => {
    if (err) aviso("Sem permissão para ver os nomes das reservas.", "erro");
    reservas = r || {}; atualizar();
  }));
  desfazer.push(ctx.api.ouvirHistorico(id, (h) => { historico = h || []; atualizar(); }));
  return () => { desfazer.forEach((f) => f()); fecharFolha(); document.getElementById("folha-impressao")?.remove(); document.body.classList.remove("imprimindo"); };
}

// =====================================================================
// Novo baile / editar baile (administrador)
// =====================================================================
export function viewBaileForm(ctx, id) {
  const raiz = ctx.principal;
  const editando = !!id;
  const ator = () => ({ uid: ctx.sessao.uid, nome: ctx.sessao.nome });
  raiz.innerHTML = carregando();
  let desfazer = () => {};

  function desenhar(b) {
    const n = (v) => (v === null || v === undefined ? "" : v);
    const base = b || { data: diaOperacional(), turno: "noite", ...PADROES.noite, mesa2: PADROES.mesa2, mesa4: PADROES.mesa4, reservavel: ehSabado(diaOperacional()) };
    raiz.innerHTML = `
      <a class="voltar" href="${editando ? (b.reservavel ? "#/equipe/baile/" + id : "#/equipe") : "#/equipe"}">${icone("seta").replace("<svg", '<svg width="16" height="16"')} Voltar</a>
      <div class="titulo-pagina"><h1>${editando ? "Editar baile" : "Novo baile"}</h1>
        <p>${editando ? esc(dataLonga(b.data)) + " · " + esc(TURNOS[b.turno]) : "Cadastre a data, a atração e os valores."}</p></div>
      <form data-form="baile" class="cartao pilha" autocomplete="off">
        <div class="form-grid dois">
          <div class="campo"><label for="b-data">Data</label><input id="b-data" name="data" type="date" value="${esc(base.data)}" required ${editando ? "disabled" : ""}></div>
          <div class="campo"><label for="b-turno">Turno</label><select id="b-turno" name="turno" ${editando ? "disabled" : ""}>
            ${["tarde", "noite", "unico"].map((t) => `<option value="${t}" ${base.turno === t ? "selected" : ""}>${t === "unico" ? "Único (dia inteiro)" : TURNOS[t]}</option>`).join("")}</select></div></div>
        <div class="campo"><label for="b-banda">Atração / banda</label><input id="b-banda" name="banda" value="${esc(base.banda || "")}" placeholder="Ex.: Banda Reflexus"></div>
        <div class="campo"><label for="b-estilo">Estilo ou descrição curta</label><input id="b-estilo" name="estilo" value="${esc(base.estilo || "")}" placeholder="Ex.: Dança de salão · samba · bolero"></div>
        <div class="form-grid dois">
          <div class="campo"><label for="b-abre">Abre</label><input id="b-abre" name="abre" value="${esc(n(base.abre))}" placeholder="22h"></div>
          <div class="campo"><label for="b-fecha">Fecha</label><input id="b-fecha" name="fecha" value="${esc(n(base.fecha))}" placeholder="4h"></div></div>
        <div class="form-grid dois">
          <div class="campo"><label for="b-ingresso">Ingresso (R$ por pessoa)</label><input id="b-ingresso" name="ingresso" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(n(base.ingresso))}"></div>
          <div class="campo"><label for="b-promo">Na lista / promocional (R$)</label><input id="b-promo" name="promo" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(n(base.promo))}"></div></div>
        <div class="form-grid dois">
          <div class="campo"><label for="b-m2">Mesa de 2 lugares (R$)</label><input id="b-m2" name="mesa2" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(n(base.mesa2))}"></div>
          <div class="campo"><label for="b-m4">Mesa de 4 lugares (R$)</label><input id="b-m4" name="mesa4" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(n(base.mesa4))}"></div></div>
        <label class="marcar"><input type="checkbox" name="reservavel" ${base.reservavel ? "checked" : ""} ${editando && base.reservavel ? "disabled" : ""}> Aceita reserva de mesa (bailes de sábado da casa)</label>
        <p class="tiny muted">${editando ? (base.reservavel ? "Reservas de mesa já habilitadas neste baile." : "Marque e salve para habilitar as reservas agora: as mesas nascem com os cativos do modelo.") : "Ao criar com reserva de mesa, as mesas já nascem com os cativos do modelo (tela “Cativos”)."}</p>
        <div class="campo"><label for="b-obs">Descrição do baile (aparece para o público, opcional)</label><textarea id="b-obs" name="obs">${esc(base.obs || "")}</textarea></div>
        <div class="erro-form" hidden></div>
        <button class="btn btn-prim btn-bloco" type="submit">${editando ? "Salvar alterações" : "Criar baile"}</button>
        ${editando && !base.reservavel ? `<button class="btn btn-sec btn-bloco" type="button" data-acao="excluir-baile" style="margin-top:10px;color:#a83e28">Excluir este baile (duplicado)</button><p class="tiny muted">Só bailes sem reserva de mesa podem ser excluídos.</p>` : ""}
      </form>`;

    const form = q(raiz, "form");
    if (!editando) {
      const sugerirReserva = () => {
        form.reservavel.checked = form.turno.value !== "unico" && ehSabado(form.data.value || diaOperacional());
      };
      form.turno.addEventListener("change", () => {
        const p = PADROES[form.turno.value] || PADROES.unico;
        form.abre.value = p.abre ?? ""; form.fecha.value = p.fecha ?? "";
        form.ingresso.value = p.ingresso ?? ""; form.promo.value = p.promo ?? "";
        sugerirReserva();
      });
      form.data.addEventListener("change", sugerirReserva);
    }
  }

  acoes["excluir-baile"] = (el) => {
    if (!confirm("Excluir este baile? Isso não pode ser desfeito.")) return;
    ocupado(el, async () => {
      try { await ctx.api.excluirBaile(id); aviso("Baile excluído.", "ok"); ctx.navegar("#/equipe"); }
      catch (e) { aviso(e.message, "erro"); }
    });
  };

  formularios.baile = async (form) => {
    const botao = form.querySelector("button[type=submit]");
    form.querySelector(".erro-form").hidden = true;
    const dados = {
      data: form.data.value, turno: form.turno.value, banda: form.banda.value, estilo: form.estilo.value,
      abre: form.abre.value.trim(), fecha: form.fecha.value.trim(),
      ingresso: form.ingresso.value, promo: form.promo.value, mesa2: form.mesa2.value, mesa4: form.mesa4.value,
      reservavel: form.reservavel.checked, obs: form.obs.value,
    };
    try {
      await ocupado(botao, async () => {
        if (editando) {
          await ctx.api.atualizarBaile(id, dados);
          const liga = form.reservavel.checked && !form.reservavel.disabled;
          if (liga) await ctx.api.habilitarReservas(id, ator());
          aviso(liga ? "Baile atualizado. Reservas de mesa habilitadas." : "Baile atualizado.", "ok");
          ctx.navegar(liga ? `#/equipe/baile/${id}` : "#/equipe");
        } else {
          const novo = await ctx.api.criarBaile(dados, ator());
          aviso("Baile criado.", "ok");
          ctx.navegar(dados.reservavel ? `#/equipe/baile/${novo}` : "#/equipe");
        }
      });
    } catch (e) {
      mostrarErro(form, e.message);
    }
  };

  if (editando) {
    let feito = false;
    desfazer = ctx.api.ouvirBaile(id, (b) => {
      if (feito || b === undefined) return;
      feito = true;
      if (b === null) { raiz.innerHTML = vazio("Baile não encontrado"); return; }
      desenhar(b);
    });
  } else desenhar(null);
  return () => desfazer();
}

// =====================================================================
// Modelo de cativos (administrador)
// =====================================================================
export function viewCativos(ctx) {
  const raiz = ctx.principal;
  let turno = "noite", modelo = null;

  raiz.innerHTML = `
    <a class="voltar" href="#/equipe">${icone("seta").replace("<svg", '<svg width="16" height="16"')} Voltar</a>
    <div class="titulo-pagina"><h1>Cativos</h1><p>Clientes com mesa fixa. Este é o modelo usado quando um baile novo é criado.</p></div>
    <div class="aviso" style="margin-bottom:14px">Os cativos valem para <b>todos os sábados</b>: os novos já nascem com eles e, os sábados já cadastrados recebem sozinhos na primeira vez (só em mesas livres, sem mexer em reservas). Mudanças depois valem para os próximos bailes; para levar uma mudança aos sábados já criados, use o botão abaixo. Para tirar um cativo de uma data só, cancele direto na mesa daquele baile.</div>
    <button class="btn btn-sec btn-bloco btn-peq" style="margin-bottom:12px" data-acao="cativo-aplicar-todos">Aplicar nos sábados já cadastrados</button>
    <div class="abas" id="abas-turno">
      <button class="aba" data-acao="turno" data-t="tarde">Sábado tarde</button>
      <button class="aba ativa" data-acao="turno" data-t="noite">Sábado noite</button></div>
    <div style="height:12px"></div>
    <div class="linha" style="gap:8px">
      <button class="btn btn-prim" style="flex:1" data-acao="cativo-novo">Adicionar cativo</button>
      <button class="btn btn-sec" style="flex:1" data-acao="cativo-antigo">Trazer do site antigo</button></div>
    <div style="height:12px"></div>
    <div class="pilha" id="lista" style="gap:8px">${carregando()}</div>`;

  // Leva o modelo para todos os sábados futuros já cadastrados (só ocupa mesas livres; nunca mexe em reservas).
  async function propagar(turnos) {
    const bailes = await new Promise((ok, no) => {
      let des = () => {};
      let feito = false;
      des = ctx.api.ouvirBailes((lista, err) => {
        if (feito) return;
        feito = true;
        setTimeout(() => des(), 0);
        err ? no(new Error("Não foi possível ler os bailes.")) : ok(lista || []);
      });
    });
    let mesas = 0, bailesTocados = 0;
    for (const b of bailes) {
      if (!b.reservavel || !turnos.includes(b.turno)) continue;
      const n = await ctx.api.aplicarCativos(b.id, { uid: ctx.sessao.uid, nome: ctx.sessao.nome });
      if (n) { mesas += n; bailesTocados++; }
    }
    return { mesas, bailesTocados };
  }
  async function propagarComAviso(turnos) {
    try {
      const r = await propagar(turnos);
      aviso(r.mesas ? `Cativos aplicados em ${r.bailesTocados} sábado(s) (${r.mesas} mesas).` : "Todos os sábados já estão com os cativos.", "ok");
    } catch (e) { aviso(e.message, "erro"); }
  }

  async function carregar() {
    q(raiz, "#lista").innerHTML = carregando();
    try { modelo = await ctx.api.lerCativos(turno); } catch (e) { modelo = null; aviso(e.message, "erro"); }
    desenhar();
  }

  function desenhar() {
    const box = q(raiz, "#lista");
    if (!modelo) { box.innerHTML = vazio("Não foi possível carregar os cativos"); return; }
    const mesas = Object.keys(modelo).sort((a, b) => Number(a) - Number(b));
    box.innerHTML = mesas.length
      ? mesas.map((n) => `<button class="linha-res" data-acao="cativo-editar" data-mesa="${n}"><span class="n">${n}</span>
          <span class="t"><b>${esc(modelo[n].nome)}</b><small>${esc(modelo[n].telefone || "sem telefone")}</small></span></button>`).join("")
      : vazio("Nenhum cativo neste turno");
  }

  function abrirEdicao(mesaAtual) {
    const novo = !mesaAtual;
    const livres = TODAS.filter((n) => !modelo[n]);
    const c = novo ? { nome: "", telefone: "" } : modelo[mesaAtual];
    folhaCativo({ novo, mesaAtual, livres, c });
  }

  function folhaCativo({ novo, mesaAtual, livres, c }) {
    abrirFolha({
      render: () => `<h2>${novo ? "Novo cativo" : "Mesa " + mesaAtual}</h2>
        <p class="sub">${esc(turno === "tarde" ? "Sábado tarde" : "Sábado noite")}</p>
        <form data-form="cativo" class="pilha" style="margin-top:16px" autocomplete="off">
          <div class="campo"><label for="c-mesa">Mesa</label>
            ${novo ? `<select id="c-mesa" name="mesa" required>${livres.map((n) => `<option value="${n}">${n} · ${lugaresDe(n)} lugares</option>`).join("")}</select>`
              : `<input id="c-mesa" name="mesa" value="${mesaAtual}" readonly>`}</div>
          <div class="campo"><label for="c-nome">Nome</label><input id="c-nome" name="nome" value="${esc(c.nome)}" required data-foco autocomplete="off"></div>
          <div class="campo"><label for="c-tel">Telefone</label><input id="c-tel" name="telefone" type="tel" inputmode="tel" value="${esc(c.telefone || "")}" autocomplete="off"></div>
          <div class="erro-form" hidden></div>
          <button class="btn btn-prim btn-bloco" type="submit">Salvar</button>
          ${novo ? "" : `<button class="btn btn-perigo btn-bloco" type="button" data-acao="cativo-remover" data-mesa="${mesaAtual}">Remover do modelo</button>`}
        </form>`,
    });
  }

  async function salvar(origem, fn, ok) {
    const botao = origem.matches && origem.matches("form") ? origem.querySelector("button[type=submit]") : origem;
    try {
      await ocupado(botao, async () => { await fn(); await ctx.api.salvarCativos(turno, modelo); });
      aviso(ok, "ok");
      fecharFolha();
      desenhar();
    } catch (e) {
      const el = document.querySelector("#camada .erro-form");
      if (el) { el.hidden = false; el.textContent = e.message; } else aviso(e.message, "erro");
    }
  }

  formularios.cativo = (form) =>
    salvar(form, () => { modelo[form.mesa.value] = { nome: form.nome.value.trim(), telefone: form.telefone.value.trim() }; }, "Cativo salvo no modelo.");
  acoes["cativo-remover"] = (el) => salvar(el, () => { delete modelo[el.dataset.mesa]; }, "Cativo removido do modelo.");
  // Junta a lista fixa do site antigo com as mudanças feitas lá depois (lidas do banco antigo).
  acoes["cativo-antigo"] = (el) => ocupado(el, async () => {
    const novo = { tarde: {}, noite: {} };
    let aviso2 = "";
    for (const t of ["tarde", "noite"]) {
      const m = {};
      for (const [n, nome] of Object.entries(CATIVOS_ANTIGOS[t])) m[n] = { nome, telefone: "" };
      try {
        const r = await fetch(`${URL_BANCO_ANTIGO}/cativos/${t}.json`);
        if (!r.ok) throw new Error(r.status);
        const vivo = (await r.json()) || {};
        for (const [n, v] of Object.entries(vivo)) {
          const nome = v && typeof v === "object" ? v.nome : v;
          if (nome) m[n] = { nome: String(nome), telefone: v && v.telefone ? String(v.telefone) : "" };
          else delete m[n];
        }
      } catch { aviso2 = "Não consegui ler as alterações recentes do site antigo; usei só a lista fixa."; }
      novo[t] = m;
    }
    const total = (t) => Object.keys(novo[t]).length;
    abrirFolha({
      render: () => `<h2>Trazer do site antigo</h2>
        <p class="sub">Sábado tarde: <b>${total("tarde")}</b> cativos · Sábado noite: <b>${total("noite")}</b> cativos</p>
        ${aviso2 ? `<div class="aviso" style="margin-top:12px">${esc(aviso2)}</div>` : ""}
        <div class="aviso" style="margin-top:12px">Isso <b>substitui</b> o modelo atual de cativos dos dois turnos. Depois de importar, os cativos também são aplicados em todos os sábados já cadastrados.</div>
        <div class="erro-form" hidden></div>
        <button class="btn btn-prim btn-bloco" style="margin-top:14px" data-acao="cativo-antigo-ok">Importar agora</button>`,
    });
    acoes["cativo-antigo-ok"] = (b) => ocupado(b, async () => {
      try {
        await ctx.api.salvarCativos("tarde", novo.tarde);
        await ctx.api.salvarCativos("noite", novo.noite);
        modelo = novo[turno];
        fecharFolha(); desenhar();
        aviso("Cativos importados.", "ok");
        await propagarComAviso(["tarde", "noite"]);
      } catch (e) { const er = document.querySelector("#camada .erro-form"); if (er) { er.hidden = false; er.textContent = e.message; } }
    });
  });
  acoes["cativo-aplicar-todos"] = (el) => ocupado(el, () => propagarComAviso([turno]));
  acoes["cativo-novo"] = () => { if (modelo) abrirEdicao(null); };
  acoes["cativo-editar"] = (el) => { if (modelo) abrirEdicao(el.dataset.mesa); };
  acoes.turno = (el) => {
    turno = el.dataset.t;
    raiz.querySelectorAll("#abas-turno .aba").forEach((b) => b.classList.toggle("ativa", b === el));
    carregar();
  };

  carregar();
  return () => fecharFolha();
}

// =====================================================================
// Colaboradores (administrador)
// =====================================================================
export function viewColaboradores(ctx) {
  const raiz = ctx.principal;
  raiz.innerHTML = `
    <a class="voltar" href="#/equipe">${icone("seta").replace("<svg", '<svg width="16" height="16"')} Voltar</a>
    <div class="titulo-pagina"><h1>Equipe</h1><p>Quem pode entrar no sistema e o que cada pessoa pode fazer.</p></div>
    <div class="grade-2 igual">
      <div class="pilha"><div class="tabela-colab" id="lista">${carregando()}</div></div>
      <div class="cartao"><h3>Novo colaborador</h3>
        <form data-form="colab" class="pilha" autocomplete="off">
          <div class="campo"><label for="n-nome">Nome</label><input id="n-nome" name="nome" required autocomplete="off"></div>
          <div class="campo"><label for="n-usuario">Usuário (para entrar)</label><input id="n-usuario" name="usuario" required autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off">
            <span class="dica">Letras minúsculas, números, ponto, traço ou _. Ex.: maria.caixa</span></div>
          <div class="campo"><label for="n-senha">Senha</label><input id="n-senha" name="senha" type="text" minlength="6" required autocomplete="off" autocapitalize="none">
            <span class="dica">Mínimo de 6 caracteres. Passe a senha para a pessoa pessoalmente.</span></div>
          <div class="campo"><label for="n-nivel">Nível de acesso</label><select id="n-nivel" name="nivel">
            ${[1, 2, 3].map((n) => `<option value="${n}" ${n === 2 ? "selected" : ""}>${n} · ${esc(NIVEIS[n].nome)}</option>`).join("")}</select>
            <span class="dica" id="dica-nivel"></span></div>
          <div class="erro-form" hidden></div>
          <button class="btn btn-prim btn-bloco" type="submit">Criar colaborador</button>
        </form>
        <p class="tiny muted" style="margin-top:12px">Esqueceram a senha? Desative o acesso antigo e crie um usuário novo. A pessoa também pode ter a senha redefinida no console do Firebase.</p>
      </div>
    </div>`;

  const form = q(raiz, "form");
  const dica = () => { q(raiz, "#dica-nivel").textContent = NIVEIS[form.nivel.value].desc; };
  form.nivel.addEventListener("change", dica);
  dica();

  formularios.colab = async (f) => {
    const botao = f.querySelector("button[type=submit]");
    f.querySelector(".erro-form").hidden = true;
    try {
      await ocupado(botao, () => ctx.api.criarColaborador({ nome: f.nome.value, usuario: f.usuario.value, senha: f.senha.value, nivel: f.nivel.value }, { nome: ctx.sessao.nome }));
      aviso("Colaborador criado.", "ok");
      f.reset(); f.nivel.value = "2"; dica();
    } catch (e) {
      mostrarErro(f, e.message);
    }
  };
  entradas["colab-nivel"] = async (el) => {
    try { await ctx.api.atualizarColaborador(el.dataset.uid, { nivel: el.value }); aviso("Nível atualizado.", "ok"); }
    catch (e) { aviso(e.message, "erro"); }
  };
  acoes["colab-ativo"] = async (el) => {
    try {
      await ocupado(el, () => ctx.api.atualizarColaborador(el.dataset.uid, { ativo: el.dataset.ativo === "1" }));
      aviso(el.dataset.ativo === "1" ? "Acesso reativado." : "Acesso desativado.", "ok");
    } catch (e) { aviso(e.message, "erro"); }
  };

  const des = ctx.api.ouvirColaboradores((lista, err) => {
    const box = q(raiz, "#lista");
    if (!box) return;
    if (err || !lista) { box.innerHTML = vazio("Não foi possível carregar a equipe", "Confira se você é administrador."); return; }
    box.innerHTML = lista.map((c) => {
      const eu = c.uid === ctx.sessao.uid;
      return `<div class="colab${c.ativo ? "" : " inativo"}"><div class="t"><b>${esc(c.nome)}${eu ? " (você)" : ""}</b><small class="muted">usuário: ${esc(c.usuario)}${c.ativo ? "" : " · desativado"}</small></div>
        <select data-input="colab-nivel" data-uid="${esc(c.uid)}" ${eu ? "disabled" : ""} aria-label="Nível de ${esc(c.nome)}">
          ${[1, 2, 3].map((n) => `<option value="${n}" ${Number(c.nivel) === n ? "selected" : ""}>Nível ${n}</option>`).join("")}</select>
        ${eu ? "" : `<button class="btn btn-sec btn-peq" data-acao="colab-ativo" data-uid="${esc(c.uid)}" data-ativo="${c.ativo ? 0 : 1}">${c.ativo ? "Desativar" : "Reativar"}</button>`}</div>`;
    }).join("") || vazio("Nenhum colaborador");
  });
  return () => des();
}

// =====================================================================
// Importar programação (administrador): cola uma lista e cria vários bailes de uma vez
// =====================================================================
export function viewImportar(ctx) {
  const raiz = ctx.principal;
  const ator = () => ({ uid: ctx.sessao.uid, nome: ctx.sessao.nome });
  let lista = null;

  raiz.innerHTML = `
    <a class="voltar" href="#/equipe">${icone("seta").replace("<svg", '<svg width="16" height="16"')} Voltar</a>
    <div class="titulo-pagina"><h1>Importar programação</h1><p>Cole aqui a lista de bailes que a Claude preparou a partir do documento do mês.</p></div>
    <div class="cartao pilha">
      <div class="campo"><label for="imp-texto">Lista de bailes</label>
        <textarea id="imp-texto" rows="9" spellcheck="false" placeholder='[ {"data":"2026-11-01","turno":"unico","banda":"Alexandre","abre":"18h","fecha":"23h","descricao":"Noite de bolero e samba"} ]'></textarea>
        <span class="dica">Cada baile pode ter uma "descricao" (texto livre que aparece para o público). Datas que já existem são puladas (o nome da atração e a "descricao" são atualizados; o resto não muda), então não tem problema colar duas vezes.</span></div>
      <div class="erro-form" hidden></div>
      <button class="btn btn-sec btn-bloco" data-acao="imp-conferir">Conferir lista</button>
      <div id="imp-previa"></div>
    </div>`;

  const erro = (m) => { const e = q(raiz, ".erro-form"); e.hidden = !m; e.textContent = m || ""; };

  acoes["imp-conferir"] = () => {
    erro("");
    q(raiz, "#imp-previa").innerHTML = "";
    lista = null;
    let dados;
    try { dados = JSON.parse(q(raiz, "#imp-texto").value); } catch { erro("Não consegui ler a lista. Cole exatamente o texto que a Claude mandou, do [ até o ]."); return; }
    if (!Array.isArray(dados) || !dados.length) { erro("A lista está vazia."); return; }
    for (const d of dados) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data || "") || !["tarde", "noite", "unico"].includes(d.turno)) {
        erro(`Item com data ou turno inválido: ${JSON.stringify(d).slice(0, 80)}`); return;
      }
      if (d.descricao && !d.obs) d.obs = d.descricao;
      if (d.reservavel === undefined) d.reservavel = d.turno !== "unico" && ehSabado(d.data);
    }
    lista = dados;
    q(raiz, "#imp-previa").innerHTML =
      `<p class="small muted" style="margin:6px 0">${dados.length} bailes encontrados. Confira e clique em importar.</p>` +
      `<div class="pilha" style="gap:6px">${dados.map((d) =>
        `<div class="linha-res" style="cursor:default"><span class="n" style="width:auto;padding:0 8px">${esc(d.data.slice(8))}/${esc(d.data.slice(5, 7))}</span>
        <span class="t"><b>${esc(nomeAtracao(d.banda, d.data) || "(sem atração)")}</b><small>${esc(TURNOS[d.turno] || "")} · ${esc(d.abre || "?")} às ${esc(d.fecha || "?")}${d.reservavel ? " · com reserva de mesa" : ""}${d.obs ? " · " + esc(String(d.obs).slice(0, 60)) + (String(d.obs).length > 60 ? "…" : "") : ""}</small></span></div>`).join("")}</div>
      <div style="height:12px"></div><button class="btn btn-prim btn-bloco" data-acao="imp-importar">Importar ${dados.length} bailes</button>`;
  };

  acoes["imp-importar"] = (el) => ocupado(el, async () => {
    let novos = 0, pulados = 0, atualizados = 0;
    const falhas = [];
    for (const d of lista) {
      try { await ctx.api.criarBaile(d, ator()); novos++; }
      catch (e) {
        if (!/Já existe/.test(e.message)) { falhas.push(`${d.data}: ${e.message}`); continue; }
        // Baile que já existe: atualiza nome da atração, horários e descrição.
        const texto = String(d.descricao ?? d.obs ?? "").trim();
        const campos = {};
        if (texto) campos.obs = texto;
        if (String(d.banda || "").trim()) campos.banda = d.banda;
        if (String(d.abre || "").trim()) campos.abre = d.abre;
        if (String(d.fecha || "").trim()) campos.fecha = d.fecha;
        if (texto || campos.banda) {
          try { await ctx.api.atualizarBaile(idBaile(d.data, d.turno), campos); atualizados++; }
          catch (e2) { falhas.push(`${d.data}: ${e2.message}`); }
        } else pulados++;
      }
    }
    q(raiz, "#imp-previa").innerHTML =
      `<div class="aviso"><b>${novos}</b> bailes criados · <b>${atualizados}</b> já existentes tiveram nome da atração e descrição atualizados · <b>${pulados}</b> já existiam e foram pulados${falhas.length ? ` · <b>${falhas.length}</b> com erro:<br>${falhas.map(esc).join("<br>")}` : ""}</div>
       <p style="margin-top:12px"><a class="btn btn-prim" href="#/equipe">Ver no painel</a></p>`;
    aviso("Importação concluída.", falhas.length ? "erro" : "ok");
  });
  return () => {};
}

// =====================================================================
// Trazer as reservas do site antigo (administrador). Pode ser repetido sem duplicar nada.
// =====================================================================
export function viewSincronizar(ctx) {
  const raiz = ctx.principal;
  const ator = () => ({ uid: ctx.sessao.uid, nome: ctx.sessao.nome });
  let plano = null;

  raiz.innerHTML = `
    <a class="voltar" href="#/equipe">${icone("seta").replace("<svg", '<svg width="16" height="16"')} Voltar</a>
    <div class="titulo-pagina"><h1>Reservas do site antigo</h1><p>Traz para o site novo as reservas futuras que foram feitas no ReservaMesas.</p></div>
    <div class="cartao pilha">
      <p class="small muted">Só entram bailes de hoje em diante que já estejam cadastrados aqui. Pode repetir quantas vezes quiser: o que já foi trazido é pulado. Nada é apagado no site antigo.</p>
      <div class="erro-form" hidden></div>
      <button class="btn btn-sec btn-bloco" data-acao="sinc-conferir">Conferir o que será trazido</button>
      <div id="sinc-previa"></div>
    </div>`;

  const erro = (m) => { const e = q(raiz, ".erro-form"); e.hidden = !m; e.textContent = m || ""; };
  const uma = (registrar) => new Promise((ok) => {
    let des = () => {}, feito = false;
    des = registrar((v) => { if (feito) return; feito = true; setTimeout(() => des(), 0); ok(v); });
  });
  const norm = (t) => String(t || "").trim().toLowerCase();

  acoes["sinc-conferir"] = (el) => ocupado(el, async () => {
    erro(""); plano = null;
    q(raiz, "#sinc-previa").innerHTML = carregando("Lendo o site antigo…");
    let dados;
    try {
      const r = await fetch(`${URL_BANCO_ANTIGO}/reservas.json`);
      if (!r.ok) throw new Error(r.status);
      dados = (await r.json()) || {};
    } catch { q(raiz, "#sinc-previa").innerHTML = ""; erro("Não consegui ler o site antigo agora. Confira a internet e tente de novo."); return; }

    const hoje = diaOperacional();
    const itens = [], semBaile = [];
    let jaTem = 0;
    const conflitos = [];
    const cativosModelo = {};
    for (const t of ["tarde", "noite"]) cativosModelo[t] = await ctx.api.lerCativos(t);

    for (const [data, turnos] of Object.entries(dados)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data < hoje || !turnos || typeof turnos !== "object") continue;
      for (const [turno, mesas] of Object.entries(turnos)) {
        if (!["tarde", "noite"].includes(turno) || !mesas || typeof mesas !== "object") continue;
        const id = `${data}_${turno}`;
        const baile = await uma((cb) => ctx.api.ouvirBaile(id, cb));
        if (!baile || !baile.reservavel) { if (Object.values(mesas).some((m) => m && m.name && m.name !== "__livre__")) semBaile.push(`${dataCurta(data)} ${TURNOS[turno] || turno}`); continue; }
        const ocup = await uma((cb) => ctx.api.ouvirOcupacao(id, cb)) || {};
        const reservas = await uma((cb) => ctx.api.ouvirReservas(id, cb)) || {};
        for (const [mesa, v] of Object.entries(mesas)) {
          if (!v || typeof v !== "object" || !TODAS.includes(mesa)) continue;
          const nome = String(v.name || "").trim();
          const st = ocup[mesa] || "livre";
          const cativoNome = (cativosModelo[turno][mesa] || {}).nome;
          if (nome === "__livre__") {
            if (st === "cativa") itens.push({ id, data, turno, mesa, tipo: "tirar-cativo", nome: (reservas[mesa] || {}).nome || cativoNome });
            continue;
          }
          if (!nome) continue;
          if (cativoNome && norm(cativoNome) === norm(nome)) continue;
          if (reservas[mesa] && norm(reservas[mesa].nome) === norm(nome)) { jaTem++; continue; }
          if (st === "livre") itens.push({ id, data, turno, mesa, tipo: "nova", nome, obs: v.obs || "" });
          else if (st === "cativa") itens.push({ id, data, turno, mesa, tipo: "trocar-cativo", nome, obs: v.obs || "", antes: (reservas[mesa] || {}).nome });
          else conflitos.push(`${dataCurta(data)} ${TURNOS[turno]} · mesa ${mesa}: no site antigo “${nome}”, aqui ${st === "bloqueada" ? "está bloqueada" : "“" + ((reservas[mesa] || {}).nome || "outra pessoa") + "”"}`);
        }
      }
    }
    itens.sort((a, b) => (a.data + a.turno + a.mesa).localeCompare(b.data + b.turno + b.mesa));
    plano = itens;
    const novas = itens.filter((i) => i.tipo === "nova").length;
    const trocas = itens.filter((i) => i.tipo === "trocar-cativo").length;
    const tiradas = itens.filter((i) => i.tipo === "tirar-cativo").length;
    const rot = { nova: "Reserva nova", "trocar-cativo": "Troca o cativo", "tirar-cativo": "Cativo ausente" };
    q(raiz, "#sinc-previa").innerHTML = `
      <div class="aviso"><b>${novas}</b> reservas novas · <b>${trocas}</b> trocas de cativo · <b>${tiradas}</b> cativos que não vêm · ${jaTem} já estavam aqui</div>
      ${conflitos.length ? `<div class="aviso" style="margin-top:8px"><b>Conferir à mão (${conflitos.length}):</b> a mesa já tem outra pessoa aqui, então não foi mexida.<br>${conflitos.map(esc).join("<br>")}</div>` : ""}
      ${semBaile.length ? `<p class="small muted" style="margin-top:8px">Sem baile cadastrado aqui (não entram): ${esc([...new Set(semBaile)].join(", "))}</p>` : ""}
      ${itens.length ? `<div class="pilha" style="gap:6px;margin-top:10px;max-height:340px;overflow:auto">${itens.map((i) =>
        `<div class="linha-res" style="cursor:default"><span class="n" style="width:auto;padding:0 8px">${esc(dataCurta(i.data))}</span><span class="t"><b>Mesa ${i.mesa} · ${esc(i.nome || "")}</b><small>${esc(TURNOS[i.turno])} · ${rot[i.tipo]}${i.antes ? " (era " + esc(i.antes) + ")" : ""}</small></span></div>`).join("")}</div>
        <button class="btn btn-prim btn-bloco" style="margin-top:12px" data-acao="sinc-importar">Trazer ${itens.length} alterações</button>`
        : `<p class="small" style="margin-top:10px"><b>Está tudo em dia.</b> Não há nada novo para trazer.</p>`}`;
  });

  acoes["sinc-importar"] = (el) => ocupado(el, async () => {
    let ok = 0; const falhas = [];
    for (const i of plano || []) {
      try {
        if (i.tipo === "tirar-cativo") await ctx.api.cancelarReserva(i.id, i.mesa, ator());
        else {
          if (i.tipo === "trocar-cativo") await ctx.api.cancelarReserva(i.id, i.mesa, ator());
          await ctx.api.reservar(i.id, i.mesa, { nome: i.nome, telefone: "", obs: i.obs, pendente: false }, ator());
        }
        ok++;
      } catch (e) { falhas.push(`${dataCurta(i.data)} mesa ${i.mesa}: ${e.message}`); }
    }
    q(raiz, "#sinc-previa").innerHTML = `<div class="aviso"><b>${ok}</b> alterações trazidas${falhas.length ? ` · <b>${falhas.length}</b> com erro:<br>${falhas.map(esc).join("<br>")}` : ""}</div>
      <p style="margin-top:12px"><a class="btn btn-prim" href="#/equipe">Ver no painel</a></p>`;
    plano = null;
    aviso("Reservas trazidas do site antigo.", falhas.length ? "erro" : "ok");
  });
  return () => {};
}
