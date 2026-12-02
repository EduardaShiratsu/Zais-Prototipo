// Faixa "Instale o app da Zais": Android com um toque, iPhone com passo a passo,
// e aviso para quem abriu pelo navegador interno do Instagram/Facebook.
import { esc } from "./util.js";

const CHAVE = "zais-instalar-dispensado";
const UA = navigator.userAgent || "";
const ios = /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/i.test(UA);
const noInsta = /Instagram|FBAN|FBAV|FB_IAB/i.test(UA);
const instalado = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

let pedido = null;
function dispensado() { try { return Date.now() - Number(localStorage.getItem(CHAVE) || 0) < 7 * 864e5; } catch { return false; } }
function dispensar() { try { localStorage.setItem(CHAVE, String(Date.now())); } catch { /* ignora */ } }

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedido = e; desenhar(); });
window.addEventListener("appinstalled", () => { pedido = null; remover(); });

function remover() { document.getElementById("faixa-instalar")?.remove(); }

function conteudo() {
  if (noInsta) {
    const passo = "Toque nos <b>três pontinhos ( ••• )</b> no canto de cima e escolha <b>“Abrir no navegador externo”</b>. Lá aparece como instalar.";
    return { titulo: "Abra no navegador para instalar", texto: passo, botao: "" };
  }
  if (pedido) return { titulo: "Instale o app da Zais", texto: "Programação e mesas na tela inicial do seu celular, com um toque.", botao: `<button class="btn btn-prim btn-peq" data-instalar="app">Instalar</button>` };
  if (ios) return { titulo: "Instale o app da Zais", texto: "Toque em <b>Compartilhar</b> (o quadradinho com a seta ↑, embaixo) e depois em <b>“Adicionar à Tela de Início”</b>.", botao: "" };
  return null;
}

export function desenhar() {
  remover();
  if (instalado || dispensado() || !(ios || android)) return;
  const c = conteudo();
  if (!c) return;
  const el = document.createElement("div");
  el.id = "faixa-instalar";
  el.className = "faixa-instalar";
  el.innerHTML = `<div class="fi-texto"><b>${esc(c.titulo)}</b><span>${c.texto}</span></div>${c.botao}
    <button class="fi-fechar" data-instalar="fechar" aria-label="Fechar">×</button>`;
  document.body.appendChild(el);
}

// Ouvinte próprio: o painel limpa o registro de ações a cada tela, então não dá para usá-lo aqui.
export function ligarInstalar() {
  document.addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-instalar]");
    if (!el) return;
    ev.preventDefault();
    if (el.dataset.instalar === "fechar") { dispensar(); remover(); return; }
    if (!pedido) return;
    pedido.prompt();
    try { await pedido.userChoice; } catch { /* ignora */ }
    pedido = null; remover();
  });
  desenhar();
}
