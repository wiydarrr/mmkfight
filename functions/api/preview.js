// Seule la clé publique sert à valider la preuve envoyée par le navigateur.
const publicKey = {"kty":"EC","x":"vEOtlX-6nF3ZtidpWGQgI1xgzVEs50k3M9QpmPBZxEE","y":"Q5p3-ku9IfeLUt9KmrQHhN6JiUQEDKQ1J6JZmqoq_xo","crv":"P-256"};
const player = "https://customer-avrw63lkhh2z8xs4.cloudflarestream.com/766fb39d90f712c9f6444ce94d169e2e/iframe";
const origin = "https://mmkfight.pages.dev";

export async function onRequest({request}) {
  const reply = (data, status=200) => Response.json(data, {
    status, headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}
  });
  const denied = () => reply({error:"forbidden"},403);
  const site = request.headers.get("Sec-Fetch-Site");
  if (new URL(request.url).origin !== origin || (site && site !== "same-origin")) return denied();
  // Le serveur donne l'heure de référence, même si l'horloge du téléphone est décalée.
  if (request.method === "GET") return reply({challenge:Date.now()+"."+crypto.randomUUID()});
  if (request.method !== "POST") return reply({error:"method"},405);
  const challenge = request.headers.get("X-MMK-Challenge") || "";
  const proof = request.headers.get("X-MMK-Proof") || "";
  if (!/^\d{13}\.[a-f0-9-]{36}$/.test(challenge) || proof.length !== 88) return denied();
  const age = Date.now()-Number(challenge.slice(0,13));
  if (age < -2000 || age > 30000) return denied();
  try {
    const key = await crypto.subtle.importKey("jwk",publicKey,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    const signed = new TextEncoder().encode("mmkfight:preview:1:"+origin+":"+challenge);
    const ok = await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,
      Uint8Array.from(atob(proof),c=>c.charCodeAt(0)),signed);
    if (!ok) return denied();
  } catch { return denied(); }
  return reply({player});
}
