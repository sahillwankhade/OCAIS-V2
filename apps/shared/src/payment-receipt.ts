// Use the CommonJS entry so Next's server webpack does not bundle the font engine's ESM assets.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PDFDocument: typeof import("pdfkit") = require("pdfkit");
// @ts-expect-error The Next and Vite asset loaders inline the font data URI.
import fontData from "./fonts/receipt-font.ttf?inline";
import { paymentCopy, receiptLines, type PaymentLanguage, type Receipt } from "./payment-copy";

export function receiptPdf(receipt:Receipt, language:PaymentLanguage) {
  return unicodePdf(paymentCopy(language)("receipt"), language, receiptLines(receipt,language));
}

export function unicodePdf(title: string, language: PaymentLanguage, lines: readonly string[]) {
  // Skip the default Helvetica file. The embedded font is the only runtime font asset.
  const document=new PDFDocument({size:"A4",lang:language,pdfVersion:"1.5",font:"",info:{Title:"OCAIS · "+title}});
  const font=Buffer.from(fontData.slice(fontData.indexOf(",")+1),"base64");
  const result=new Promise<Buffer>((resolve,reject)=>{
    const chunks:Buffer[]=[];
    document.on("data",(chunk:Buffer)=>chunks.push(chunk));
    document.on("end",()=>resolve(Buffer.concat(chunks)));
    document.on("error",reject);
  });

  document.font(font).fontSize(12);
  for (const line of lines) {
    document.markContent("Span",{actual:line});
    document.text(line,{lineGap:4});
    document.endMarkedContent();
  }
  document.end();
  return result;
}
