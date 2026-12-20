import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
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

const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
const denied = () => reply({ error: "Unavailable" }, 403);
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

function localSurface(portal: "hospital" | "admin") {
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const origin =
    process.env[
      portal === "hospital" ? "OCAIS_HOSPITAL_ORIGIN" : "OCAIS_ADMIN_ORIGIN"
    ] ?? "";
  return (
    process.env.NODE_ENV === "development" &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(api) &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)
  );
}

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

async function enroll(input: Record<string, unknown>) {
  const db = getServerClient();
  const { request, action } = input;
  const { keyId, totpKeys, rateKey } = authKeyConfiguration(process.env);
  if (
    !isId(request) ||
    !(await allowAuthAttempt(
      db,
      rateKey,
      "staffEnrollment",
      String(request),
      "127.0.0.1",
    ))
  )
    return denied();
  const call = async (operation: string, fields: object) => {
    const { data, error } = await db.rpc("staff_enroll", {
      p_input: { request, action: operation, ...fields },
    });
    return error ? null : data;
  };
  if (action === "enrollment_prepare") {
    const invitation = hashToken(input.invitation);
    if (!invitation) return denied();
    const factor = randomUUID();
    const { secret, uri } = createTotp("OCAIS hospital staff");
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
  if (!enrollment) return denied();
  if (action === "enrollment_recover")
    return reply(await call("recover", { enrollment }));
  if (action !== "enrollment_finish" || typeof input.code !== "string")
    return denied();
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
      result = await call("finish", {
        enrollment,
        principal,
        step,
        factor,
        profile: input.profile ?? {},
      });
      return !!result;
    },
  );
  return valid ? reply(result) : denied();
}

export async function staffRequest(
  request: Request,
  portal: "hospital" | "admin" = "hospital",
) {
  if (!localSurface(portal)) return denied();
  try {
    const origin = process.env[
      portal === "hospital" ? "OCAIS_HOSPITAL_ORIGIN" : "OCAIS_ADMIN_ORIGIN"
    ]!;
    const input = await readAuthRequest(request, origin, 500000);
    if (!input || typeof input.action !== "string" || !isId(input.request))
      return denied();
    if (input.action.startsWith("enrollment_"))
      return portal === "hospital" ? await enroll(input) : denied();

    const cookie = request.headers.get("cookie") ?? "";
    const actor = hashToken(readSessionToken(cookie, portal, "local-http"));
    const current = actor && (await loadPortalSession(portal, cookie));
    if (!actor || !current || current === "refreshing") return denied();

    const contract = String(input.contract ?? "staff");
    if (!["staff", "schedule", "attendance", "availability"].includes(contract))
      return denied();
    if (input.action.startsWith("protected_") && (portal !== "admin" || contract !== "staff"))
      return denied();
    const command = { ...input };
    if (typeof command.evidence === "string")
      command.evidence = digest(command.evidence);
    if (typeof command.verificationEvidence === "string")
      command.verificationEvidence = digest(command.verificationEvidence);
    const db = getServerClient();

    if (contract === "availability") {
      const { data, error } = await db.rpc("phase7c_availability", {
        p_actor: actor,
        p_input: command,
      });
      return error || !data ? denied() : reply(data);
    }

    let invitation: ReturnType<typeof issueOpaqueToken> | null = null;
    if (contract === "staff" && command.action === "staff_invite") {
      invitation = issueOpaqueToken();
      command.invitation = invitation.hash;
    }
    const rpc =
      contract === "schedule"
        ? "phase7c_schedule_command"
        : contract === "attendance"
          ? "phase7c_attendance_command"
          : "phase7c_command";
    const { data, error } = await db.rpc(rpc, {
      p_actor: actor,
      p_input: command,
    });
    if (error || !data) return denied();

    if (invitation && data.invitationDigest === invitation.hash) {
      const mailbox = process.env.OCAIS_BRANCH_TEST_MAILBOX;
      if (!mailbox || !isAbsolute(mailbox)) return denied();
      try {
        await writeFile(
          join(mailbox, "staff-" + input.request),
          JSON.stringify({ invitation: invitation.value }),
          { flag: "wx", mode: 0o600 },
        );
      } catch (failure) {
        if ((failure as NodeJS.ErrnoException).code !== "EEXIST") throw failure;
      }
    }
    return reply(data);
  } catch {
    return denied();
  }
}
