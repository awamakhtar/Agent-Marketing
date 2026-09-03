/**
 * Route API de l'agent marketing Africa Shopping — équivalent de chat.php,
 * mais en fonction serverless Vercel (même domaine que le frontend, donc
 * aucun problème de CORS et aucune dépendance à un hébergement externe).
 *
 * Reçoit : POST { message: "...", history: [{ role, content }] }
 * Renvoie : { reply: "..." }
 */

import { SYSTEM_PROMPT } from "../../../lib/generated-prompt";

const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const GEMINI_MODEL = "gemini-3.6-flash";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corps de requête JSON invalide." }, { status: 400 });
  }

  const userMessage = (body?.message || "").trim();
  const history = Array.isArray(body?.history) ? body.history : [];

  if (!userMessage) {
    return Response.json({ error: 'Le champ "message" est requis.' }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Clé API Gemini non configurée côté serveur (variable GEMINI_API_KEY manquante)." },
      { status: 500 }
    );
  }

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history
      .filter((turn) => turn && (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string")
      .map((turn) => ({ role: turn.role, content: turn.content })),
    { role: "user", content: userMessage },
  ];

  let geminiRes;
  try {
    geminiRes = await fetch(GEMINI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GEMINI_MODEL,
        messages,
        temperature: 0.7,
      }),
    });
  } catch (err) {
    return Response.json({ error: "Erreur réseau vers l'API Gemini : " + err.message }, { status: 502 });
  }

  const data = await geminiRes.json().catch(() => null);

  if (!geminiRes.ok) {
    return Response.json({ error: "Erreur API Gemini", details: data }, { status: geminiRes.status });
  }

  const reply = data?.choices?.[0]?.message?.content;
  if (!reply) {
    return Response.json({ error: "Réponse inattendue de l'API.", raw: data }, { status: 502 });
  }

  return Response.json({ reply });
}

export async function GET() {
  return Response.json({ error: "Méthode non autorisée. Utilise POST." }, { status: 405 });
}
