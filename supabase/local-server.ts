// A small stand-in for a Supabase project, for tests only. It answers the few requests the
// website makes and runs them through schema.sql, so the real privacy rules apply.
// Start it with: npm run fake-supabase
import { createServer, type IncomingMessage } from "node:http";
import { localDatabase, personId } from "./local-database.ts";

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
const name = (s: string) => {
  if (!/^[a-z_]+$/.test(s)) throw Object.assign(new Error(`bad name ${s}`), { code: "42703" });
  return `"${s}"`;
};
const columns = (s: string | null) => (!s || s === "*" ? "*" : s.split(",").map((c) => name(c.trim())).join(", "));

export function session(user: string) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: user, exp, role: "authenticated" })}.c2lnbmF0dXJl`,
    refresh_token: user, token_type: "bearer", expires_in: 3600, expires_at: exp,
    user: { id: user, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-26T00:00:00Z" },
  };
}

export async function localServer(port = 0) {
  const { db, as } = await localDatabase();
  const files = new Map<string, Buffer>();

  async function read(req: IncomingMessage) {
    const parts: Buffer[] = [];
    for await (const part of req) parts.push(part as Buffer);
    return Buffer.concat(parts);
  }

  async function answer(req: IncomingMessage, url: URL): Promise<{ status?: number; body?: unknown; type?: string; to?: string }> {
    const raw = await read(req);
    const type = req.headers["content-type"] ?? "";
    const body = type.includes("json") && raw.length ? JSON.parse(raw.toString()) : null;
    const token = /^Bearer (.+\..+\..+)$/.exec(req.headers.authorization ?? "")?.[1];
    const user: string | null = token ? JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub : null;
    const path = url.pathname;

    if (path === "/auth/v1/settings") return { body: { external: { google: true } } };
    if (path === "/auth/v1/authorize") {
      const back = url.searchParams.get("redirect_to")!;
      const links = [1, 2, 3, 4, 5].map((n) => `<p><a href="${back}?code=${personId(n)}">Person ${n}</a></p>`).join("");
      return { type: "text/html", body: `<h1>Pretend Google page</h1>${links}<p><a href="${back}?error=access_denied">Cancel</a></p>` };
    }
    if (path === "/auth/v1/token") return { body: session(body.auth_code ?? body.refresh_token) };
    if (path === "/auth/v1/user") return { body: session(user!).user };
    if (path === "/auth/v1/logout") return { status: 204 };

    const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(path)?.[1];
    if (rpc) {
      const args = Object.keys(body ?? {});
      const [row] = await as(user, `select ${name(rpc)}(${args.map((a, i) => `${name(a)} => $${i + 1}`)}) as out`, args.map((a) => body[a]));
      return { body: row.out || null };
    }

    const table = /^\/rest\/v1\/(\w+)$/.exec(path)?.[1];
    if (table) {
      const params: unknown[] = [];
      const where: string[] = [];
      let tail = "";
      for (const [key, value] of url.searchParams) {
        if (["select", "columns"].includes(key)) continue;
        if (key === "limit") tail += ` limit ${Number(value)}`;
        else if (key === "order") tail = ` order by ${name(value.split(".")[0])} ${value.includes(".desc") ? "desc" : "asc"}${tail}`;
        else if (value.startsWith("eq.")) where.push(`${name(key)} = $${params.push(value.slice(3))}`);
        else throw new Error(`The local server doesn't know ${key}=${value}`);
      }
      const filter = where.length ? ` where ${where.join(" and ")}` : "";
      const wanted = req.headers.prefer?.includes("return=representation");
      const pick = columns(url.searchParams.get("select"));
      let sql = `select ${pick} from public.${name(table)}${filter}${tail}`;
      if (req.method === "POST" || req.method === "PATCH") {
        const cols = Object.keys(body).map(name).join(", ");
        const json = `json_populate_record(null::public.${name(table)}, $${params.push(JSON.stringify(body))})`;
        sql = req.method === "POST"
          ? `insert into public.${name(table)} (${cols}) select ${cols} from ${json}`
          : `update public.${name(table)} set (${cols}) = (select ${cols} from ${json})${filter}`;
      }
      if (req.method === "DELETE") sql = `delete from public.${name(table)}${filter}`;
      if (req.method !== "GET" && !wanted) {
        await as(user, sql, params);
        return { status: req.method === "POST" ? 201 : 204 };
      }
      const query = req.method === "GET" ? `(${sql})` : "changed";
      const start = req.method === "GET" ? "" : `with changed as (${sql} returning ${pick}) `;
      const rows = (await as(user, `${start}select coalesce(json_agg(t), '[]') as out from ${query} t`, params))[0].out as unknown[];
      if (!req.headers.accept?.includes("pgrst.object")) return { body: rows };
      return rows.length === 1 ? { body: rows[0] } : { status: 406, body: { code: "PGRST116", message: "not one row" } };
    }

    const bucket = "room-photos";
    const seen = async () => (await as(user, "select name from storage.objects where bucket_id = $1", [bucket])).map((r) => r.name as string);
    if (path === `/storage/v1/object/sign/${bucket}`) {
      const mine = await seen();
      return { body: body.paths.map((p: string) => (mine.includes(p) ? { path: p, error: null, signedURL: `/object/sign/${bucket}/${p}?token=x` } : { path: p, error: "not found", signedURL: null })) };
    }
    if (path === `/storage/v1/object/list/${bucket}`)
      return { body: (await seen()).filter((n) => n.startsWith(`${body.prefix}/`)).map((n) => ({ name: n.split("/")[1] })) };
    const file = decodeURIComponent(path).split(`/${bucket}/`)[1];
    if (file && req.method === "GET") return files.has(file) ? { type: "image/jpeg", body: files.get(file) } : { status: 404, body: {} };
    if (file && req.method === "POST") {
      const form = await new Response(new Uint8Array(raw), { headers: { "content-type": type } }).formData();
      const blob = [...form.values()].find((v) => typeof v !== "string") as File;
      await as(user, "insert into storage.objects values ($1, $2)", [bucket, file]);
      files.set(file, Buffer.from(await blob.arrayBuffer()));
      return { body: { Id: file, Key: `${bucket}/${file}` } };
    }
    if (path === `/storage/v1/object/${bucket}` && req.method === "DELETE") {
      const gone = await as(user, "delete from storage.objects where bucket_id = $1 and name = any ($2) returning name", [bucket, body.prefixes]);
      gone.forEach((g) => files.delete(g.name as string));
      return { body: gone };
    }
    return { status: 404, body: { message: `The local server doesn't know ${req.method} ${path}` } };
  }

  const server = createServer(async (req, res) => {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-methods", "*");
    res.setHeader("access-control-allow-headers", req.headers["access-control-request-headers"] ?? "*");
    if (req.method === "OPTIONS") return res.end();
    try {
      const { status = 200, body, type = "application/json" } = await answer(req, new URL(req.url!, "http://localhost"));
      res.writeHead(status, { "content-type": type });
      res.end(body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : (body as string | Buffer));
    } catch (e) {
      const { code, message } = e as { code?: string; message: string };
      res.writeHead(code === "42501" ? 403 : code === "23505" ? 409 : 400, { "content-type": "application/json" });
      res.end(JSON.stringify({ code: code ?? "", message, statusCode: "400", error: message }));
    }
  });
  await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  const address = server.address();
  return { db, as, files, server, url: `http://localhost:${typeof address === "object" && address ? address.port : port}` };
}

if (process.argv[2] === "start") console.log("Pretend Supabase:", (await localServer(54399)).url);
