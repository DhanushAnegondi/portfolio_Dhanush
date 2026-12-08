import Anthropic from "@anthropic-ai/sdk";
import { CLIENT_OPTIONS } from "./config.js";

export class MissingKeyError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not set");
    this.name = "MissingKeyError";
  }
}

let factoryOverride = null;

// Tests inject a fake client here. Pass null to restore the real SDK.
export function setClientFactory(fn) {
  factoryOverride = fn;
}

const realFactory = (opts) => new Anthropic(opts);

// The key is read from the server environment only and handed straight to the SDK.
export function createClient(env = process.env) {
  const apiKey = (env.ANTHROPIC_API_KEY ?? "").trim();
  if (!apiKey) throw new MissingKeyError();
  return (factoryOverride ?? realFactory)({ apiKey, ...CLIENT_OPTIONS });
}
