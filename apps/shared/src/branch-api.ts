import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { isId } from "@ocaise/auth";
import {
  allowAuthAttempt,
  authKeyConfiguration,
  createTotp,
  decryptTotp,
  encryptTotp,
  hashPin,
  hashToken,
  issueOpaqueToken,
  readAuthRequest,
  readSessionToken,
  verifyTotp,
} from "@ocaise/auth/server";
import { getServerClient } from "@ocaise/database";
import { loadPortalSession } from "./portal-auth";
import { validDraft } from "./branch-fields";

type Portal = "hospital" | "admin";
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
const denied = () => reply({ error: "Unavailable" }, 403);

export function localBranches() {
  return (
    process.env.NODE_ENV === "development" &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    )
  );
}

// Recovery uses the durable, approved account id. Never adopt an unmarked principal.
async function reservedPrincipal(account: string) {
  const db = getServerClient();
  const lookup = async () => {
    const result = await db.rpc("lookup_reserved_principal", {
      p_account_id: account,
      p_portal: "hospital",
    });
    if (result.error) throw new Error("Principal lookup unavailable");
    return result.data;
  };
  const prior = await lookup();
  if (isId(prior)) return prior;
  await db.auth.admin.createUser({
    email: "hospital-" + account + "@staff.ocais.invalid",
    password: randomBytes(32).toString("base64url"),
    email_confirm: true,
    app_metadata: { ocais_reserved: "v1" },
  });
  return lookup();
}

async function enroll(input: Record<string, unknown>, session: string | null) {
  const db = getServerClient();
  const { branch, request, action } = input;
  const { keyId, totpKeys, rateKey } = authKeyConfiguration(process.env);
  if (
    !isId(branch) ||
    !isId(request) ||
    !(await allowAuthAttempt(
      db,
      rateKey,
      "branchEnrollment",
      branch,
      "127.0.0.1",
    ))
  )
    return denied();
  const call = async (operation: string, fields: object) => {
    const { data, error } = await db.rpc("branch_enroll", {
      p_input: { branch, request, action: operation, ...fields },
    });
    return error ? null : data;
  };
  if (action === "prepare" || action === "reuse") {
    const invitation = hashToken(input.invitation);
    if (!invitation) return denied();
    if (action === "reuse") {
      const result = session && (await call("reuse", { invitation, session }));
      return result ? reply(result) : denied();
    }
    const factor = randomUUID();
    const { secret, uri } = createTotp("Hospital administrator");
    const enrollment = issueOpaqueToken();
    const prepared = await call("prepare", {
      invitation,
      pin: await hashPin(input.pin),
      factor,
      enrollment: enrollment.hash,
      envelope: encryptTotp(secret, factor, keyId, totpKeys[keyId]),
    });
    return prepared
      ? reply({
          enrollment: enrollment.value,
          secret: new URL(uri).searchParams.get("secret"),
        })
      : denied();
  }
  const enrollment = hashToken(input.enrollment);
  if (!enrollment || typeof input.code !== "string") return denied();
  const prior = await call("recover", { enrollment });
  if (prior) return reply(prior);
  const challenge = await call("challenge", { enrollment });
  if (!challenge || !isId(challenge.account)) return denied();
  const secret = decryptTotp(challenge.envelope, challenge.factor, totpKeys);
  if (!secret) return denied();
  let result;
  const valid = await verifyTotp(
    secret,
    challenge.factor,
    input.code,
    async (factor, step) => {
      const principal = await reservedPrincipal(challenge.account);
      if (!isId(principal)) return false;
      result = await call("finish", { enrollment, principal, step, factor });
      return !!result;
    },
  );
  return valid ? reply(result) : denied();
}

export async function branchRequest(request: Request, portal: Portal) {
  const origin =
    process.env[
      portal === "admin" ? "OCAIS_ADMIN_ORIGIN" : "OCAIS_HOSPITAL_ORIGIN"
    ];
  if (
    !localBranches() ||
    !origin ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)
  )
    return denied();
  try {
    const input = await readAuthRequest(request, origin, 1500000);
    if (!input || typeof input.action !== "string" || !isId(input.request))
      return denied();
    const { action } = input;
    const cookie = request.headers.get("cookie") ?? "";
    const actor = hashToken(readSessionToken(cookie, portal, "local-http"));
    if (portal === "hospital" && ["prepare", "finish"].includes(action))
      return await enroll(input, null);
    const current = actor && (await loadPortalSession(portal, cookie));
    if (!current || current === "refreshing") return denied();
    if (portal === "hospital") {
      if (action === "reuse") return await enroll(input, actor);
      const identity = current.session.identity;
      if (
        identity.role !== "admin" ||
        !("hospitalId" in identity) ||
        input.branch !== identity.hospitalId ||
        !["setup", "status"].includes(action)
      )
        return denied();
    } else if (
      current.session.identity.role !== "superadmin" ||
      ["setup", "status"].includes(action)
    )
      return denied();
    if (action === "save" && !validDraft(input.profile))
      return reply({ error: "Invalid registration" }, 422);
    const mailbox = process.env.OCAIS_BRANCH_TEST_MAILBOX;
    const invite = action === "invite" ? issueOpaqueToken() : null;
    if (invite && (!mailbox || !isAbsolute(mailbox))) return denied();
    const { data, error } = await getServerClient().rpc("branch_command", {
      p_actor: actor,
      p_input: { ...input, invitation: invite?.hash },
    });
    if (error || !data)
      return reply(
        { error: "Check authorization, revision and prerequisites" },
        409,
      );
    if (invite && mailbox) {
      // The isolated test courier alone receives this token. A failed handoff requires rotation.
      await writeFile(
        join(mailbox, input.request),
        JSON.stringify({ branch: input.branch, invitation: invite.value }),
        { flag: "wx", mode: 0o600 },
      );
    }
    return reply(data);
  } catch {
    return denied();
  }
}
