/*!
 * @geoleaf-plugins/print — PT dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { PrintLangDict } from "./lang-fr.js";

const langPrintPt: PrintLangDict = {
    "print.toolbar.button": "Imprimir",
    "print.emprise.hint": "Desenhe a área a imprimir",
    "print.emprise.hint.touch": "Desenhe a área com o dedo",
    "print.emprise.keyboard": "Inserir a área",
    "print.emprise.prompt": "Área a imprimir",
    "print.modal.field.title": "Título",
    "print.modal.field.description": "Descrição",
    "print.modal.check.scale": "Barra de escala",
    "print.modal.check.northArrow": "Seta norte",
    "print.modal.check.annotations": "Anotações",
    "print.modal.format": "Formato de papel",
    "print.modal.scaleLocked": "Escala bloqueada",
    "print.modal.redefineExtent": "Escolher a área no mapa",
    "print.modal.options": "Elementos da página",
    "print.modal.previewAlt": "Pré-visualização da página {format}, escala 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.error.tainted":
        "Não é possível exportar: uma fonte de tiles não suporta CORS. Configure um endpoint de servidor ou utilize fontes compatíveis com CORS.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Legenda incompleta, entradas sem espaço nesta página: {count}. Escolha um formato maior ou oculte camadas.",
    "print.outage":
        "{layer}: fluxo em direto interrompido, os dados impressos podem estar desatualizados.",
    "print.outageSince": "Últimos dados recebidos: {time}.",
    "print.error.render": "Erro ao renderizar o mapa.",
    "print.error.pdfWriter":
        "Não foi possível criar o PDF: o módulo que o escreve não está neste dispositivo. Tente novamente com rede ou exporte em JPG.",
    "print.error.serverFailed": "O servidor de renderização retornou um erro.",
    "print.spinner.rendering": "A renderizar…",
    "print.aria.scaleLocked": "Escala bloqueada em",
};

export default langPrintPt;
