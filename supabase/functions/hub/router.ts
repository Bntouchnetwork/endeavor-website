import { Ctx } from "./auth.ts";
// deno-lint-ignore no-explicit-any
export type R = Record<string, any>;
export interface Call { ctx: Ctx; q: Record<string, string>; body: R; params: string[]; req: Request; ip: string }
export type Handler = (c: Call) => Promise<unknown>;
export type Route = [string, RegExp, Handler];
export const route = (method: string, pattern: string, h: Handler): Route =>
  [method, new RegExp("^" + pattern.replace(/:\w+/g, "([^/]+)") + "$"), h];
export class Raw { constructor(public body: string | Uint8Array, public type: string, public filename?: string) {} }
