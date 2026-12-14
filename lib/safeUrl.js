import dns from "node:dns/promises";
import net from "node:net";
import { AppError } from "./errors";

const ALLOWED_PORTS = new Set(["", "80", "443"]);

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local / cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224 // multicast / reserved
    );
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === "::1" || l === "::") return true;
    if (/^f[cd]/.test(l) || /^fe[89ab]/.test(l)) return true; // ULA, link-local
    if (l.startsWith("::ffff:")) return isPrivateIp(l.slice(7)); // IPv4-mapped
    return false;
  }
  return true; // not a valid IP: refuse
}

/**
 * Parses the user's input and makes sure it points at a public http(s) host.
 * Blocks localhost, private networks and cloud-metadata addresses (SSRF).
 */
export async function assertPublicUrl(input) {
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    throw new AppError("That doesn't look like a valid URL. Include https://", 400, "input");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AppError("Only http:// and https:// links are supported.", 400, "input");
  }
  if (url.username || url.password) {
    throw new AppError("URLs with embedded credentials are not allowed.", 400, "input");
  }
  if (!ALLOWED_PORTS.has(url.port)) {
    throw new AppError("Only standard web ports (80/443) are allowed.", 400, "input");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) {
    throw new AppError("That address isn't allowed.", 400, "input");
  }

  let addresses;
  if (net.isIP(host)) {
    addresses = [{ address: host }];
  } else {
    try {
      addresses = await dns.lookup(host, { all: true });
    } catch {
      throw new AppError("Couldn't find that website. Check the URL and try again.", 422, "input");
    }
  }

  if (addresses.some((a) => isPrivateIp(a.address))) {
    throw new AppError("That address isn't allowed.", 400, "input");
  }
  return url;
}
