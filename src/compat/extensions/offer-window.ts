/// Whether an offer can be answered with this server's configured window. The
/// rule mirrors `ws` at `permessage-deflate.js`: an offered
/// `server_max_window_bits` below the configured value, or any offer when the
/// option is `false`, is declined. Tachyon supports every legal 8..15 window.

import type { NormalizedPerMessageDeflate } from "../../types/options";
import { isNumberValue } from "../scalars";
import type { Normalized } from "./params";

export function serverWindowUsable(
  options: NormalizedPerMessageDeflate,
  offer: Normalized,
): boolean {
  const asked = offer.server_max_window_bits;

  if (asked === undefined) return true;

  const wanted = options.serverMaxWindowBits;

  if (wanted === false) return false;

  if (isNumberValue(wanted) && wanted > asked) return false;

  return true;
}
