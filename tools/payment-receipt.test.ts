import { inflateSync } from "node:zlib";
import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { receiptPdf, unicodePdf } from "../apps/shared/src/payment-receipt";
import { reportRows } from "../apps/shared/src/report-copy";

describe("downloadable financial receipts", () => {
  for (const [language, hospital] of [["en","Synthetic Branch"],["mr","श्री क्षेत्र रुग्णालय"]] as const) {
    it("preserves the original hospital name in " + language, async () => {
      const read = fs.readFileSync;
      const assets = vi.spyOn(fs, "readFileSync").mockImplementation((...args: Parameters<typeof read>) => {
        if (typeof args[0] === "string" && args[0].endsWith(".afm")) throw new Error("System font assets excluded from the bundle");
        return read(...args);
      });
      const pdf = await Promise.resolve().then(()=>receiptPdf({
        reference:"synthetic-receipt",issuer:"OCAIS",service:"Paid booking and tracking service",
        hospital,localTime:"2026-12-19T08:00:00",token:7,method:"cash",
        amountPaise:2000,currency:"INR",taxTreatment:"Tax classification pending",
        environment:"synthetic",
      },language)).finally(()=>assets.mockRestore());
      const text = pdf.toString("latin1");
      expect(text).toMatch(/^%PDF-/u);
      expect(text).toContain("/FontFile2");
      const lines = [...text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/gu)]
        .map(match => {
          try {return inflateSync(Buffer.from(match[1],"latin1")).toString("latin1");}
          catch {return match[1];}
        }).join("\n").replace(/\\([\\()])/gu,"$1");
      expect(lines).toContain("/ActualText");
      const decodeEscape:Record<string,string> = {t:"\t",r:"\r",n:"\n",b:"\b",f:"\f"};
      const decoded=lines.replace(/\\([trnbf])/gu,(_,key:string)=>decodeEscape[key]);
      const englishOrUnicode = Buffer.from(hospital,"utf16le").swap16().toString("latin1");
      expect(decoded.includes(englishOrUnicode) || decoded.includes(hospital)).toBe(true);
    });
  }
});

describe("Phase 7K.1 report PDF rendering",()=>{
  for(const [language,label] of [["en","Gross cash collections"],["hi","कुल नकद संग्रह"],["mr","एकूण रोख संकलन"]] as const){
    it("preserves report text and integer paise in "+language,async()=>{
      const rows=reportRows({definition:"report-7k-v1",scope:{role:"receptionist",kind:"finance",hospital:"11111111-1111-4111-8111-111111111111"},zone:"Asia/Kolkata",start:"2026-12-19",endExclusive:"2026-12-20",asOf:"2026-12-19T10:11:39.9Z",data:{unit:"INR paise",capturedCashPaise:2000,cashCollections:1}},language,"2026-12-19T10:11:39.981Z");
      const pdf=await unicodePdf(String(rows[0][0]),language,rows.map(row=>row.join(" · ")));
      const streams=[...pdf.toString("latin1").matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/gu)].map(match=>{
        try{return inflateSync(Buffer.from(match[1],"latin1")).toString("latin1");}catch{return match[1];}
      }).join("\n").replace(/\\([\\()])/gu,"$1");
      expect(streams).toContain("/ActualText");
      const escapes:Record<string,string>={t:"\t",r:"\r",n:"\n",b:"\b",f:"\f"};
      const decoded=streams.replace(/\\([trnbf])/gu,(_,key:string)=>escapes[key]);
      expect(decoded.includes(label)||decoded.includes(Buffer.from(label,"utf16le").swap16().toString("latin1"))).toBe(true);
      expect(rows.some(row=>row.includes(2000))).toBe(true);
    });
  }
});
