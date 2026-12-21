// RFC 7692 negotiation in both directions, as tables. A server reads offers, a
// client reads answers, and a negotiated window is echoed.

import { expect, test } from "vitest";
import { acceptAsClient, acceptAsServer } from "../../../src/compat/extensions/deflate";
import { parseExtensions, type ParsedExtension } from "../../../src/compat/extensions/grammar";
import { offer } from "../../../src/compat/extensions/offer";
import { normalizePerMessageDeflate } from "../../../src/compat/options/shared";
import type { NormalizedPerMessageDeflate } from "../../../src/types/options";

const DEFAULTS = normalizePerMessageDeflate(undefined, true);
const NEGOTIATED = "permessage-deflate; server_no_context_takeover; client_no_context_takeover";

type Options = NormalizedPerMessageDeflate | false;

type Outcome = "none" | "accepted" | "refusal";

function configurations(header: string): readonly ParsedExtension[] {
  return parseExtensions(header).get("permessage-deflate") ?? [];
}

function one(header: string): ParsedExtension {
  const found = configurations(header)[0];

  if (found === undefined) throw new Error(`no permessage-deflate in ${header}`);

  return found;
}

function serverOutcome(header: string, options: Options = DEFAULTS): Outcome {
  const outcome = acceptAsServer(configurations(header), options);

  return outcome === null ? "none" : "accepted" in outcome ? "accepted" : "refusal";
}

function serverHeader(header: string, options: Options = DEFAULTS): string | undefined {
  const outcome = acceptAsServer(configurations(header), options);

  if (outcome === null) return undefined;

  return "accepted" in outcome ? outcome.accepted.header : outcome.refusal;
}

function clientOutcome(header: string, options: Options = DEFAULTS): Outcome {
  const outcome = acceptAsClient(one(header), options);

  return outcome === null ? "none" : "accepted" in outcome ? "accepted" : "refusal";
}

const OPTION = (bits: number | undefined): Options =>
  normalizePerMessageDeflate({ serverMaxWindowBits: bits }, true);

function withWindow(bits: number): string {
  return `${NEGOTIATED}; server_max_window_bits=${bits}`;
}

test.each([
  ["the default offer", "permessage-deflate; client_max_window_bits", NEGOTIATED],
  ["a bare offer", "permessage-deflate", NEGOTIATED],
  [
    "a client window below 15",
    "permessage-deflate; client_max_window_bits=10",
    `${NEGOTIATED}; client_max_window_bits=10`,
  ],
  ["a server window of 15", "permessage-deflate; server_max_window_bits=15", withWindow(15)],
  [
    "the second configuration",
    "permessage-deflate; server_max_window_bits=10, permessage-deflate",
    withWindow(10),
  ],
])("%s is accepted", (_name, header, expected) => {
  expect(serverHeader(header)).toBe(expected);
});

test("the extension off accepts nothing", () => {
  expect(serverOutcome("permessage-deflate", false)).toBe("none");
  expect(clientOutcome("permessage-deflate", false)).toBe("none");
});

test.each([8, 9, 10, 11, 12, 13, 14])("a server window option of %i is echoed", (bits) => {
  expect(serverHeader("permessage-deflate", OPTION(bits))).toBe(withWindow(bits));
});

test("an absent server window option still negotiates", () => {
  expect(serverHeader("permessage-deflate", OPTION(undefined))).toBe(NEGOTIATED);
});

test("a server window option of 15 is echoed", () => {
  expect(serverHeader("permessage-deflate", OPTION(15))).toBe(withWindow(15));
});

test.each([9, 10, 15])("a server answer with client_max_window_bits=%i is accepted", (bits) => {
  expect(
    clientOutcome(
      `permessage-deflate; server_no_context_takeover; client_no_context_takeover; client_max_window_bits=${bits}`,
    ),
  ).toBe("accepted");
});

test.each([
  [
    "a duplicated parameter",
    "permessage-deflate; server_max_window_bits=10; server_max_window_bits=10",
  ],
  ["a window below the legal range", "permessage-deflate; client_max_window_bits=7"],
  ["a window above the legal range", "permessage-deflate; client_max_window_bits=16"],
  ["a non-numeric window", "permessage-deflate; client_max_window_bits=ten"],
  ["a valueless server window", "permessage-deflate; server_max_window_bits"],
  ["a value on a valueless parameter", "permessage-deflate; client_no_context_takeover=1"],
  ["an unknown parameter", "permessage-deflate; unknown"],
])("a server refuses %s", (_name, header) => {
  expect(serverOutcome(header)).toBe("refusal");
});

test("a client offer always names both no-context-takeover parameters", () => {
  expect(offer(DEFAULTS)).toBe(NEGOTIATED);
  expect(offer(normalizePerMessageDeflate({ serverMaxWindowBits: 10 }, true))).toBe(withWindow(10));
});
