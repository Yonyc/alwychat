// Matrix addresses as people type or paste them: "#group:server", "!id:server", "@someone:server",
// or a matrix.to link to one of those. Accepts what the core's `parse_address` accepts.

export interface Address {
  kind: "person" | "chat";
  /** "@name:server", "#name:server" or "!id:server". */
  id: string;
}

export function parseAddress(text: string): Address | null {
  const rest = text.trim().replace(/^(https?:\/\/)?matrix\.to\/#\//, "");
  let id = rest.split("?")[0].split("/")[0];
  try {
    id = decodeURIComponent(id);
  } catch {
    // A lone "%": taken as typed.
  }
  // The part after ":" may still be on its way (typed letter by letter).
  if (!/^[#!@][^\s:]*:[^\s]+$/.test(id)) return null;
  return { kind: id[0] === "@" ? "person" : "chat", id };
}
