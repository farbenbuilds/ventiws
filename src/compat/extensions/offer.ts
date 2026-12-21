/// What a client asks for, which is this codec's own constraint rather than a preference.

import type { NormalizedPerMessageDeflate } from "../../types/options";
import { isNumberValue } from "../scalars";
import type { DeflateParameters } from "./deflate";
import { formatExtension } from "./format";
import { PERMESSAGE_DEFLATE, NO_CONTEXT_TAKEOVER } from "./negotiated";

/// Both directions decline context takeover, so a message compressed on either
/// route is a message the other can read. A configured window is named only when
/// the caller asked for one; the default is the 15-bit DEFLATE window.
export function offer(options: NormalizedPerMessageDeflate | false): string | undefined {
  if (options === false) return undefined;

  const parameters: DeflateParameters = { ...NO_CONTEXT_TAKEOVER };

  if (isNumberValue(options.serverMaxWindowBits)) {
    parameters.server_max_window_bits = String(options.serverMaxWindowBits);
  }

  if (isNumberValue(options.clientMaxWindowBits)) {
    parameters.client_max_window_bits = String(options.clientMaxWindowBits);
  }

  return formatExtension(PERMESSAGE_DEFLATE, parameters);
}
