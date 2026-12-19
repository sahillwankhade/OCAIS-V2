import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { syntheticAuthSql } from "./synthetic-platform";

async function simulate() {
  const local=JSON.parse(execFileSync("supabase",["status","-o","json"],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}));
  const url=local.API_URL;
  if (typeof url!=="string" || !/^http:\/\/127\.0\.0\.1:\d+$/u.test(url)) throw new Error("Isolated local stack required");
  const db=createClient(url,local.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const key=randomBytes(32).toString("hex");
  // The generated secret is registered only in the isolated database and never logged.
  syntheticAuthSql(url,`insert into ocais_private.booking_synthetic_keys values(extensions.digest('${key}','sha256'),now()+interval '5 minutes')`);
  try {
    for(let i=0;i<100;i++){
      const {data,error}=await db.rpc("phase7j_delivery",{p_fixture_key:key,p_input:{action:"claim"}});
      if(error) throw new Error("Claim unavailable");
      if(!data) break;
      const attempt=data as {attemptId:string};
      const body=JSON.stringify({attemptId:attempt.attemptId,eventRef:randomUUID(),outcome:"delivered",costPaise:0,segments:0});
      const signature=createHmac("sha256",key).update(body).digest("hex");
      const result=await db.rpc("phase7j_delivery",{p_fixture_key:key,p_input:{action:"callback",body,signature}});
      if(result.error || !result.data) throw new Error("Synthetic evidence unavailable");
    }
  } finally {
    syntheticAuthSql(url,`delete from ocais_private.booking_synthetic_keys where digest=extensions.digest('${key}','sha256')`);
  }
}
void simulate().catch(()=>{process.exitCode=1;});
