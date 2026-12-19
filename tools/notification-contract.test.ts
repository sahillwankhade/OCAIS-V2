import { describe,expect,it } from "vitest";
import { msg91Request,otpDeliveryChoice,minimalPushPayload } from "../packages/notifications/src";

describe("Phase 7J provider request contracts",()=>{
  it("selects WhatsApp first and validates explicit SMS alternatives",()=>{
    expect(otpDeliveryChoice(undefined)).toBe("whatsapp");
    expect(otpDeliveryChoice("sms")).toBe("sms");
    expect(otpDeliveryChoice("email")).toBeNull();
  });
  it("keeps Web Push payload minimal",()=>{
    expect(Object.keys(minimalPushPayload("mr")).sort()).toEqual(["body","tag","title"]);
  });
  it("uses single recipient, approved template identifiers and no credentials",()=>{
    const base={recipient:"15550100123",sender:"15550100124",template:"fixture",language:"mr" as const,reference:"synthetic-1"};
    const sms=msg91Request({...base,channel:"sms"});
    expect(sms.path).toContain("/flow");
    expect(sms.body).not.toHaveProperty("authkey");
    const wa=msg91Request({...base,channel:"whatsapp"});
    expect(wa.path).toContain("/whatsapp/");
    expect(JSON.stringify(wa.body)).toContain('"code":"mr"');
    expect(()=>msg91Request({...base,channel:"sms",recipient:"invalid"})).toThrow();
  });
});
