const fs = require("fs");
const path = require("path");

function loadEnvFile() {
  const file = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}

loadEnvFile();

function provider() {
  if (process.env.LLM_API_KEY && process.env.LLM_BASE_URL) {
    return {
      name: process.env.LLM_PROVIDER || "Custom LLM",
      key: process.env.LLM_API_KEY,
      baseUrl: process.env.LLM_BASE_URL.replace(/\/$/, ""),
      model: process.env.LLM_MODEL || "gpt-4o-mini"
    };
  }
  if (process.env.GROQ_API_KEY) {
    return {
      name: "Groq",
      key: process.env.GROQ_API_KEY,
      baseUrl: "https://api.groq.com/openai/v1",
      model: process.env.LLM_MODEL || "openai/gpt-oss-120b"
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      name: "OpenAI",
      key: process.env.OPENAI_API_KEY,
      baseUrl: "https://api.openai.com/v1",
      model: process.env.LLM_MODEL || "gpt-4o-mini"
    };
  }
  if (process.env.OPENROUTER_API_KEY) {
    return {
      name: "OpenRouter",
      key: process.env.OPENROUTER_API_KEY,
      baseUrl: "https://openrouter.ai/api/v1",
      model: process.env.LLM_MODEL || "openai/gpt-4o-mini"
    };
  }
  if (process.env.GEMINI_API_KEY) {
    return {
      name: "Gemini",
      key: process.env.GEMINI_API_KEY,
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      model: process.env.LLM_MODEL || "gemini-2.0-flash"
    };
  }
  return null;
}

// Visitors can bring their own key. It arrives on each request in headers,
// is used only for that request, and is never stored or logged on the server.
const USER_PROVIDERS = {
  groq: { name: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b" },
  gemini: { name: "Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash" },
  openai: { name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  openrouter: { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-4o-mini" }
};

function userProviderFrom(req) {
  const id = String(req.get("x-llm-provider") || "").trim().toLowerCase();
  const key = String(req.get("x-llm-key") || "").trim();
  if (!key || !USER_PROVIDERS[id]) return null;
  if (key.length > 400 || /\s/.test(key)) return null;
  const model = String(req.get("x-llm-model") || "").trim();
  const base = USER_PROVIDERS[id];
  return {
    name: base.name,
    key,
    baseUrl: base.baseUrl,
    model: /^[A-Za-z0-9._:\/-]{1,100}$/.test(model) ? model : base.model,
    own: true
  };
}

function status(userProvider) {
  const current = provider();
  if (!current && !userProvider) {
    return {
      configured: false,
      provider: null,
      model: null,
      needsKey: true,
      message: "The site's AI key is not set up. Add your own free API key below to read this company."
    };
  }
  const active = current || userProvider;
  return { configured: true, provider: active.name, model: active.model, message: null };
}

function parseJson(text) {
  const trimmed = String(text || "").trim();
  try {
    return JSON.parse(trimmed);
  } catch (_err) {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("The LLM did not return JSON.");
  }
}

function scrub(text, key) {
  let out = String(text || "");
  if (key) out = out.split(key).join("[key]");
  return out.replace(/(sk|gsk|AIza|sk-or)[-_A-Za-z0-9]{12,}/g, "[key]");
}

async function callProvider(current, messages, { retry }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(`${current.baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${current.key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: current.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 429 && retry) {
      const detail = payload.error?.message || "";
      const waitMatch = detail.match(/try again in ([0-9.]+)s/i);
      const waitMs = Math.min(30000, Math.ceil((waitMatch ? Number(waitMatch[1]) : 20) * 1000) + 500);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      return callProvider(current, messages, { retry: false });
    }
    if (!response.ok) {
      const raw = Array.isArray(payload) ? payload[0]?.error?.message : payload.error?.message;
      const error = new Error(scrub(raw || `${current.name} returned ${response.status}`, current.key));
      error.status = response.status;
      throw error;
    }
    const text = payload.choices?.[0]?.message?.content;
    return {
      provider: current.name,
      model: current.model,
      source: current.own ? "visitor" : "site",
      data: parseJson(text)
    };
  } catch (err) {
    if (err.name === "AbortError") throw new Error(`${current.name} took too long to answer.`);
    err.message = scrub(err.message, current.key);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Order: the site owner's key first. If it is missing or fails (rate limit,
// quota, outage), fall back to the visitor's own key when one was sent.
async function complete(messages, userProvider) {
  const site = provider();
  if (!site && !userProvider) {
    const error = new Error(status().message);
    error.code = "LLM_KEY_MISSING";
    error.needsKey = true;
    throw error;
  }

  let siteError = null;
  if (site) {
    try {
      // Skip the slow 429 wait when a visitor key is ready to take over.
      return await callProvider(site, messages, { retry: !userProvider });
    } catch (err) {
      siteError = err;
      if (!userProvider) {
        const error = new Error(`The site's AI key is busy or out of quota (${err.message}). Add your own free API key to keep going.`);
        error.code = "SITE_LLM_FAILED";
        error.needsKey = true;
        throw error;
      }
    }
  }

  try {
    const result = await callProvider(userProvider, messages, { retry: false });
    if (siteError) result.fallback = true;
    return result;
  } catch (err) {
    const error = new Error(`Your ${userProvider.name} key did not work: ${err.message}`);
    error.code = "VISITOR_LLM_FAILED";
    error.needsKey = true;
    throw error;
  }
}

module.exports = { status, complete, userProviderFrom, USER_PROVIDERS };
