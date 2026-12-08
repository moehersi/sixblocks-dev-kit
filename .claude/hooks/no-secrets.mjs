/**
 * no-secrets — PreToolUse (Edit | Write)
 *
 * Refuses to write a live credential into the repo.
 *
 * Placeholders are allowed. The point is to catch a real key pasted in by
 * accident, not to ban the word "key".
 *
 * It only sees what Edit and Write are about to put on disk. A key written
 * through Bash (`echo KEY > file`) never reaches it — that is a limit of the
 * hook, not something it can be tuned to catch.
 */

import { readHookInput, deny, allow } from "./_input.mjs";

// What to tell Claude, in both the key-found and the .env cases: the user
// pastes the real value, Claude never writes it.
const USE_ENV_LOCAL =
  "Do not write the real value yourself. Ask the user to paste it into .env.local (which is gitignored) themselves, read it from the environment, and write .env.example with empty values.";

/** True if this JWT's payload says role = service_role. Anon keys are public. */
const isServiceRole = (jwt) => {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
    return payload.role === "service_role";
  } catch {
    return false;
  }
};

const PATTERNS = [
  { name: "Anthropic API key", pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: "OpenAI API key", pattern: /\bsk-(?!ant-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/ },
  { name: "AWS access key ID", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "GitHub token", pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b/ },
  { name: "GitHub fine-grained token", pattern: /\bgithub_pat_[A-Za-z0-9_]{50,}/ },
  // No pk_live_ rule: Stripe publishable keys are public by design.
  { name: "Stripe live secret key", pattern: /\b[sr]k_live_[A-Za-z0-9]{20,}/ },
  { name: "Slack token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: "Google API key", pattern: /\bAIza[A-Za-z0-9_-]{35}\b/ },
  {
    name: "Supabase service role JWT",
    pattern: /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/,
    confirm: isServiceRole,
  },
  { name: "private key block", pattern: /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
];

/**
 * Obvious placeholders — these are what docs and examples should contain.
 *
 * Tested against the matched key itself, never the text around it: a real key
 * pasted next to a variable called `exampleClient` is still a real key.
 */
const PLACEHOLDER = /(replace|x{4,}|your|example|placeholder|redacted|dummy|fake|test)/i;

/** A key made of one or two repeated characters is not a key. */
const lowEntropy = (text) => new Set(text).size < 8;

const input = await readHookInput();
const parameters = input?.tool_input ?? {};

// Whatever the tool is about to put on disk.
const written = [
  parameters.content,
  parameters.new_string,
  ...(Array.isArray(parameters.edits)
    ? parameters.edits.map((edit) => edit?.new_string)
    : []),
]
  .filter((value) => typeof value === "string")
  .join("\n");

if (written.length === 0) allow();

for (const { name, pattern, confirm } of PATTERNS) {
  // Every match, not just the first: a placeholder must not hide a real key
  // further down the same write.
  for (const [key] of written.matchAll(new RegExp(pattern.source, "g"))) {
    // A masked example in documentation is fine and expected.
    if (PLACEHOLDER.test(key) || lowEntropy(key)) continue;
    if (confirm && !confirm(key)) continue;

    deny(
      "PreToolUse",
      `Blocked by the no-secrets hook: this write contains what looks like a real ${name}.\n\n${USE_ENV_LOCAL} If it is a fake value for an example, make it obviously fake — "sk-ant-api03-REPLACE-ME" rather than a realistic string.`,
    );
  }
}

// Never write a real .env file into the repo.
const file = parameters.file_path;
if (typeof file === "string" && /(^|[\\/])\.env(\.|$)/.test(file)) {
  if (!/\.env\.(example|sample|template)$/.test(file)) {
    deny(
      "PreToolUse",
      `Blocked by the no-secrets hook: writing ${file}. Environment files holding real values do not belong in the repo.\n\n${USE_ENV_LOCAL}`,
    );
  }
}

allow();
