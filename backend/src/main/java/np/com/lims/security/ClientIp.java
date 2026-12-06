package np.com.lims.security;

import jakarta.servlet.http.HttpServletRequest;

import java.net.InetAddress;
import java.net.UnknownHostException;

/**
 * Resolves the IP address a request really came from, for rate limiting and audit.
 *
 * <p>In production the backend sits behind one reverse proxy (Caddy in {@code docker-compose.prod.yml},
 * nginx on some installs), so {@code request.getRemoteAddr()} is always the proxy's own address
 * and every client would share one rate-limit bucket. The proxy appends the address it saw to
 * {@code X-Forwarded-For}. That header is also trivially forged by the client itself — anyone can
 * send {@code X-Forwarded-For: 1.2.3.4} and, if the leftmost value were trusted, rotate through
 * a fresh "IP" per request and never hit a limit. Two rules close that:
 * <ol>
 *   <li>The header is consulted only when the TCP peer is a loopback or private-range address,
 *       i.e. plausibly our own proxy on the Docker network. A request that reaches the container
 *       directly from the internet is attributed to its real peer address, header or not.</li>
 *   <li>Only the <em>last</em> entry is used — the one appended by the proxy immediately in front
 *       of us (the "first hop" from our point of view). Everything to its left was supplied by
 *       the client or by proxies we do not control, and is ignored.</li>
 * </ol>
 * A deployment with a chain of trusted proxies would need the trusted-hop count made configurable;
 * none exists today, so the single-proxy case is hard-coded rather than guessed at.
 */
public final class ClientIp {

    private static final String X_FORWARDED_FOR = "X-Forwarded-For";

    private ClientIp() {
    }

    public static String resolve(HttpServletRequest request) {
        String peer = request.getRemoteAddr();
        if (peer == null || peer.isBlank()) {
            peer = "unknown";
        }
        if (!isTrustedProxy(peer)) {
            return peer;
        }
        String forwarded = request.getHeader(X_FORWARDED_FOR);
        if (forwarded == null || forwarded.isBlank()) {
            return peer;
        }
        String[] hops = forwarded.split(",");
        String last = hops[hops.length - 1].trim();
        return last.isEmpty() ? peer : last;
    }

    /** Loopback, RFC 1918 / RFC 4193 private ranges and link-local — where a sidecar proxy lives. */
    static boolean isTrustedProxy(String address) {
        try {
            InetAddress addr = InetAddress.getByName(address);
            return addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress()
                    || isUniqueLocalIpv6(addr);
        } catch (UnknownHostException | IllegalArgumentException e) {
            return false;
        }
    }

    /** {@code fc00::/7} — Java's {@code isSiteLocalAddress} only covers the deprecated {@code fec0::/10}. */
    private static boolean isUniqueLocalIpv6(InetAddress addr) {
        byte[] bytes = addr.getAddress();
        return bytes.length == 16 && (bytes[0] & 0xFE) == 0xFC;
    }
}
