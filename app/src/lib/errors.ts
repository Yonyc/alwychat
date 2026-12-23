import { formatSize } from "$lib/format";
import { tr } from "$lib/i18n/index.svelte";

/** What `friendlyError` already answered: applied again, those texts pass through unchanged. */
const ours = new Set<string>();

/** An error for people: what went wrong in plain words and their language, without the core's
 * labels ("timeline: …"), server URLs (its HTTP errors quote the whole request) or Matrix codes.
 * Safe to apply twice. A text nobody foresaw is kept (without its label): it's the only clue. */
export function friendlyError(e: unknown): string {
  // "Error: …" and the browser's own ("NotAllowedError: …").
  const text = String(e).replace(/^Error: /, "").trim();
  if (ours.has(text)) return text;
  const answer = word(text);
  ours.add(answer);
  return answer;
}

/** The core's labels (error.rs), in front of the text that matters. */
const LABEL =
  /^(OAuth|sync|call|download|push|poll|app lock|system keychain|search|timeline|encryption|local storage|corrupted session file|invalid media URI|could not reach homeserver|couldn't open the browser|couldn't send the file): /;

function word(text: string): string {
  // Android's camera app path (GalleryPlugin).
  if (/isn't allowed to use the camera/.test(text)) return tr("AlwyChat isn't allowed to use the camera");

  // The core's own check against the server's limit (upload.rs).
  const big = /too big for your server: (.+?) \(its limit is (.+?)\)/i.exec(text);
  if (big) return tr("Too big for your server: {size}, and it accepts up to {max}.", { size: size(big[1]), max: size(big[2]) });
  if (/M_TOO_LARGE|\b413\b|too large/i.test(text)) return tr("Too big for your server.");

  return api(text) ?? known(text) ?? plain(text);
}

/** The core's "12.5 MB", in the app's language. */
const size = (text: string) => (/^[\d.]+ MB$/.test(text) ? formatSize(parseFloat(text) * 1024 ** 2) : text);

/** Matrix errors: "[403 / M_FORBIDDEN] You are not invited to this room." */
function api(text: string): string | null {
  const m = /\[(\d{3})(?: \/ (M_[A-Z_]+))?\]\s*(.*)$/s.exec(text);
  const status = m ? Number(m[1]) : Number(/(?:HTTP |status |\()(429|50\d)\b/i.exec(text)?.[1] ?? 0);
  const code = m?.[2] ?? /\bM_[A-Z_]+/.exec(text)?.[0];
  const reason = m?.[3]?.trim().replace(/\s*\(?https?:\/\/\S+\)?/g, "") ?? "";

  if (code === "M_LIMIT_EXCEEDED" || status === 429) return tr("Too many requests at once. Wait a moment and try again.");
  if (code === "M_UNKNOWN_TOKEN" || code === "M_MISSING_TOKEN") return tr("Your session has ended. Sign in again.");
  if (/is banned from|are banned from|been banned/i.test(reason)) return tr("Not possible: banned from this chat.");
  if (/already in the room|already joined/i.test(reason)) return tr("This person is already in the chat.");
  if (/not invited to this room|invite is required/i.test(reason)) return tr("You need an invitation to join this chat.");
  if (code === "M_FORBIDDEN") {
    // "user_level (0) < send_level (50)" means nothing to anyone.
    if (!reason || /_level|power|permission|not allowed/i.test(reason)) return tr("You're not allowed to do that here.");
    return tr("Not allowed: {reason}", { reason });
  }
  if (code === "M_UNRECOGNIZED") return tr("Your server doesn't support this.");
  if (code === "M_ROOM_IN_USE") return tr("This address is already taken. Choose another one.");
  if (code === "M_NOT_FOUND" && /alias/i.test(reason)) return tr("No chat has this address. Check the spelling.");
  if (status >= 500 && status < 600) return tr("Your server had a problem ({status}). Try again in a moment.", { status });
  return m && reason ? reason : null;
}

/** The core's and the system's fixed texts. */
function known(text: string): string | null {
  const slow = /the server didn't answer in time.*?(?:\(([^()]*)\))?$/i.exec(text);
  if (slow) {
    // The step is kept: someone stuck at sign-in has no log to send, only what's on screen.
    const message = tr("Your server took too long to answer. Check your connection and try again.");
    return slow[1] ? `${message} (${slow[1]})` : message;
  }
  for (const [pattern, say] of KNOWN) if (pattern.test(text)) return say();
  return null;
}

const KNOWN: [RegExp, () => string][] = [
  [/invalid_grant/, () => tr("Your session has ended. Sign in again.")],
  [/^(OAuth: )?not logged in$|no session tokens/i, () => tr("Your session has ended. Sign in again.")],
  // Signing in
  [/sign-in was not completed in time/i, () => tr("Signing in took too long. Try again.")],
  [/sign-in (was )?cancell?ed|access_denied/i, () => tr("Sign-in was cancelled.")],
  [/came back without an answer/i, () => tr("Something went wrong. Try again.")],
  [/doesn't support (browser sign-in|signing in through the browser)|doesn't let apps register/i, () => tr("AlwyChat can't sign in on this server. Try another one, or ask whoever runs it.")],
  [/belongs to another account or device/i, () => tr("You signed in with another account than expected. Try again.")],
  [/no account page/i, () => tr("Your server has no account page.")],
  [/asks for a password to reset/i, () => tr("This server can't do that from AlwyChat.")],
  [/couldn't open the browser/i, () => tr("Couldn't open your browser.")],
  [/system keychain|no keychain/i, () => tr("Your computer's password store (keychain) didn't answer. Unlock it, then try again.")],
  // Recovery key: every way the SDK says "that's not it" (secret_storage.rs), also for a key it can't even read.
  [
    /MAC check|invalid MAC|secret storage key|parity byte|base58|provided string (contained|is too small)|(isn't the|wrong|not the) (right )?recovery key/i,
    () => tr("That's not your recovery key. Check it against the one you saved: capitals matter, spaces don't."),
  ],
  [/secret key could not have been found|account has no recovery key/i, () => tr("Your account has no recovery key yet.")],
  [/backup decryption key/i, () => tr("This key doesn't open the backup of your messages. Use your newest recovery key.")],
  // Verifying
  [/no verification in progress|no reset in progress/i, () => tr("This has stopped meanwhile. Start again.")],
  [/isn't ready for emoji yet/i, () => tr("Your other device isn't ready yet. Try again in a moment.")],
  [/not a Matrix verification code/i, () => tr("That's another kind of QR code. Scan the one your other device shows.")],
  [/doesn't belong to this verification/i, () => tr("That QR code is from another attempt. Scan the one on screen now.")],
  [/no cross-signing identity/i, () => tr("This account isn't set up for confirming devices yet.")],
  // Chats
  [/this chat isn't open/i, () => tr("This chat is still opening. Try again in a moment.")],
  [/this chat isn't available/i, () => tr("This chat isn't available any more.")],
  [/this message isn't available/i, () => tr("This message isn't available any more.")],
  [/this person isn't in the chat/i, () => tr("This person isn't in the chat any more.")],
  [/not a user ID|bad user ID/i, () => tr("That's not a valid address. It looks like @name:server.")],
  [/search isn't available/i, () => tr("Search isn't available right now.")],
  [/a poll needs 2 to 20 answers/i, () => tr("A poll needs 2 to 20 answers.")],
  [/(a name is needed|needs a name)/i, () => tr("It needs a name.")],
  [/the PIN must be 4 to 12 digits/i, () => tr("The PIN must have 4 to 12 digits.")],
  // Calls
  [/no call service/i, () => tr("Your server doesn't support calls.")],
  [/call service (refused|unreachable)|unexpected call service answer/i, () => tr("The call service didn't answer. Try again in a moment.")],
  [/not in a call/i, () => tr("You're not in this call any more.")],
  [/couldn't ring/i, () => tr("Couldn't ring them. Try again.")],
  // Files
  [/empty photo|unreadable image|not an image|couldn't encode the (photo|image)/i, () => tr("This picture can't be read.")],
  [/view-once photos/i, () => tr("View-once photos and videos can't be saved or forwarded.")],
  [/bad audio type|couldn't read the recording/i, () => tr("The recording can't be read. Try again.")],
  [/could run a program/i, () => tr("This kind of file could run a program, so AlwyChat doesn't open it. Save it, and open it yourself only if you trust it.")],
  [/couldn't read the file|os error 2\b/i, () => tr("Couldn't read this file. It may have been moved or deleted.")],
  [/no space left|disk full|os error 28\b|QuotaExceeded/i, () => tr("There's no space left on this device.")],
  [/invalid media URI/i, () => tr("This file can't be opened.")],
  // Updates
  [/signature (verification|could not)|(invalid|missing) signature|minisign/i, () => tr("The update didn't pass its safety check, so it wasn't installed. Try again later.")],
  [/no update to install/i, () => tr("There's no update to install.")],
  [/valid release JSON|not found in the response|fallback platforms/i, () => tr("Couldn't find the update. Try again later.")],
  [/failed to install|authentication failed or was cancelled/i, () => tr("The update couldn't be installed. Try again.")],
  // Push
  [/doesn't offer push notifications/i, () => tr("Your server can't notify this phone while AlwyChat is closed.")],
  // Microphone, camera, clipboard (the browser's or webview's own)
  [/NotAllowedError|permission denied/i, () => tr("AlwyChat isn't allowed to do that. Check its permissions in your settings.")],
  [/NotFoundError|device not found/i, () => tr("No microphone or camera found.")],
  [/NotReadableError|could not start (audio|video) source/i, () => tr("The microphone or camera is being used by another app.")],
  // The connection, last: its words are the vaguest.
  [/certificate|\b(TLS|SSL)\b/i, () => tr("Your server's security certificate isn't accepted. Check the date and time of this device.")],
  [
    /^no connection$|error sending request|connection (refused|reset|closed|dropped)|timed? ?out|\bdns\b|network|unreachable|failed to fetch|^TypeError: Load failed|the preview took too long|AbortError/i,
    () => tr("Can't reach your server. Check your connection."),
  ],
];

function plain(text: string): string {
  const bare = text
    .replace(LABEL, "")
    .replace(LABEL, "")
    .replace(/\s*\(?https?:\/\/\S+\)?/g, "")
    .trim();
  if (!bare) return tr("Something went wrong. Try again.");
  return /^[a-z]+ /.test(bare) ? bare[0].toUpperCase() + bare.slice(1) : bare;
}

/** Why a verification stopped. The core passes on the SDK's English sentence (by cancel code). */
export function stoppedReason(reason: string): string {
  if (/cancell?ed/i.test(reason)) return tr("It was cancelled on one of the devices.");
  if (/timed? ?out/i.test(reason)) return tr("It took too long. Start again when both devices are at hand.");
  if (/different device|another device/i.test(reason)) return tr("Another of your devices answered.");
  if (/SAS did not match|emoji|key did not match|commitment|user did not match/i.test(reason)) {
    return tr("The two devices didn't show the same thing, so nothing was confirmed. If you're sure of both devices, start again.");
  }
  if (/unsupported|does not know how/i.test(reason)) return tr("The other device can't confirm it this way.");
  return tr("Something went wrong between the two devices. Start again.");
}
