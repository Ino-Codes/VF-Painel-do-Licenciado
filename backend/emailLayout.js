// Moldura dos e-mails do Painel (cabeçalho preto com o logo, corpo branco,
// rodapé de mensagem automática) — a mesma dos e-mails de chamados.
// Quem usa monta só o miolo.

const FRONTEND_URL = process.env.FRONTEND_URL || "https://painel.vcorporate.com.br";

const escaparHtml = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * @param {object} p
 * @param {string} p.titulo   título do e-mail (texto puro)
 * @param {string} p.nome     nome de quem recebe (texto puro)
 * @param {string} p.corpoHtml miolo já em HTML (escape o que vier do usuário)
 * @param {{ texto: string, caminho: string }} [p.botao] link para o Painel
 */
function montarEmail({ titulo, nome, corpoHtml, botao }) {
  const botaoHtml = botao
    ? `
        <table border="0" cellspacing="0" cellpadding="0" style="margin:24px 0 8px;">
          <tr><td align="center" style="background:#8a6c35;border-radius:6px;">
            <a href="${FRONTEND_URL}${botao.caminho}" target="_blank" style="font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;padding:12px 24px;display:inline-block;">${escaparHtml(botao.texto)}</a>
          </td></tr>
        </table>`
    : "";
  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head><meta charset="utf-8" /></head>
    <body style="margin:0;padding:0;background-color:#f4f4f4;font-family:'Segoe UI',Arial,sans-serif;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0">
        <tr><td align="center" style="padding:20px 0;">
          <table width="600" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
            <tr><td align="center" style="background:#111217;padding:20px 0;">
              <img src="https://res.cloudinary.com/dsgbgrll5/image/upload/v1782936553/textobranco_zxw32o.png" alt="V-CORP" style="width:200px;height:auto;">
            </td></tr>
            <tr><td style="padding:30px 40px;color:#2D2C2B;font-size:16px;line-height:1.6;">
              <h2 style="font-size:22px;color:#0D0D0D;margin-top:0;">${escaparHtml(titulo)}</h2>
              <p>Olá, ${escaparHtml(nome) || "colaborador"},</p>
              ${corpoHtml}
              ${botaoHtml}
            </td></tr>
            <tr><td align="center" style="background:#f8f9fa;padding:20px;font-size:12px;color:#6c757d;">
              <p>V-CORP Soluções Corporativas © ${new Date().getFullYear()}</p>
              <p>Esta é uma mensagem automática. Por favor, não responda a este e-mail.</p>
            </td></tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
  `;
}

module.exports = { montarEmail, escaparHtml, FRONTEND_URL };
