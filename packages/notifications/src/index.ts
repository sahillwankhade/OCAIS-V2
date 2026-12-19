/** Provider-independent request contracts. Network transport requires separately approved configuration. */
export type NotificationChannel = "in_app" | "push" | "whatsapp" | "sms";
export type DeliveryOutcome = "accepted" | "delivered" | "transient" | "permanent" | "unknown";
export type Language = "en" | "hi" | "mr";

export function msg91Request(input:{channel:"whatsapp"|"sms";recipient:string;sender:string;template:string;language:Language;reference:string}) {
  if (!/^\d{10,15}$/u.test(input.recipient) || !/^[A-Za-z0-9_-]{1,128}$/u.test(input.template)
    || !/^[A-Za-z0-9_-]{1,128}$/u.test(input.reference)) throw new Error("Invalid delivery contract");
  if (input.channel==="sms") return {
    path:"https://control.msg91.com/api/v5/flow",
    body:{template_id:input.template,recipients:[{mobiles:input.recipient}],clientId:input.reference},
  };
  if (!/^\d{10,15}$/u.test(input.sender)) throw new Error("Invalid sender");
  return {path:"https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk",
    body:{integrated_number:input.sender,content_type:"template",payload:{type:"template",template:{
      name:input.template,language:{code:input.language,policy:"deterministic"},
      to_and_components:[{to:[input.recipient],components:{}}],
    }}}};
}

export function otpDeliveryChoice(value:unknown):"whatsapp"|"sms"|null {
  if (value===undefined || value==="whatsapp") return "whatsapp";
  return value==="sms"?"sms":null;
}

export type SyntheticDelivery = {
  attemptId: string; eventRef: string; outcome: DeliveryOutcome; costPaise: number; segments: number;
};
export function minimalPushPayload(language:Language) {
  const body={en:"Open OCAIS to check an update.",hi:"अपडेट देखने के लिए OCAIS खोलें।",mr:"सूचना पाहण्यासाठी OCAIS उघडा."}[language];
  return {title:"OCAIS",body,tag:"ocais-update"};
}
