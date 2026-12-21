/// `permessage-deflate` both ways under `ws`'s rules; Tachyon emits valid DEFLATE for every window.

import type { NormalizedPerMessageDeflate } from "../../types/options";
import { isNumberValue } from "../scalars";
import { declines } from "./decline";
import { formatExtension } from "./format";
import type { ParsedExtension } from "./grammar";
import { NO_CONTEXT_TAKEOVER, PERMESSAGE_DEFLATE } from "./negotiated";
import { normalizeParameters, WINDOW_BITS, type Normalized } from "./params";

export type AcceptedDeflate = {
  readonly name: string;
  /// In the order `ws` writes them, which is what a `ws` peer's tests compare against.
  readonly parameters: DeflateParameters;
  readonly header: string;
  /// Window bits this side uses to compress (`deflate`) and decompress (`inflate`).
  readonly deflateWindowBits: number;
  readonly inflateWindowBits: number;
};

export type DeflateParameters = {
  server_no_context_takeover?: string;
  client_no_context_takeover?: string;
  server_max_window_bits?: string;
  client_max_window_bits?: string;
};

/// `null` is not an error: RFC 7692 lets either end ignore an extension; only an
/// offer that was made and turned out unusable is a 400.
export function acceptAsServer(
  offers: readonly ParsedExtension[],
  options: NormalizedPerMessageDeflate | false,
): { readonly accepted: AcceptedDeflate } | { readonly refusal: string } | null {
  if (options === false) return null;

  if (offers.length === 0) return null;

  for (const offer of offers) {
    const normalized = normalizeParameters(offer.parameters, true);

    if (normalized === null) {
      return { refusal: "Invalid or unacceptable Sec-WebSocket-Extensions header" };
    }

    if (!declines(options, normalized)) return { accepted: answerAsServer(options, normalized) };
  }

  return { refusal: "Invalid or unacceptable Sec-WebSocket-Extensions header" };
}

/// `null` means the extension was not negotiated, not a failure; a string is the
/// refusal, and the caller aborts the handshake with it, as `ws` does.
export function acceptAsClient(
  response: ParsedExtension,
  options: NormalizedPerMessageDeflate | false,
): { readonly accepted: AcceptedDeflate } | { readonly refusal: string } | null {
  if (options === false) return null;
  const normalized = normalizeParameters(response.parameters, false);

  if (normalized === null) return { refusal: "Invalid Sec-WebSocket-Extensions header" };

  // The inflater is one-shot: a server reusing its window makes the second message undecodable.
  if (normalized.server_no_context_takeover !== true) {
    return { refusal: 'Missing parameter "server_no_context_takeover"' };
  }

  if (normalized.client_no_context_takeover && options.clientNoContextTakeover === false) {
    return { refusal: 'Unexpected parameter "client_no_context_takeover"' };
  }

  const asked = normalized.client_max_window_bits;

  // RFC 7692 section 7.1.2.1 forbids a valueless client_max_window_bits in a response.
  if (asked === true) return { refusal: 'Value must be specified for "client_max_window_bits"' };
  const wanted = options.clientMaxWindowBits;

  if (asked !== undefined) {
    if (wanted === false) {
      return { refusal: 'Unexpected or invalid parameter "client_max_window_bits"' };
    }

    if (isNumberValue(wanted) && asked > wanted) {
      return { refusal: 'Unexpected or invalid parameter "client_max_window_bits"' };
    }
  }

  return { accepted: answerAsClient(options, normalized) };
}

function answerAsServer(options: NormalizedPerMessageDeflate, offer: Normalized): AcceptedDeflate {
  const serverWindow = isNumberValue(options.serverMaxWindowBits)
    ? options.serverMaxWindowBits
    : offer.server_max_window_bits;

  const clientConfigured = options.clientMaxWindowBits;

  const clientWindow = isNumberValue(clientConfigured)
    ? clientConfigured
    : clientConfigured !== false && isNumberValue(offer.client_max_window_bits)
      ? offer.client_max_window_bits
      : undefined;

  const parameters: DeflateParameters = { ...NO_CONTEXT_TAKEOVER };

  if (serverWindow !== undefined) parameters.server_max_window_bits = String(serverWindow);

  if (clientWindow !== undefined) parameters.client_max_window_bits = String(clientWindow);

  return accepted(parameters, serverWindow ?? WINDOW_BITS, clientWindow ?? WINDOW_BITS);
}

function answerAsClient(
  options: NormalizedPerMessageDeflate,
  response: Normalized,
): AcceptedDeflate {
  const asked = response.client_max_window_bits;

  const clientWindow = isNumberValue(asked)
    ? asked
    : isNumberValue(options.clientMaxWindowBits)
      ? options.clientMaxWindowBits
      : WINDOW_BITS;

  const serverWindow = response.server_max_window_bits ?? WINDOW_BITS;
  const parameters: DeflateParameters = { ...NO_CONTEXT_TAKEOVER };

  if (response.server_max_window_bits !== undefined) {
    parameters.server_max_window_bits = String(response.server_max_window_bits);
  }

  if (asked !== undefined || isNumberValue(options.clientMaxWindowBits)) {
    parameters.client_max_window_bits = String(clientWindow);
  }

  return accepted(parameters, clientWindow, serverWindow);
}

function accepted(
  parameters: DeflateParameters,
  deflateWindowBits: number,
  inflateWindowBits: number,
): AcceptedDeflate {
  return {
    name: PERMESSAGE_DEFLATE,
    parameters,
    header: formatExtension(PERMESSAGE_DEFLATE, parameters),
    deflateWindowBits,
    inflateWindowBits,
  };
}
