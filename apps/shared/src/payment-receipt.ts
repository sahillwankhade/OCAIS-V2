import PDFDocument from "pdfkit";
// @ts-expect-error The Next and Vite asset loaders inline the font data URI.
import fontData from "./fonts/receipt-font.ttf?inline";
import { paymentCopy, receiptLines, type PaymentLanguage, type Receipt } from "./payment-copy";

export function receiptPdf(receipt:Receipt, language:PaymentLanguage) {
  const title=paymentCopy(language)("receipt");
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
  for (const line of receiptLines(receipt,language)) {
    document.markContent("Span",{actual:line});
    document.text(line,{lineGap:4});
    document.endMarkedContent();
  }
  document.end();
  return result;
}
