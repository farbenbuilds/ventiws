/// Whether an offer is one this server cannot answer. The window rules are `ws`'s at
/// `permessage-deflate.js`; `offer-window.ts` owns the server-window check.

import type { NormalizedPerMessageDeflate } from "../../types/options";
import type { Normalized } from "./params";
import { serverWindowUsable } from "./offer-window";

export function declines(options: NormalizedPerMessageDeflate, offer: Normalized): boolean {
  if (options.serverNoContextTakeover === false && offer.server_no_context_takeover) return true;

  // The configured window must not exceed the offered one, and `false` refuses any
  // offer that names a server window.
  if (!serverWindowUsable(options, offer)) return true;

  // RFC 7692 section 7.1.2.1 requires a value here, and this side cannot give more than asked.
  const clientWindow = options.clientMaxWindowBits;

  if (clientWindow === false || clientWindow === undefined) return false;

  if (offer.client_max_window_bits === undefined) return true;
  const asked = offer.client_max_window_bits;

  if (asked === true) return false;

  return clientWindow > asked;
}
