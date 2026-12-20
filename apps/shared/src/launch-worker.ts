// The installed script carries a static fallback. Never persist response bodies.
// Let the browser replace a waiting worker when old clients have closed.
const fallback =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>OCAIS · Offline</title><main><h1>OCAIS · Offline</h1><p>Reconnect and reload. For help, contact reception. No booking changes were made here.</p><p lang="hi">इंटरनेट से फिर जुड़ें और पेज दोबारा खोलें। मदद के लिए रिसेप्शन से संपर्क करें। यहाँ बुकिंग में कोई बदलाव नहीं हुआ।</p><p lang="mr">इंटरनेट पुन्हा जोडा आणि पान पुन्हा उघडा. मदतीसाठी स्वागत कक्षाशी संपर्क साधा. येथे नोंदणीत कोणताही बदल झाला नाही.</p><a href=""><span lang="en">Retry</span> · <span lang="hi">फिर प्रयास करें</span> · <span lang="mr">पुन्हा प्रयत्न करा</span></a></main></html>';
export function GET() {
  const script = `self.addEventListener("fetch",event=>{
const r=event.request;
if(r.mode!=="navigate"||r.method!=="GET"||r.url!==self.registration.scope)return;
event.respondWith(fetch(r,{cache:"no-store"}).catch(()=>new Response(${JSON.stringify(fallback)},{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"}})));
});
self.addEventListener("push",event=>{
  // The lock screen carries only a generic prompt, never a patient or visit identifier.
  event.waitUntil(self.registration.showNotification("OCAIS",{body:"Open OCAIS to check an update.",tag:"ocais-update"}));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil(clients.openWindow("/dashboard#notifications"));
});`;
  return new Response(script, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
