import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "tests", ".tmp-mistermock-hardening-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

await build({
	entryPoints: { utils: join(root, "worker-utils.ts"), reset: join(root, "src/lib/auth/password-reset.ts") },
	outdir: outDir,
	outExtension: { ".js": ".mjs" },
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node22",
	tsconfig: join(root, "tsconfig.json"),
	packages: "external",
	logLevel: "silent",
});

const { httpsRedirect, withBaselineSecurityHeaders, withD1BookmarkCookie } = await import(pathToFileURL(join(outDir, "utils.mjs")).href);
const { resetMailAllowed, RESET_MAIL_COOLDOWN_MS, RESET_MAIL_DAILY_LIMIT } = await import(pathToFileURL(join(outDir, "reset.mjs")).href);

test("plain HTTP is redirected to HTTPS, keeping path and query", () => {
	const get = httpsRedirect(new Request("http://mail.example.com/login?next=%2Finbox"));
	assert.equal(get.status, 301);
	assert.equal(get.headers.get("location"), "https://mail.example.com/login?next=%2Finbox");
	const post = httpsRedirect(new Request("http://mail.example.com/api/auth/login", { method: "POST", body: "{}" }));
	assert.equal(post.status, 308, "non-GET keeps its method");
});

test("HTTPS and local development hosts are not redirected", () => {
	assert.equal(httpsRedirect(new Request("https://mail.example.com/")), null);
	for (const host of ["localhost:8787", "127.0.0.1:3000", "app.localhost"]) assert.equal(httpsRedirect(new Request(`http://${host}/`)), null);
});

test("redirect responses get the baseline security headers", () => {
	const response = withBaselineSecurityHeaders(Response.redirect("https://mail.example.com/login", 307));
	assert.equal(response.status, 307);
	assert.equal(response.headers.get("location"), "https://mail.example.com/login");
	assert.match(response.headers.get("strict-transport-security"), /max-age=31536000/);
	assert.equal(response.headers.get("x-content-type-options"), "nosniff");
	assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'self'/);
});

test("a route's own stricter policy is kept", () => {
	const strict = "default-src 'none'; sandbox";
	const response = withBaselineSecurityHeaders(new Response("x", { headers: { "Content-Security-Policy": strict } }));
	assert.equal(response.headers.get("content-security-policy"), strict);
	assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
});

test("the D1 bookmark cookie is Secure over HTTPS", () => {
	const session = { getBookmark: () => "bm" };
	const https = withD1BookmarkCookie(new Request("https://mail.example.com/", { method: "POST" }), new Response("ok"), session);
	assert.match(https.headers.get("set-cookie"), /; Secure$/);
	const local = withD1BookmarkCookie(new Request("http://localhost:8787/", { method: "POST" }), new Response("ok"), session);
	assert.doesNotMatch(local.headers.get("set-cookie"), /Secure/);
});

test("reset mail is limited per account: cooldown and daily cap", () => {
	const now = Date.UTC(2026, 10, 29, 12);
	assert.equal(resetMailAllowed([], now), true);
	assert.equal(resetMailAllowed([new Date(now - 60_000)], now), false, "inside the cooldown");
	assert.equal(resetMailAllowed([new Date(now - RESET_MAIL_COOLDOWN_MS)], now), true, "cooldown elapsed");
	const many = Array.from({ length: RESET_MAIL_DAILY_LIMIT }, (_, index) => new Date(now - (index + 1) * 3_600_000));
	assert.equal(resetMailAllowed(many, now), false, "daily cap reached");
});
